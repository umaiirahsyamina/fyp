/**
 * rules.ts: every number and rule of the game, with no 3D or HTML code,
 * so the unit tests in tests/ can check them directly.
 */
export type Outcome = "safe" | "partly" | "unsafe";
export type Ending = "clean" | "escaped" | "failed" | "quit";
export type FailReason = "breaches" | "timeout";

export const RULES = {
  /** Day 1 has one check more than Day 2, so it lasts longer. */
  daySeconds: { 1: 720, 2: 600 } as Record<number, number>,
  redUnderSeconds: 120,
  breachSlots: 2,
  breachPenalty: 60,
  /** Seconds in one step before the small hint appears. The clear hint after it costs hintCost. */
  hintAfter: 60,
  hintCost: 30,
  wrongCodePenalty: 15,
  idleSeconds: 60,
  evidenceNeeded: 3,
  evidenceTries: 2,
  evidencePenalty: 20,
  speedBadgeSeconds: 180,
  maxXp: 700,
} as const;

/**
 * What an outcome earns. `retry` is true after an unsafe choice in the same scenario;
 * `proven` is false when the player could not say why it was an attack.
 */
export function reward(outcome: Outcome, retry: boolean, proven = true): { xp: number; badge: boolean; digit: boolean } {
  if (outcome === "unsafe") return { xp: 0, badge: false, digit: false };
  if (outcome === "safe") return { xp: retry ? 50 : proven ? 100 : 75, badge: !retry && proven, digit: true };
  return { xp: retry ? 25 : 50, badge: false, digit: true };
}

/** The state of one day's lockdown. */
export class Day {
  readonly seconds: number;
  timeLeft: number;
  xp = 0;
  breaches = 0;
  /** The digits whose clue the player has earned. They still have to work them out. */
  digits: number[] = [];
  /** Places of the digits that a hint gave away. */
  readonly given = new Set<number>();
  breached: string[] = [];
  constructor(readonly day: number, readonly code: number[]) {
    this.timeLeft = this.seconds = RULES.daySeconds[day]!;
  }

  /** Runs the timer down. Returns true at the moment it reaches zero. */
  tick(seconds: number): boolean {
    if (this.timeLeft <= 0) return false;
    this.timeLeft = Math.max(0, this.timeLeft - seconds);
    return this.timeLeft === 0;
  }
  breach(scenarioId: string): void {
    this.breaches += 1;
    if (!this.breached.includes(scenarioId)) this.breached.push(scenarioId);
    this.tick(RULES.breachPenalty);
  }
  useHint(): void { this.tick(RULES.hintCost); }
  /** Gives away the first digit that is still a riddle. */
  giveDigit(): void {
    const at = this.digits.findIndex((_, i) => !this.given.has(i));
    if (at >= 0) this.given.add(at);
  }
  get failed(): FailReason | null {
    if (this.breaches >= RULES.breachSlots) return "breaches";
    return this.timeLeft <= 0 ? "timeout" : null;
  }
  get timeUsed(): number {
    return Math.round(this.seconds - this.timeLeft);
  }
  isCode(typed: string): boolean {
    return typed === this.code.join("");
  }
}

export interface DayResult {
  day: number;
  ending: Ending;
  reason: FailReason | null;
  timeLeft: number;
  timeUsed: number;
  xp: number;
  breaches: number;
  breached: string[];
}

export function finishDay(day: Day): DayResult {
  const reason = day.failed;
  return {
    day: day.day,
    ending: reason ? "failed" : day.breaches ? "escaped" : "clean",
    reason,
    timeLeft: day.timeLeft,
    timeUsed: day.timeUsed,
    xp: day.xp,
    breaches: day.breaches,
    breached: [...day.breached],
  };
}

/** The rank over both days: either day failed means Lockdown Failed. */
export function overallEnding(days: DayResult[]): Ending {
  if (days.some((d) => d.ending === "failed")) return "failed";
  return days.some((d) => d.breaches > 0) ? "escaped" : "clean";
}

/** The three bonus badges. `firstTrySafe` = how many of the `checks` were answered safely with no breach first. */
export function bonusBadges(days: DayResult[], firstTrySafe: number, checks: number): string[] {
  const badges: string[] = [];
  if (overallEnding(days) === "clean") badges.push("Clean Escape");
  if (days.length === 2 && days.every((d) => d.ending !== "failed" && d.timeLeft > RULES.speedBadgeSeconds))
    badges.push("Speed Escaper");
  if (firstTrySafe === checks) badges.push("Reporter");
  return badges;
}

export const formatTime = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export const isValidName = (name: string): boolean => /^\p{L}[\p{L}\p{M} .'’/-]{1,39}$/u.test(name.trim());
export const cleanNickname = (name: string): string => name.trim().replace(/\s+/g, " ");
export const isValidNickname = (name: string): boolean => /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,19}$/u.test(cleanNickname(name));

export interface BoardRow { nickname: string; xp: number; timeUsed: number; sessionId?: string }
/** Most XP first; equal XP is decided by the least time used. */
export const rankBoard = <T extends BoardRow>(rows: T[]): T[] =>
  [...rows].sort((a, b) => b.xp - a.xp || a.timeUsed - b.timeUsed);
