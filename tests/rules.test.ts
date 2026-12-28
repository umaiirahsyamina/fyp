import { describe, expect, it } from "vitest";
import { Clock, Interrupt } from "../src/core/clock";
import { Day, RULES, bonusBadges, finishDay, isValidName, overallEnding, rankBoard, reward } from "../src/core/rules";
import { levelOf } from "../src/core/tension";
import { anchorsOf, quizForms, scenarios, voices, type Outcome, type Scenario } from "./content";

const day = (n = 1) => new Day(n, [4, 9, 3]);

describe("scoring", () => {
  it.each([
    ["safe", false, 100, true], ["partly", false, 50, false],
    ["safe", true, 50, false], ["partly", true, 25, false], ["unsafe", false, 0, false],
  ] as [Outcome, boolean, number, boolean][])("%s (retry %s) earns %i XP", (outcome, retry, xp, badge) => {
    expect(reward(outcome, retry)).toMatchObject({ xp, badge });
  });
  it("gives less XP and no badge when the evidence was wrong", () => {
    expect(reward("safe", false, false)).toEqual({ xp: 75, badge: false, digit: true });
    expect(reward("safe", true, false).xp).toBe(50);
  });
  it("adds up to the most XP when every answer is safe", () => expect(scenarios.length * reward("safe", false).xp).toBe(RULES.maxXp));
});

describe("a day", () => {
  it("fails at the second breach and takes 60 s for each", () => {
    const d = day();
    d.breach("phishing");
    expect([d.timeLeft, d.failed]).toEqual([660, null]);
    d.breach("phishing");
    expect([d.timeLeft, d.failed, d.breached]).toEqual([600, "breaches", ["phishing"]]);
  });
  it("fails when the time is up", () => {
    const d = day();
    expect(d.tick(719)).toBe(false);
    expect(d.tick(5)).toBe(true);
    expect(d.failed).toBe("timeout");
  });
  it("takes 30 s for a clear hint, and gives away one digit at a time", () => {
    const d = day();
    d.digits.push(4, 9);
    d.useHint(); d.giveDigit();
    expect([d.timeLeft, [...d.given]]).toEqual([690, [0]]);
    d.giveDigit(); d.giveDigit();
    expect([...d.given]).toEqual([0, 1]);
  });
  it("gives Day 2 less time than Day 1", () => expect([day(1).timeLeft, day(2).timeLeft]).toEqual([720, 600]));
  it("accepts only the right code", () => expect([day().isCode("493"), day().isCode("439")]).toEqual([true, false]));
});

describe("endings", () => {
  const clean = () => finishDay(day());
  const breached = () => { const d = day(); d.breach("x"); return finishDay(d); };
  const failed = () => { const d = day(); d.tick(720); return finishDay(d); };
  it("ranks both days together", () => {
    expect(overallEnding([clean(), clean()])).toBe("clean");
    expect(overallEnding([clean(), breached()])).toBe("escaped");
    expect(overallEnding([failed(), clean()])).toBe("failed");
  });
  it("gives the bonus badges", () => {
    expect(bonusBadges([clean(), clean()], 7, 7)).toEqual(["Clean Escape", "Speed Escaper", "Reporter"]);
    const slow = day(); slow.tick(540);
    expect(bonusBadges([clean(), finishDay(slow)], 6, 7)).toEqual(["Clean Escape"]);
    expect(bonusBadges([failed(), clean()], 0, 7)).toEqual([]);
  });
  it("ranks the leaderboard by XP, then time", () => {
    const rows = [{ nickname: "a", xp: 500, timeUsed: 300 }, { nickname: "b", xp: 600, timeUsed: 900 }, { nickname: "c", xp: 500, timeUsed: 200 }];
    expect(rankBoard(rows).map((r) => r.nickname)).toEqual(["b", "c", "a"]);
  });
});

describe("names", () => {
  it.each(["Nur Aisyah", "Siti-Hajar", "Tan A/L Raj"])("accepts %s", (n) => expect(isValidName(n)).toBe(true));
  it.each(["", "A", "1abc", "a@b.com", "x".repeat(41)])("rejects %s", (n) => expect(isValidName(n)).toBe(false));
});

describe("the game clock", () => {
  it("freezes while paused and stops everything on cancel", async () => {
    const c = new Clock();
    let done = false;
    const wait = c.wait(100).then(() => (done = true));
    c.paused = true; c.tick(500); await Promise.resolve();
    expect(done).toBe(false);
    c.paused = false; c.tick(100); await wait;
    expect(done).toBe(true);
    const choice = c.task(() => {});
    c.cancel(new Interrupt("dayOver"));
    await expect(choice).rejects.toBeInstanceOf(Interrupt);
  });
});

/** Walks every route through a scenario's decision tree. */
function routes(s: Scenario, nodeId = s.startNode, seen: string[] = []): { path: string[]; outcome: Outcome }[] {
  if (seen.includes(nodeId)) return [];
  const node = s.nodes[nodeId]!;
  const here = [...seen, nodeId];
  if (node.autoNext) return routes(s, node.autoNext, here);
  return node.options.flatMap((o) =>
    o.outcome ? [{ path: [...here, o.id], outcome: o.outcome }] : o.next === "@back" ? [] : routes(s, o.next!, here));
}

describe("scenario content", () => {
  it("has four scenarios on Day 1 and three on Day 2, codes 4938 and 716", () => {
    const code = (d: number) => scenarios.filter((s) => s.day === d).sort((a, b) => a.order - b.order).map((s) => s.digit).join("");
    expect([code(1), code(2)]).toEqual(["4938", "716"]);
  });
  it.each(scenarios.map((s) => [s.id, s] as const))("%s: every route ends, all three outcomes exist", (_id, s) => {
    const all = routes(s);
    expect(new Set(all.map((r) => r.outcome))).toEqual(new Set(["safe", "partly", "unsafe"]));
    for (const node of Object.values(s.nodes)) {
      for (const id of [...(node.speakerLines ?? []), ...node.options.map((o) => o.feedbackVoice).filter(Boolean)]) expect(voices[id!]).toBeDefined();
      for (const o of node.options) {
        if (o.next && o.next !== "@back") expect(s.nodes[o.next]).toBeDefined();
        if (o.outcome === "unsafe") expect(s.consequences[o.consequenceId!]).toBeDefined();
      }
    }
    for (const c of Object.values(s.consequences)) {
      const total = c.beats.reduce((sum, b) => sum + b.ms, 0);
      expect(total).toBeGreaterThanOrEqual(6000);
      expect(total).toBeLessThanOrEqual(10000);
    }
    expect(s.redFlags.every((f) => anchorsOf(f).length > 0)).toBe(true);
  });
  it.each(scenarios.map((s) => [s.id, s] as const))("%s: the marking is fair", (_id, s) => {
    const flags = s.redFlags.flatMap(anchorsOf), decoys = s.decoys.map((d) => d.anchor);
    expect(s.redFlags.length).toBeGreaterThanOrEqual(RULES.evidenceNeeded);
    expect(decoys.length).toBeGreaterThanOrEqual(3);
    expect(decoys.filter((d) => flags.includes(d))).toEqual([]);
  });
  it.each(scenarios.map((s) => [s.id, s] as const))("%s: nothing lists the answers", (_id, s) => {
    for (const [id, n] of Object.entries(s.nodes)) {
      // What is offered as words is something to say, never a description of an action.
      for (const o of n.options) if (!o.control && !o.target && !o.tile) expect(o.say, `${id} ${o.id}`).toBeTruthy();
      if (n.options.some((o) => o.outcome === "safe")) expect(n.options.length).toBeGreaterThan(1);
      if (n.help) expect(n.help).toHaveLength(2);
    }
  });
  it("has 6 questions per quiz form, which cover each attack once and match between the forms", () => {
    const covers = (form: typeof quizForms.A) => form.items.map((i) => [i.attack, i.also].filter(Boolean));
    expect(covers(quizForms.A)).toEqual(covers(quizForms.B));
    for (const form of [quizForms.A, quizForms.B]) {
      expect(form.items).toHaveLength(6);
      expect(form.intro).toContain("6 short questions");
      expect(covers(form).flat().sort()).toEqual(scenarios.map((s) => s.id).sort());
      expect(form.items.every((i) => i.options[i.answer])).toBe(true);
    }
  });
});

describe("tension", () => {
  const moment = { timeLeft: 1, secondsLeft: 480, breaches: 0, hesitating: 0, roaming: true, running: true };
  it("rises with time, breaches and hesitation, and stops with the timer", () => {
    const start = levelOf(moment);
    expect(levelOf({ ...moment, timeLeft: 0.3 })).toBeGreaterThan(start);
    expect(levelOf({ ...moment, breaches: 1 })).toBeGreaterThan(start);
    expect(levelOf({ ...moment, hesitating: 25 })).toBeGreaterThan(start);
    expect(levelOf({ ...moment, timeLeft: 0, breaches: 2, hesitating: 99 })).toBeLessThanOrEqual(1);
    expect(levelOf({ ...moment, running: false })).toBe(0);
  });
});
