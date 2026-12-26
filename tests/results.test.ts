import { describe, expect, it } from "vitest";
import study from "../src/data/study.json";
import { openSheet } from "./sheet";

const A = "aaaaaaaa-0000-4000-8000-000000000001", B = "bbbbbbbb-0000-4000-8000-000000000002";
let n = 0;
const event = (sessionId: string, name: string, fields: Record<string, unknown> = {}) => ({
  eventId: `event-${String(++n).padStart(6, "0")}`, event: name, sessionId, participantCode: sessionId === A ? "Nur Aisyah" : "=IMPORTXML(1)",
  ts: new Date(Date.UTC(2027, 0, 5, 9, 0, n)).toISOString(), isReplay: false, ...fields,
});
const send = (sheet: ReturnType<typeof openSheet>, ...events: unknown[]) => sheet.post(JSON.stringify({ events }));
const answers = (form: string, right: number) => Array.from({ length: 12 }, (_, i) => ({ itemId: `${form}${i + 1}`, attack: "phishing", selected: 2, correct: i < right }));
const game = (id: string, xp: number, timeUsed: number) => [
  event(id, "session_start", { userAgent: "test" }),
  event(id, "prequiz_submit", { score: 5, answers: answers("A", 5) }),
  event(id, "scenario_start", { scenarioId: "phishing", timeLeft: 480 }),
  event(id, "redflag_found", { scenarioId: "phishing", flagId: "sender" }),
  event(id, "choice_made", { scenarioId: "phishing", nodeId: "email", optionId: "open", secondsSinceScenarioStart: 4, attempt: 1 }),
  event(id, "choice_made", { scenarioId: "phishing", nodeId: "login", optionId: "submit", outcome: "unsafe", secondsSinceScenarioStart: 20, attempt: 1 }),
  event(id, "breach", { scenarioId: "phishing", breachCount: 1 }),
  event(id, "choice_made", { scenarioId: "phishing", nodeId: "email", optionId: "report", outcome: "safe", secondsSinceScenarioStart: 50, attempt: 2 }),
  event(id, "choice_made", { scenarioId: "phishing", nodeId: "evidence-1", optionId: "a+b+c:2/3", secondsSinceScenarioStart: 60, attempt: 2 }),
  event(id, "reported", { scenarioId: "phishing", channel: "it" }),
  event(id, "game_end", { ending: "escaped", xp, timeUsed, badges: [], breaches: 1 }),
  event(id, "postquiz_submit", { score: 10, answers: answers("B", 10) }),
  event(id, "survey_submit", { sus: [5, 1, 5, 1, 5, 1, 5, 1, 5, 1], meega: [4, 3], open1: "+good", open2: "" }),
];

describe("the results sheet", () => {
  it("keeps every event once, even when it is sent twice", () => {
    const sheet = openSheet(), all = game(A, 500, 400);
    expect(send(sheet, ...all)).toEqual({ ok: true, stored: 13, rejected: 0 });
    expect(send(sheet, ...all)).toMatchObject({ ok: true, stored: 0 });
    expect(sheet.events()).toHaveLength(13);
  });
  it("makes one row per player for the analysis", () => {
    const sheet = openSheet();
    send(sheet, ...game(A, 500, 400), event(A, "game_end", { ending: "clean", xp: 600, timeUsed: 1, breaches: 0, isReplay: true }), event(B, "session_start"));
    const [a, b] = sheet.players();
    expect(a).toMatchObject({
      name: "Nur Aisyah", completed: "yes", pre_score: 5, post_score: 10, gain: 5, ending: "escaped", xp: 500, breaches: 1, flags_found: 1,
      phishing_first_choice: "unsafe", phishing_seconds: 20, phishing_evidence: "2/3", phishing_breaches: 1, phishing_reported: "yes",
      A5: 1, A6: 0, A6_answer: 3, B10: 1, B11: 0, sus_1: 5, meega_2: 3, sus_score: 100, open_1: "+good",
    });
    expect(b).toMatchObject({ completed: "no", pre_score: "", gain: "", sus_score: "" });
  });
  it("keeps typed text as text, never as a formula", () => {
    const sheet = openSheet();
    send(sheet, event(B, "session_start"));
    expect(sheet.players()[0]!.name).toBe("=IMPORTXML(1)");
  });
  it("accepts attacks and events added later", () => {
    const sheet = openSheet();
    send(sheet, event(A, "language_set", { language: "ms" }), event(A, "scenario_start", { scenarioId: "ransomware", timeLeft: 1 }));
    expect(sheet.players()[0]).toMatchObject({ language: "ms", ransomware_breaches: 0 });
  });
  it("refuses broken requests without storing them", () => {
    const sheet = openSheet();
    expect(sheet.post("nonsense").ok).toBe(false);
    expect(sheet.post("{}").ok).toBe(false);
    expect(send(sheet, null, { event: "x" }, event(A, "session_start"))).toEqual({ ok: true, stored: 1, rejected: 2 });
  });
  it("gives out only nicknames, points and time", () => {
    const sheet = openSheet();
    send(sheet, ...game(A, 500, 400), ...game(B, 500, 300), event(A, "leaderboard_join", { nickname: "moon" }));
    expect(sheet.get({ board: "1", session: B })).toMatchObject({ total: 1, you: null });
    send(sheet, event(B, "leaderboard_join", { nickname: "sun" }));
    const board = sheet.get({ board: "1", session: A });
    expect(board).toEqual({ ok: true, total: 2, you: { rank: 2, nickname: "moon", xp: 500, timeUsed: 400, isYou: true },
      top: [{ rank: 1, nickname: "sun", xp: 500, timeUsed: 300, isYou: false }, { rank: 2, nickname: "moon", xp: 500, timeUsed: 400, isYou: true }] });
    expect(JSON.stringify(board)).not.toMatch(/Aisyah|aaaaaaaa/);
  });
});

it("study.json has a published web app address, or none", () =>
  // A /dev address or the address of the sheet itself would lose every player's answers.
  expect(study.resultsUrl).toMatch(/^$|^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/));
