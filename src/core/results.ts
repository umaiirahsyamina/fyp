/**
 * results.ts: works out what the personal results page says, with no HTML,
 * so the tests can check it. It takes the attacks from the content files,
 * so a new attack appears by itself, with or without quiz questions.
 */
import type { DayResult, Outcome } from "./rules";

export interface QuizAnswer { itemId: string; attack: string; also?: string; selected: number; correct: boolean }
export interface QuizResult { score: number; total: number; answers: QuizAnswer[] }

/** How a check ended. `proven` is false when the evidence was wrong. */
export interface Check { outcome: Outcome; proven: boolean }
export type Status = "fooled" | "partly" | "unproven" | "safe" | "unfinished" | "notReached";
export interface Tally { right: number; total: number }
export interface AttackResult {
  id: string;
  status: Status;
  before: Tally | null;
  after: Tally | null;
  practise: boolean;
}

/** Null when the quiz was not taken or has no question about this attack. */
function tally(quiz: QuizResult | null, attack: string): Tally | null {
  const about = quiz?.answers.filter((a) => a.attack === attack || a.also === attack) ?? [];
  return about.length ? { right: about.filter((a) => a.correct).length, total: about.length } : null;
}
export const missed = (t: Tally | null): number => (t ? t.total - t.right : 0);

export interface Played {
  days: DayResult[];
  checks: Map<string, Check>;
  /** Has an entry for every check that began. */
  flagsFound: Map<string, unknown>;
}
function statusOf(run: Played, id: string): Status {
  // Being fooled counts even when the player got it right on the next try.
  if (run.days.some((d) => d.breached.includes(id))) return "fooled";
  const check = run.checks.get(id);
  if (!check) return run.flagsFound.has(id) ? "unfinished" : "notReached";
  if (check.outcome === "partly") return "partly";
  return check.proven ? "safe" : "unproven";
}

export function attackResults(ids: string[], run: Played, pre: QuizResult | null, post: QuizResult | null): AttackResult[] {
  return ids.map((id) => {
    const status = statusOf(run, id), after = tally(post, id);
    return { id, status, before: tally(pre, id), after, practise: status !== "safe" || missed(after) > 0 };
  });
}

const URGENCY: Record<Status, number> = { fooled: 0, unfinished: 2, notReached: 2, partly: 3, unproven: 3, safe: 4 };
/** What to practise, most important first: fooled in the game, then wrong in the quiz, then the rest. */
export function toPractise(results: AttackResult[]): AttackResult[] {
  const rank = (r: AttackResult): number => (r.status !== "fooled" && missed(r.after) ? 1 : URGENCY[r.status]);
  return results.filter((r) => r.practise).sort((a, b) => rank(a) - rank(b) || missed(b.after) - missed(a.after));
}
