/**
 * evidence.ts: after a safe choice, the player must say what gave the attack away.
 * This separates players who understood it from players who guessed the right button.
 */
import { track } from "../core/analytics";
import { breachSound } from "../core/audio";
import { RULES } from "../core/rules";
import { fill, text, type Evidence, type Scenario } from "../data/types";
import type { Game } from "../game";
import { h } from "../ui/dom";
import { hud } from "../ui/hud";
import { ask } from "../ui/overlay";
import type { Flags } from "./flags";

/** Returns true when the player picked only real warning signs, within the allowed tries. */
export async function proveIt(game: Game, s: Scenario, flags: Flags, attempt: number): Promise<boolean> {
  // Only what the player has actually had on the screen can be asked for.
  const offered = shuffle(s.evidence.filter((e) => !e.flag || flags.seen.has(e.flag)));
  const needed = Math.min(RULES.evidenceNeeded, offered.filter((e) => e.flag).length);
  if (!needed) return true;
  hud.notice("", 0);
  const startedAt = performance.now();
  let warning = "";
  for (let tries = 1; tries <= RULES.evidenceTries; tries++) {
    const chosen = await choose(offered, needed, warning);
    const right = chosen.filter((e) => e.flag);
    const proven = right.length === needed;
    track("choice_made", { scenarioId: s.id, nodeId: `evidence-${tries}`, optionId: `${chosen.map((e) => e.id).join("+")}:${right.length}/${needed}`, secondsSinceScenarioStart: Math.round((performance.now() - startedAt) / 1000), attempt });
    flags.prove(right.map((e) => e.flag!));
    if (proven) return true;
    game.day.tick(RULES.evidencePenalty);
    game.checkDay();
    breachSound();
    warning = fill(text.evidence.wrong, { right: right.length, total: needed, seconds: RULES.evidencePenalty });
  }
  hud.notice(text.evidence.failed, 6000);
  return false;
}

/** A random order, so the position of a statement never gives it away. */
function shuffle<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function choose(offered: Evidence[], needed: number, warning: string): Promise<Evidence[]> {
  const t = text.evidence;
  return ask<Evidence[]>((done) => {
    const boxes = offered.map((e) => ({ e, box: h("input", { type: "checkbox", value: e.id }) as HTMLInputElement }));
    const picked = () => boxes.filter((b) => b.box.checked);
    const count = h("span.count", { role: "status" });
    const send = h("button.primary", { onclick: () => done(picked().map((b) => b.e)) }, t.send) as HTMLButtonElement;
    const update = () => {
      const n = picked().length;
      count.textContent = fill(t.count, { n, total: needed });
      send.disabled = n !== needed;
      for (const b of boxes) b.box.disabled = n >= needed && !b.box.checked;
    };
    for (const b of boxes) b.box.addEventListener("change", update);
    update();
    return h("section.panel.evidence", { role: "dialog", "aria-label": t.title }, h("h2", null, t.title), h("p", null, fill(t.body, { n: needed })),
      warning && h("p.bad", { role: "alert" }, warning),
      h("div.statements", null, ...boxes.map((b) => h("label.answer", null, b.box, b.e.text))),
      h("div.row", null, count, send));
  });
}
