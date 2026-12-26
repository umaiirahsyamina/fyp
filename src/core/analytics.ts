/**
 * analytics.ts: the research events. They are kept in the browser and sent in batches to the
 * results sheet named in src/data/study.json. An event leaves the queue only when the sheet
 * confirms it, so a lost connection never loses data. Nothing is recorded before consent.
 */
import study from "../data/study.json";
import { readStore, writeStore } from "./settings";
import { rankBoard, type BoardRow } from "./rules";

// `npm run dev` never sends, so trying out an edit does not add rows to the study.
const API = import.meta.env.DEV ? "" : study.resultsUrl;
const QUEUE = "nexora.events", LOG = "nexora.log", BOARD = "nexora.board";
const MAX_LOG = 4000, BATCH = 100, EVERY = 10_000, SLOWEST = 120_000;
/** Moments worth sending at once instead of at the next round. */
const URGENT = new Set(["prequiz_submit", "game_end", "postquiz_submit", "survey_submit"]);

type Event = Record<string, unknown> & { eventId: string };
export type SaveState = "local" | "saving" | "saved" | "waiting";
let sessionId = "", participant = "", replay = false, online = false;
let sending: Promise<boolean> | null = null, failures = 0, nextTry = 0;
let listener: (state: SaveState) => void = () => {};

export const session = { get id() { return sessionId; }, get active() { return sessionId !== ""; } };
const id = (): string => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
const queued = (): Event[] => readStore<Event[]>(QUEUE, []);

/** `test` sessions (?debug=1) are never sent. */
export function startSession(name: string, test = false): void {
  sessionId = id();
  participant = name.trim();
  replay = false;
  online = API !== "" && !test;
  // On a shared lab computer, do not leave earlier players' answers behind. Unsent ones are still in the queue.
  if (online) writeStore(LOG, []);
  track("session_start", { participantCode: participant, userAgent: navigator.userAgent, timestamp: new Date().toISOString() });
}
export function startReplay(n: number): void { replay = true; track("replay_start", { replayNumber: n }); }

export function track(event: string, fields: Record<string, unknown> = {}): void {
  if (!sessionId) return;
  const entry: Event = { eventId: id(), event, sessionId, participantCode: participant, ts: new Date().toISOString(), isReplay: replay, ...fields };
  writeStore(LOG, [...readStore<Event[]>(LOG, []), entry].slice(-MAX_LOG));
  if (!online) return;
  writeStore(QUEUE, [...queued(), entry]);
  if (URGENT.has(event)) void flush();
}

// -------------------------------------------------------------------- sending
async function sendAll(): Promise<boolean> {
  for (let batch = queued().slice(0, BATCH); batch.length; batch = queued().slice(0, BATCH)) {
    try {
      // Plain text, because Google Apps Script cannot answer the browser's extra check for JSON.
      const answer = await fetch(API, { method: "POST", body: JSON.stringify({ events: batch }), signal: AbortSignal.timeout(45_000) });
      // Apps Script reports its own errors as a normal web page, so only { ok: true } counts.
      if (((await answer.json()) as { ok?: boolean }).ok !== true) throw new Error("not saved");
    } catch {
      nextTry = Date.now() + Math.min(SLOWEST, EVERY * 2 ** failures++) * (0.75 + Math.random() / 2);
      return false;
    }
    const sent = new Set(batch.map((e) => e.eventId));
    writeStore(QUEUE, queued().filter((e) => !sent.has(e.eventId)));
    failures = 0;
  }
  return true;
}
/** Sends everything that is waiting. True when the sheet has it all. */
function flush(): Promise<boolean> {
  if (!sending) {
    if (queued().length) listener("saving");
    sending = sendAll().finally(() => { sending = null; });
    void sending.then((done) => listener(done ? "saved" : "waiting"));
  }
  return sending;
}
if (API) {
  // Also sends what an earlier visit on this computer could not.
  setInterval(() => { if (queued().length && Date.now() >= nextTry) void flush(); }, EVERY);
  addEventListener("online", () => void flush());
  // Last chance when the page closes. The sheet ignores events it already has, so sending twice is safe.
  const leave = () => { const rest = queued().slice(0, BATCH); if (rest.length) navigator.sendBeacon(API, JSON.stringify({ events: rest })); };
  addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") leave(); });
}
/** Tells the thank-you screen whether everything has reached the sheet. */
export function watchSaving(draw: (state: SaveState) => void): void {
  listener = draw;
  if (!online) draw("local"); else { draw("saving"); void flush(); }
}

/** This computer's record of this visit, for the researcher's download. */
export const sessionEvents = (): Event[] => readStore<Event[]>(LOG, []).filter((e) => e.sessionId === sessionId);

export interface BoardEntry { rank: number; nickname: string; xp: number; timeUsed: number; isYou: boolean }
export interface Board { top: BoardEntry[]; you: BoardEntry | null; total: number; shared: boolean }

/** With the results sheet, everyone's board. Without it, a board of the players on this computer. */
export async function leaderboard(join?: BoardRow): Promise<Board> {
  if (online) {
    if (join) {
      track("leaderboard_join", { nickname: join.nickname });
      await sending; // a round already under way may have missed the nickname
      if (!(await flush())) throw new Error("offline");
    }
    const answer = await fetch(`${API}?board=1&session=${sessionId}`, { signal: AbortSignal.timeout(45_000) });
    const board = (await answer.json()) as Omit<Board, "shared"> & { ok?: boolean };
    if (board.ok !== true) throw new Error("no board");
    return { top: board.top, you: board.you, total: board.total, shared: true };
  }
  let rows = readStore<BoardRow[]>(BOARD, []);
  if (join) {
    rows = [...rows.filter((r) => r.sessionId !== sessionId), { ...join, sessionId }];
    writeStore(BOARD, rows);
  }
  const all = rankBoard(rows).map((r, i) => ({ rank: i + 1, nickname: r.nickname, xp: r.xp, timeUsed: r.timeUsed, isYou: r.sessionId === sessionId }));
  return { top: all.slice(0, 10), you: all.find((r) => r.isYou) ?? null, total: all.length, shared: false };
}
