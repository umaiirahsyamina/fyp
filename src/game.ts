/** game.ts: one playthrough: the intro, the tutorial, the two days and their timer. */
import { track } from "./core/analytics";
import { announce, chime, say, sound, stopSounds, speaking } from "./core/audio";
import { Interrupt, background, clock } from "./core/clock";
import { Day, RULES, bonusBadges, finishDay, overallEnding, type DayResult } from "./core/rules";
import type { Check } from "./core/results";
import { dayInfo, fill, scenarios, text } from "./data/types";
import { Flags } from "./scenarios/flags";
import { runScenario } from "./scenarios/runner";
import { SEAT, pantrySeat, ring, sit, standUp } from "./scenarios/scenes";
import { ScenarioScreen } from "./scenarios/screen";
import { $, h } from "./ui/dom";
import { settings } from "./core/settings";
import { calm, updateTension } from "./core/tension";
import { hud } from "./ui/hud";
import { ask, clearOverlays, fade, keypad, overlayOpen, setFade, show, timeCard } from "./ui/overlay";
import { PANTRY_X as P, type World } from "./world/world";

/** What is remembered over both days. */
export class Run {
  days: DayResult[] = [];
  badges = new Set<string>();
  firstTrySafe = 0;
  flagsFound = new Map<string, Set<string>>();
  /** How each finished check ended, for the results page. */
  checks = new Map<string, Check>();
  get xp(): number { return this.days.reduce((n, d) => n + d.xp, 0); }
  get breaches(): number { return this.days.reduce((n, d) => n + d.breaches, 0); }
  get timeUsed(): number { return this.days.reduce((n, d) => n + d.timeUsed, 0); }
}
const codeOf = (day: number): number[] => scenarios.filter((s) => s.day === day).sort((a, b) => a.order - b.order).map((s) => s.digit);

export class Game {
  run = new Run();
  day = new Day(1, codeOf(1));
  /** The red flags of the scenario on the screen, for hints. */
  flags: Flags | null = null;
  /** True while the pause menu may open. */
  playing = false;
  private timing = false;
  private holds = 0;
  private waiting: { ids: string[]; resolve: (id: string) => void } | null = null;
  private targetId: string | null = null;
  private idle = 0;
  private warned = 0;
  private dread = 0;

  constructor(readonly world: World) {
    hud.onHint = () => this.hint();
  }

  // ------------------------------------------------------- used by the runner
  /** Waits until the player uses one of these objects. */
  use(ids: string[]): Promise<string> {
    return clock.task<string>((resolve) => {
      this.waiting = { ids, resolve };
      return () => { if (this.waiting?.resolve === resolve) this.waiting = null; };
    });
  }
  /** The player pressed E or clicked. */
  interact(id = this.world.aimed?.id): void {
    if (!id || clock.paused || overlayOpen() || this.world.mode === "still") return;
    if (this.waiting?.ids.includes(id)) { this.progress(); this.waiting.resolve(id); return; }
    const line = (text.hud.notHere as Record<string, string>)[id];
    if (line) { hud.notice(line); return; }
    hud.notice(text.hud.notNow);
    hud.flash();
  }
  target(id: string | null): void {
    if (this.targetId) this.world.glowing.delete(this.targetId);
    this.targetId = id;
    if (id) this.world.glowing.add(id);
  }
  progress(): void { this.idle = 0; hud.pulse(false); }
  /** Stops the day's timer during debriefs and consequences. */
  hold(on: boolean): void { this.holds += on ? 1 : -1; }
  checkDay(): void { if (this.day.failed) throw new Interrupt("dayOver"); }

  hint(): void {
    if (!this.timing || this.holds || clock.paused || this.day.hints === 0) return;
    if (!this.flags || !overlayOpen()) { hud.notice(text.hud.hintClosed); return; }
    const flagId = this.flags.hint();
    if (!flagId) { hud.notice(text.hud.hintNone); return; }
    this.day.useHint();
    this.progress();
    hud.notice(fill(text.hud.hintUsed, { cost: RULES.hintCost }));
    const scenario = scenarios.find((s) => s.redFlags.some((f) => f.id === flagId))!;
    track("hint_used", { scenarioId: scenario.id, flagId });
    if (this.day.failed) clock.cancel(new Interrupt("dayOver"));
  }

  /** Runs every frame. */
  tick(ms: number): void {
    hud.update(this.day, this.run.xp);
    if (clock.paused) return;
    const roaming = this.waiting !== null && !overlayOpen();
    updateTension(ms / 1000, { timeLeft: this.day.timeLeft / this.day.seconds, secondsLeft: this.day.timeLeft, breaches: this.day.breaches, hesitating: this.flags && overlayOpen() ? this.idle : 0, roaming, running: this.timing && this.holds === 0 }, $("dread"), () => this.world.flicker());
    if (!this.timing || this.holds > 0) return;
    const over = this.day.tick(ms / 1000);
    const warnings = [[RULES.redUnderSeconds, text.pa.threeMinutes], [60, text.pa.oneMinute]] as const, due = warnings[this.warned];
    if (due && this.day.timeLeft <= due[0]) { this.warned++; background(announce(text.pa.speaker, due[1])); }
    // Bad news over the loudspeaker, twice a day, while the player is between checks.
    else if (settings.tension === "full" && roaming && !speaking() && this.dread < 2 && this.day.timeLeft < this.day.seconds * (0.84 - 0.3 * this.dread)) {
      background(announce(text.pa.speaker, text.pa.dread[(this.day.day - 1) * 2 + this.dread]!));
      this.dread++;
    }
    this.idle += ms / 1000;
    if (this.idle > RULES.idleSeconds) hud.pulse(true);
    if (over) clock.cancel(new Interrupt("dayOver"));
  }

  /** Puts everything back to a quiet room. */
  clean(): void {
    calm(); clearOverlays(); stopSounds(); ring(false); hud.banner(); hud.prompt(null); hud.pulse(false);
    this.timing = false; this.holds = 0; this.flags = null; this.waiting = null; this.target(null);
    const w = this.world;
    w.glowing.clear(); w.closeDoors(); w.cleanScreens(); w.mode = "still";
    w.setVisible("usbDrive", false); w.setVisible("usbSpot", false);
    for (const p of Object.values(w.people)) p.show(false);
    document.body.classList.remove("inspecting", "cctv");
  }

  /** Plays something that has a Skip button. */
  private async skippable(work: () => Promise<void>, label: string = text.intro.skip): Promise<void> {
    const close = show(h("button.skip", { onclick: () => clock.cancel(new Interrupt("jump")) }, label), false);
    try { await work(); } catch (e) {
      if (!(e instanceof Interrupt && e.kind === "jump")) throw e;
    } finally { close(); stopSounds(); }
  }

  // ------------------------------------------------------------- Day 1 opening
  async intro(): Promise<void> {
    const w = this.world, { aina } = w.people;
    this.clean(); hud.show(false); w.goTo("office"); w.setAlarm(false); setFade(1);
    this.playing = true;
    await this.skippable(async () => {
      w.stand(SEAT.office[0], SEAT.office[2], -1.74, 1.0, 0.82, SEAT.office[1]);
      aina.at(-0.1, 1.95, -1.05, 0.8);
      await timeCard(text.intro.time1);
      await fade(0, 900);
      await w.glide(1100, [-0.1, 1.5, 1.95], [-0.95, 1.3, 0.72]);
      aina.play("talk");
      await say("AIN_01"); await say("AIN_02"); await say("AIN_03");
      const stop = w.follow(aina, 1.45);
      try {
        await aina.walk([[0, 1.3], [0, -3.1]], 1.7);
        await w.door("exit", true, 600);
        await aina.walk([[0, -5.6]], 1.7);
        await w.door("exit", false, 600);
      } finally { stop(); }
      aina.show(false);
      await timeCard(text.intro.time2);
      background(fade(0, 700));
      const quiet = sound("alarm", 0.32);
      try {
        await w.alarm(1, 1800);
        await announce(text.pa.speaker, text.pa.lockdown);
      } finally { quiet(); }
    });
    setFade(0); aina.show(false); w.closeDoors(); w.setAlarm(true);
  }

  async tutorial(): Promise<void> {
    const w = this.world, t = text.tutorial;
    w.goTo("office"); w.setAlarm(true); this.playing = true;
    this.day = new Day(1, codeOf(1));
    hud.show(true);
    hud.objective(t.title, text.hud.tutorialObjective);
    const step = (words: string) => hud.banner(h("b", null, t.title), h("span", null, words), h("button", { onclick: () => clock.cancel(new Interrupt("jump")) }, t.skip));
    try {
      await w.glide(500, [-1.7, 1.0, 0.8], [0, 1.62, -1.9]);
      w.mode = "walk";
      step(t.walk);
      this.target("laptop");
      const near = async () => { while (Math.hypot(w.camera.position.x + 0.9, w.camera.position.z - 0.8) > 1.15) await clock.wait(120); };
      await near();
      step(t.sit);
      await this.use(["laptop"]);
      this.target(null);
      await sit(w);
      await this.tutorialMail(step);
      hud.banner();
      for (const [i, tip] of t.tooltips.entries()) {
        const box = hud.box(tip.target);
        box.classList.add("spot");
        try {
          await ask<void>((done) => {
            const last = i === t.tooltips.length - 1;
            const card = h("section.panel.tooltip", { role: "dialog" }, h("h2", null, tip.title), h("p", null, tip.body), h("button.primary", { onclick: () => done() }, last ? t.tooltipStart : t.tooltipNext));
            const r = box.getBoundingClientRect();
            const low = r.top > innerHeight / 2;
            card.style.left = `${Math.max(16, Math.min(innerWidth - 356, r.left))}px`;
            card.style[low ? "bottom" : "top"] = low ? `${innerHeight - r.top + 14}px` : `${r.bottom + 14}px`;
            return card;
          }, false);
        } finally { box.classList.remove("spot"); }
      }
    } catch (e) {
      if (!(e instanceof Interrupt && e.kind === "jump")) throw e;
      clearOverlays();
    } finally { hud.banner(); this.target(null); document.body.classList.remove("inspecting"); }
    if (Math.abs(w.camera.position.y - 1.62) > 0.1) await standUp(w);
    w.mode = "walk";
  }
  /** The harmless HR email, in the same mail program as Scenario 1. */
  private async tutorialMail(step: (words: string) => void): Promise<void> {
    const t = text.tutorial, base = scenarios.find((s) => s.id === "phishing")!;
    const lesson = { ...base, content: { ...base.content, emails: base.content.emails.filter((e: { scenarioEmail?: boolean; genuine?: boolean }) => !e.scenarioEmail && !e.genuine) } };
    let found = (): void => {};
    const flags = new Flags([{ id: "tutorial", text: t.senderFlag, anchor: "tutorial-sender" }], () => found(), t.flagsTitle);
    const screen = new ScenarioScreen(lesson, flags, false), stop = flags.listen();
    try {
      screen.render(base.nodes["email"]!, "email");
      screen.open();
      step(t.openEmail);
      await clock.task<void>((done) => screen.onMail((id) => { if (id === "hr") done(); }));
      step(t.inspect);
      await clock.task<void>((done) => { found = done; });
      step(t.inspected);
      await screen.pick([{ id: "go", label: t.finishInspect }]);
    } finally { stop(); screen.hide(); }
  }

  // --------------------------------------------------------------- Day 2 opening
  async dayTwoOpening(): Promise<void> {
    const w = this.world;
    this.clean(); hud.show(false); this.playing = true;
    w.goTo("pantry"); w.setAlarm(false); setFade(1);
    await this.skippable(async () => {
      w.stand(P + 2.5, 1.75, P - 0.5, 0.9, -0.5, 1.9);
      await timeCard(text.intro.day2Place, text.intro.day2Time);
      await fade(0, 700);
      background(w.glide(9000, [P - 0.6, 0.95, -0.6], [P + 2.2, 1.8, 1.1]));
      await clock.wait(900);
      const quiet = sound("alarm", 0.28);
      background(w.alarm(1, 1500));
      try {
        await announce(text.pa.speaker, text.pa.day2Lockdown);
        await announce(text.pa.speaker, text.pa.day2Warning);
      } finally { quiet(); }
    });
    setFade(0);
    w.setAlarm(true);
    w.stand(...pantrySeat(), P - 0.2, 0.95, -0.65, SEAT.pantry[1]);
    w.mode = "seat";
  }

  // -------------------------------------------------------------------- one day
  /** Plays a day's checks and its exit. `from` starts later (debug links). */
  async playDay(n: number, from?: string): Promise<DayResult> {
    const w = this.world;
    this.day = new Day(n, codeOf(n));
    this.warned = 0; this.dread = 0; this.holds = 0; this.idle = 0; this.timing = true; this.playing = true;
    hud.show(true);
    const today = scenarios.filter((s) => s.day === n).sort((a, b) => a.order - b.order);
    const first = from === "exit" ? today.length : Math.max(0, today.findIndex((s) => s.id === from));
    for (const s of today.slice(0, first)) this.day.digits.push(s.digit);
    try {
      for (const s of today.slice(first)) await runScenario(this, s);
      await this.leaveRoom(n);
    } catch (e) {
      if (!(e instanceof Interrupt && e.kind === "dayOver")) { this.clean(); throw e; }
      background(announce(text.pa.speaker, text.pa.failed));
      await fade(1, 1200);
    }
    this.timing = false;
    const result = finishDay(this.day);
    this.run.days.push(result);
    // The finished day's XP now counts in run.xp, so the day itself starts empty again.
    this.day = new Day(n, codeOf(n));
    this.clean(); hud.show(false); w.setAlarm(false); setFade(0);
    track("day_end", { day: n, ending: result.ending, timeUsed: result.timeUsed, xp: result.xp, breaches: result.breaches });
    return result;
  }

  /** The code at the door, and the way out. */
  private async leaveRoom(n: number): Promise<void> {
    const w = this.world, pad = dayInfo[n - 1]!.exitObjectId, k = text.keypad;
    const [speaker, line] = (n === 1 ? text.hud.exitCodeNotice : text.hud.exitCodeNoticeDay2).split(/:\s(.*)/s) as [string, string];
    background(announce(speaker, line[0]!.toUpperCase() + line.slice(1)));
    hud.objective(fill(text.hud.dayLabel, { day: n, title: dayInfo[n - 1]!.title }), n === 1 ? text.hud.exitCodeObjective : text.hud.exitCodeObjectiveDay2);
    w.mode = "walk";
    this.target(pad);
    do {
      await this.use([pad]);
      w.mode = "still";
      const right = await keypad(n === 1 ? k.doorTitle : k.title, this.day.code.length, (typed) => this.day.isCode(typed), { ready: fill(k.doorReady, { n: this.day.code.length }), wrong: k.wrong, clear: k.clear, enter: k.enter, leave: k.leave });
      w.mode = "walk";
      if (right) break;
    } while (true);
    this.timing = false;
    this.target(null);
    w.mode = "still";
    hud.show(false);
    chime();
    background(announce(text.pa.speaker, text.pa.lifted));
    await w.alarm(0, 1400);
    const [x, z, door] = n === 1 ? [0, -4, "exit" as const] : [P + 1.7, -2.15, "pantry" as const];
    await w.glide(900, [x, 1.5, z - 1], [x, 1.62, z + 1.5]);
    await w.door(door, true, 700);
    background(w.glide(2400, [x, 1.5, z - 4], [x, 1.62, z - 0.9]));
    await clock.wait(900);
    await fade(1, 1400);
  }

  /** Adds the bonus badges and records the end of the game. */
  finish(): void {
    for (const b of bonusBadges(this.run.days, this.run.firstTrySafe, scenarios.length)) this.run.badges.add(b);
    this.playing = false;
    track("game_end", { ending: overallEnding(this.run.days), timeUsed: this.run.timeUsed, xp: this.run.xp, badges: [...this.run.badges], breaches: this.run.breaches });
  }
  quit(): void {
    const day = this.day;
    track("game_end", { ending: "quit", timeUsed: this.run.timeUsed + day.timeUsed, xp: this.run.xp + day.xp, badges: [...this.run.badges], breaches: this.run.breaches + day.breaches });
    this.playing = false;
    this.clean(); hud.show(false); this.world.setAlarm(false); setFade(0);
  }
}
