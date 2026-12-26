/**
 * consequences.ts: the short scene after an unsafe choice. Each beat in
 * scenarios.json names an action from the list below and gives its words and length.
 */
import { breachSound, sound } from "../core/audio";
import { Interrupt, clock, ease } from "../core/clock";
import { tr } from "../core/language";
import { reducedMotion } from "../core/settings";
import { text, type Beat, type Consequence } from "../data/types";
import { $, h, icon } from "../ui/dom";
import { show } from "../ui/overlay";
import { PANTRY_X as P, type World } from "../world/world";

type Action = (box: HTMLElement, beat: Beat, w: World) => Promise<unknown>;
const seen = new Set<string>();
const parts = (s = ""): string[] => s.split("|");
const money = (n: number): string => `RM${Math.round(n).toLocaleString("en-MY")}`;

/** Moves an element between two places given in % of its own scene. */
function move(e: HTMLElement, from: [number, number], to: [number, number], t: number): void {
  const k = reducedMotion() ? (t < 0.5 ? 0 : 1) : ease(Math.max(0, Math.min(1, t)));
  e.style.left = `${from[0] + (to[0] - from[0]) * k}%`;
  e.style.top = `${from[1] + (to[1] - from[1]) * k}%`;
}
const part = (t: number, from: number, to: number): number => Math.max(0, Math.min(1, (t - from) / (to - from)));
const at = (e: HTMLElement, x: number, y: number): HTMLElement => { e.style.left = `${x}%`; e.style.top = `${y}%`; return e; };

const actions: Record<string, Action> = {
  // ------------------------------------------------------------- phishing
  passwordFlies(box, b) {
    const [site, thief] = parts(b.detail);
    const a = at(h("div.node.bad", null, icon("mail", 34), site!), 24, 50), z = at(h("div.node.bad", null, icon("user", 34), thief!), 78, 50);
    const mail = h("div.chip", null, b.value!), key = h("div.chip", null, "••••••••••");
    box.append(a, z, mail, key);
    return clock.animate(b.ms, (t) => { move(mail, [24, 40], [78, 40], part(t, 0.15, 0.7)); move(key, [24, 62], [78, 62], part(t, 0.3, 0.85)); z.classList.toggle("lit", t > 0.8); });
  },
  inboxSpread(box, b) {
    const total = Number(b.value), count = h("strong.big-number"), grid = h("div.people-grid");
    const dots = Array.from({ length: total }, () => h("span", null, icon("mail", 20)));
    grid.append(...dots);
    box.append(h("div.stack", null, count, h("p.chip.still", null, b.detail!), grid));
    return clock.animate(b.ms, (t) => { const n = Math.round(total * part(t, 0.05, 0.85)); count.textContent = String(n); dots.forEach((d, i) => d.classList.toggle("hit", i < n)); });
  },
  accountTakenOver(box, b) {
    const card = h("div.alert-card", null, icon("lock", 44), h("h3", null, b.value!), h("p", null, b.detail!));
    box.append(card);
    return clock.animate(b.ms, (t) => { card.style.opacity = String(part(t, 0, 0.15)); });
  },
  // -------------------------------------------------------------- baiting
  fileOpens(box, b) {
    const [name, ending] = parts(b.value), exe = h("mark", null, ending!), bar = h("i");
    box.append(h("div.window", null, h("p.file-name", null, icon("usb", 30), h("span", null, name!, exe)), h("div.progress", null, bar)));
    return clock.animate(b.ms, (t) => { exe.classList.toggle("on", t > 0.35); bar.style.width = `${part(t, 0.4, 1) * 100}%`; });
  },
  filesLock(box, b) {
    const files = parts(b.value).map((f) => { const i = h("span", null, icon("mail", 34)); return { e: h("div.file", null, i, f), i, locked: false }; });
    box.append(h("div.files", null, ...files.map((f) => f.e)));
    return clock.animate(b.ms, (t) => files.forEach((f, i) => { if (!f.locked && t > (i + 0.7) / (files.length + 1)) { f.locked = true; f.i.replaceChildren(icon("lock", 34)); f.e.classList.add("locked"); } }));
  },
  async monitorsTurnRed(_box, b, w) {
    w.stand(0.1, -3.2, 0, 1.0, 1.2, 2.15);
    for (let i = 0; i < 7; i++) { await clock.wait(b.ms / 8); w.infect([1, 4, 0, 5, 3, 6, 2][i]!); }
    await clock.wait(b.ms / 8);
  },
  ransomNote(box, b) {
    const [hh, mm, ss] = b.value!.split(":").map(Number) as [number, number, number], time = h("strong.big-number");
    box.classList.add("ransom");
    box.append(h("div.stack", null, icon("lock", 70), h("h3", null, b.detail!), time));
    const start = hh * 3600 + mm * 60 + ss, two = (n: number) => String(Math.floor(n)).padStart(2, "0");
    return clock.animate(b.ms, (t) => { const s = start - (t * b.ms) / 1000; time.textContent = `${two(s / 3600)}:${two((s / 60) % 60)}:${two(s % 60)}`; });
  },
  // ----------------------------------------------------------- ransomware
  portalsDown(box, b) {
    const [up, down] = parts(b.detail);
    const rows = parts(b.value).map((name) => { const state = h("em", null, up!); return { state, e: h("p.service", null, h("b", null, name), state) }; });
    box.append(h("div.services", null, ...rows.map((r) => r.e)));
    return clock.animate(b.ms, (t) => rows.forEach((r, i) => { if (t > (i + 1) / (rows.length + 1.5)) { r.state.textContent = down!; r.e.classList.add("down"); } }));
  },
  // ----------------------------------------------------------- tailgating
  async walksIn(_box, b, w) {
    const { courier } = w.people;
    courier.at(0.25, 2.5, 0, 4);
    w.stand(1.75, 2.0, 0.1, 1.2, 4);
    await w.door("server", true, 600);
    const stop = w.follow(courier, 1.2);
    await Promise.all([courier.walk([[0, 3.4], [0.1, 5.5]], 1.45), clock.wait(b.ms - 600)]).finally(stop);
  },
  async cctvReplay(box, b, w) {
    cctv(box, b);
    const { courier } = w.people;
    courier.at(0.35, 5.45, 0.45, 6.5).play("talk");
    w.stand(-1.75, 4.45, 0.5, 0.95, 5.9, 2.45);
    const loot = [h("div.loot", null, tr("Laptop")), h("div.loot", null, tr("Hard drive"))];
    box.append(...loot);
    await clock.animate(b.ms, (t) => loot.forEach((l, i) => { const k = part(t, 0.15 + i * 0.35, 0.5 + i * 0.35); move(l, [72, 34 + i * 10], [53, 56], k); l.style.opacity = k <= 0 || k >= 1 ? "0" : "1"; }));
  },
  async walksOut(box, b, w) {
    cctv(box, b);
    const { courier } = w.people;
    courier.at(0, 5.2, 0, 0);
    w.stand(-1.0, -0.6, 0.1, 1.0, 3.6, 2.6);
    await Promise.all([courier.walk([[0, 3.2], [0.1, 0.2]], 1.75), clock.wait(b.ms)]);
  },
  // ------------------------------------------------------------- smishing
  balanceDrains(box, b) {
    const steps = parts(b.value).map(Number), notes = parts(b.detail), sum = h("strong.big-number.balance"), list = h("div.demands");
    box.append(h("div.stack", null, sum, list));
    let shown = 0;
    return clock.animate(b.ms, (t) => {
      const i = Math.min(steps.length - 1, Math.floor(t * steps.length)), from = steps[Math.max(0, i - 1)]!, k = part(t * steps.length - i, 0, 0.6);
      sum.textContent = money(from + (steps[i]! - from) * k);
      while (shown <= i) { list.append(h("p.bubble", null, notes[shown] ?? "")); shown++; }
    });
  },
  balanceZero(box, b) {
    const sum = h("strong.big-number.balance"), note = h("p.bubble.me.failed", null, tr("Hello?"), h("small", null, b.detail!));
    box.append(h("div.stack", null, sum, note));
    return clock.animate(b.ms, (t) => { sum.textContent = money(1000 * (1 - part(t, 0, 0.45))); note.style.opacity = t > 0.5 ? "1" : "0"; });
  },
  totalLost: (box, b) => { box.append(h("div.stack", null, h("strong.huge.bad", null, `−${b.value}`))); return clock.wait(b.ms); },
  // -------------------------------------------------------------- vishing
  moneyLeaves(box, b) {
    const sum = h("strong.big-number.balance");
    box.append(h("div.stack", null, h("p", null, b.detail!), sum));
    return clock.animate(b.ms, (t) => { sum.textContent = money(Number(b.value) * (1 - part(t, 0.2, 0.85))); });
  },
  muleSplit(box, b) {
    const sums = parts(b.value), names = parts(b.detail), wallet = at(h("div.node.bad", null, icon("lock", 30), names[3]!), 86, 50);
    const from = at(h("div.node", null, icon("user", 30)), 12, 50);
    const chips = sums.map((s) => h("div.chip", null, s));
    box.append(from, ...sums.map((_, i) => at(h("div.node", null, names[i]!), 49, 20 + i * 30)), wallet, ...chips);
    return clock.animate(b.ms, (t) => {
      chips.forEach((c, i) => { const y = 32 + i * 30; t < 0.5 ? move(c, [12, 62], [49, y], part(t, 0.05, 0.42)) : move(c, [49, y], [86, 62], part(t, 0.55, 0.95)); });
      wallet.classList.toggle("lit", t > 0.95);
    });
  },
  howFast: (box, b) => {
    const hand = h("i"), dial = h("div.dial", null, hand);
    box.append(h("div.stack", null, dial, h("strong.huge", null, b.value!)));
    return clock.animate(b.ms, (t) => { hand.style.transform = `rotate(${part(t, 0, 0.8) * 360 * (reducedMotion() ? 0 : 1)}deg)`; });
  },
  // ----------------------------------------------------- shoulder surfing
  async danielsView(box, b, w) {
    w.people.daniel.show(false);
    w.stand(P + 1.5, -0.62, P + 0.14, 0.98, -0.85, 1.66);
    const rows = ["1234567890", "qwertyuiop", "asdfghjkl@", "zxcvbnm"], typed = h("p.typed-word");
    const keys = new Map<string, HTMLElement>();
    box.append(h("div.keyboard", null, h("p", null, `${b.detail} / `, typed), ...rows.map((r) => h("div", null, ...[...r].map((k) => { const e = h("kbd", null, k); keys.set(k, e); return e; })))));
    const word = b.value!;
    await clock.animate(b.ms, (t) => {
      const n = Math.min(word.length, Math.floor(part(t, 0.08, 0.9) * (word.length + 0.99)));
      typed.textContent = word.slice(0, n);
      keys.forEach((e, k) => e.classList.toggle("lit", n > 0 && k === word[n - 1]));
    });
  },
  async danielLeaves(_box, b, w) {
    const { daniel } = w.people;
    daniel.at(P + 1.5, -0.5, P + 1.7, -2);
    w.stand(P + 0.9, 0.9, P + 1.6, 1.3, -0.8, 1.6);
    const stop = w.follow(daniel);
    await Promise.all([w.door("pantry", true, 700), daniel.walk([[P + 1.7, -1.4], [P + 1.7, -3.6]], 1.25), clock.wait(b.ms)]).finally(stop);
  },
  newSignIn(box, b) {
    const card = h("div.alert-card", null, icon("user", 40), h("h3", null, b.value!), h("p", null, b.detail!));
    box.append(card);
    return clock.animate(b.ms, (t) => { card.style.opacity = String(part(t, 0, 0.15)); });
  },
};

/** The black-and-white look of a security camera. */
function cctv(box: HTMLElement, b: Beat): void {
  document.body.classList.add("cctv");
  const [name, rec] = parts(b.detail);
  const time = h("span"), [hh, mm, ss] = b.value!.split(":").map(Number) as [number, number, number];
  box.append(h("div.cctv-text", null, h("span", null, name!), h("span.rec", null, rec!), time));
  void clock.animate(b.ms, (t) => { time.textContent = [hh, mm, ss + Math.floor((t * b.ms) / 1000)].map((n) => String(n).padStart(2, "0")).join(":"); }).catch(() => {});
}
const IN_3D = new Set(["monitorsTurnRed", "walksIn", "cctvReplay", "walksOut", "danielsView", "danielLeaves"]);

export async function playConsequence(id: string, c: Consequence, w: World): Promise<void> {
  const box = h("div.beat"), caption = h("p.caption", { role: "status" });
  const skip = h("button.skip", { hidden: !seen.has(id), "aria-label": text.consequence.skipLabel, onclick: () => clock.cancel(new Interrupt("jump")) }, text.consequence.skip);
  const frame = h("section.consequence", { role: "dialog", "aria-label": c.title }, h("h2", null, c.title), box, caption, skip);
  const close = show(frame, false);
  const camera = w.camera.position.clone(), { yaw, pitch } = w;
  const timer = clock.wait(2000).then(() => { skip.hidden = false; }).catch(() => {});
  w.mode = "still";
  breachSound();
  try {
    for (const beat of c.beats) {
      box.replaceChildren();
      box.className = "beat";
      document.body.classList.remove("cctv");
      frame.classList.toggle("see-through", IN_3D.has(beat.action));
      caption.textContent = beat.caption;
      if (beat.action === "ransomNote") sound("alarm", 0.25);
      await actions[beat.action]!(box, beat, w);
    }
  } catch (error) {
    if (!(error instanceof Interrupt && error.kind === "jump")) throw error;
  } finally {
    seen.add(id);
    void timer;
    document.body.classList.remove("cctv");
    close();
    w.cleanScreens();
    w.closeDoors();
    w.camera.position.copyFrom(camera);
    w.yaw = yaw; w.pitch = pitch;
    $("stage").classList.remove("cctv");
  }
}
export const knownActions = Object.keys(actions);
