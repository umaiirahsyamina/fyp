/** hud.ts: everything shown over the 3D view while playing. */
import { onLanguage } from "../core/language";
import { text } from "../data/types";
import { RULES, formatTime, type Day } from "../core/rules";
import { $, h, icon } from "./dom";

const t = text.hud;
/** A label that is drawn once and follows the language. */
const labels: [HTMLElement, () => string][] = [];
const label = <T extends HTMLElement>(e: T, words: () => string): T => { labels.push([e, words]); return e; };
const el = {
  timer: h("div.timer"), code: h("div.slots"), breach: h("div.bars"), xp: h("strong"),
  objectiveTop: h("small"), objective: h("p"), hint: h("button.hint", { id: "hint-button" }),
  prompt: h("div.prompt", { hidden: true }), cross: h("div.cross"), notice: h("div.notice", { role: "status" }), help: h("button.help-card", { hidden: true, role: "status" }), banner: h("div.banner", { hidden: true }),
  clickToLook: h("div.click-to-look", { hidden: true }, label(h("b"), () => text.world.clickToLook), label(h("span"), () => text.world.clickToLookHint)),
};
const status = h("section.hud-box.status", { id: "hud-status" }, h("div", null, label(h("small"), () => t.timerLabel), el.timer), h("div", null, label(h("small"), () => t.exitCodeLabel), el.code));
const objective = h("section.hud-box.objective", { id: "hud-objective" }, el.objectiveTop, el.objective);
const right = h("section.hud-box.breach", { id: "hud-breach" }, h("div", null, label(h("small"), () => t.breachLabel), el.breach), h("div", null, label(h("small"), () => t.xpLabel), el.xp));

export const hud = {
  onHint: () => {},
  onUse: () => {},
  build(): void {
    $("hud").append(status, objective, right, el.hint, el.help, label(h("div.controls"), () => t.controls), el.cross, el.prompt, el.notice, el.banner, el.clickToLook);
    el.cross.append(icon("hand", 26));
    el.hint.onclick = () => hud.onHint();
    el.help.onclick = () => hud.help(null);
    el.prompt.addEventListener("click", () => hud.onUse());
    onLanguage(() => { for (const [e, words] of labels) e.textContent = words(); });
    hud.show(false);
  },
  show(on: boolean): void { $("hud").hidden = !on; },
  /** Draws the numbers. xpBefore = XP from earlier days. */
  update(day: Day, xpBefore: number, hint: { label: string; ready: boolean }): void {
    const time = formatTime(day.timeLeft);
    if (el.timer.textContent !== time) el.timer.textContent = time;
    el.timer.classList.toggle("low", day.timeLeft < RULES.redUnderSeconds);
    const code = day.code.map((digit, i) => (i >= day.digits.length ? "" : day.given.has(i) ? String(digit) : "?")), key = code.join(",");
    if (el.code.dataset.code !== key) {
      el.code.dataset.code = key;
      el.code.replaceChildren(...code.map((c) => h(c === "" ? "span" : c === "?" ? "span.clue" : "span.earned", null, c)));
    }
    el.breach.replaceChildren(...Array.from({ length: RULES.breachSlots }, (_, i) => h(i < day.breaches ? "span.full" : "span")));
    el.breach.setAttribute("aria-label", `${day.breaches} / ${RULES.breachSlots}`);
    el.xp.textContent = String(xpBefore + day.xp);
    if (el.hint.dataset.label !== hint.label) { el.hint.dataset.label = hint.label; el.hint.replaceChildren(h("kbd", null, t.hintKey), hint.label); }
    el.hint.disabled = !hint.ready;
  },
  objective(top: string, line: string): void { el.objectiveTop.textContent = top; el.objective.textContent = line; },
  pulse(on: boolean): void { objective.classList.toggle("pulse", on); },
  flash(): void { objective.classList.remove("flash"); void objective.offsetWidth; objective.classList.add("flash"); },
  notice(message: string, ms = 3200): void {
    el.notice.textContent = message;
    el.notice.classList.add("on");
    clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => el.notice.classList.remove("on"), ms);
  },
  prompt(label: string | null, at?: [number, number]): void {
    el.prompt.hidden = !label;
    el.cross.classList.toggle("on", !!label);
    if (!label) return;
    if (el.prompt.dataset.label !== label) { el.prompt.dataset.label = label; el.prompt.replaceChildren(h("kbd", null, text.world.interactKey), label); }
    const x = Math.max(10, Math.min(innerWidth - el.prompt.offsetWidth - 12, at![0] + 34)), y = Math.min(innerHeight - 90, Math.max(20, at![1] - 18));
    el.prompt.style.transform = `translate(${x}px, ${y}px)`;
  },
  /** The hint stays until the step is done, or until it is clicked away. */
  help(words: string | null): void { el.help.hidden = !words; el.help.replaceChildren(h("b", null, t.hintTitle), words ?? ""); },
  crosshair(on: boolean): void { el.cross.hidden = !on; },
  banner(...content: (Node | string)[]): void { el.banner.hidden = content.length === 0; el.banner.replaceChildren(...content); },
  clickToLook(on: boolean): void { el.clickToLook.hidden = !on; },
  box(name: string): HTMLElement { return name === "hint" ? el.hint : $(`hud-${name}`); },
};
let noticeTimer = 0;
