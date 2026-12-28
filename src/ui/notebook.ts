/** notebook.ts: the riddles for the exit code that the player has earned today. */
import type { Day } from "../core/rules";
import { fill, scenarios, text } from "../data/types";
import { h } from "./dom";

export function codeClues(day: Day): HTMLElement {
  const today = scenarios.filter((s) => s.day === day.day).sort((a, b) => a.order - b.order), t = text.hud;
  return h("div.code-clues", null, h("h3", null, t.cluesTitle),
    day.digits.length ? h("ol", null, ...today.slice(0, day.digits.length).map((s, i) => h("li", null, h("b", null, fill(t.clueLabel, { n: i + 1 })), s.codeClue, day.given.has(i) && h("strong", null, String(s.digit))))) : h("p", null, t.cluesNone));
}
