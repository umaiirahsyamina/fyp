import { describe, expect, it } from "vitest";
import { attackResults, toPractise, type Check, type QuizResult } from "../src/core/results";
import { Day, finishDay } from "../src/core/rules";
import { scenarios, text } from "../src/data/types";

/** quiz({ a: [true, false] }): one right and one wrong answer about attack a. */
const quiz = (marks: Record<string, boolean[]>): QuizResult => {
  const answers = Object.entries(marks).flatMap(([attack, list]) => list.map((correct, i) => ({ itemId: `${attack}${i}`, attack, selected: 0, correct })));
  return { score: answers.filter((a) => a.correct).length, total: answers.length, answers };
};
const run = (breached: string[], checks: Record<string, Check>, began: string[] = []) => {
  const day = new Day(1, [1, 2, 3]);
  for (const id of breached) day.breach(id);
  return { days: [finishDay(day)], checks: new Map(Object.entries(checks)), flagsFound: new Map([...breached, ...Object.keys(checks), ...began].map((id) => [id, null])) };
};
const safe: Check = { outcome: "safe", proven: true };

describe("personal results", () => {
  it("says how each attack ended, even when a fooled player then got it right", () => {
    const played = run(["a"], { a: safe, b: safe, c: { outcome: "partly", proven: true }, d: { outcome: "safe", proven: false } }, ["e"]);
    expect(attackResults(["a", "b", "c", "d", "e", "f"], played, null, null).map((r) => r.status)).toEqual(["fooled", "safe", "partly", "unproven", "unfinished", "notReached"]);
  });
  it("counts quiz answers for each attack, and copes with an attack that has no questions", () => {
    const [a, g] = attackResults(["a", "g"], run([], { a: safe, g: safe }), quiz({ a: [false, false] }), quiz({ a: [true, true] }));
    expect(a).toMatchObject({ before: { right: 0, total: 2 }, after: { right: 2, total: 2 }, practise: false });
    expect(g).toMatchObject({ before: null, after: null, practise: false });
  });
  it("counts a question that covers two attacks for both of them", () => {
    const shared: QuizResult = { score: 0, total: 1, answers: [{ itemId: "x", attack: "a", also: "b", selected: 1, correct: false }] };
    const list = attackResults(["a", "b"], run([], { a: safe, b: safe }), null, shared);
    expect(list.map((r) => r.after)).toEqual([{ right: 0, total: 1 }, { right: 0, total: 1 }]);
  });
  it("puts attacks that fooled the player first, then quiz mistakes, then the rest", () => {
    const played = run(["d"], { a: safe, b: { outcome: "partly", proven: true }, c: safe, d: safe });
    const list = toPractise(attackResults(["a", "b", "c", "d", "e"], played, null, quiz({ a: [true, true], b: [true, true], c: [false, true], d: [true, true] })));
    expect(list.map((r) => r.id)).toEqual(["d", "c", "e", "b"]);
  });
  it("has words for every status and a lesson for every attack", () => {
    expect(Object.keys(text.results.status).filter((s) => s !== "safe").every((s) => s in text.results.reasons)).toBe(true);
    expect(scenarios.every((s) => s.debrief.lesson)).toBe(true);
  });
});
