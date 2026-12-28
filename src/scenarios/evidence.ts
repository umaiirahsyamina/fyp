/**
 * evidence.ts: after a safe ending, the player marks on the screen what gave the attack away.
 * This separates players who understood it from players who were lucky.
 */
import { track } from "../core/analytics";
import { breachSound } from "../core/audio";
import { RULES } from "../core/rules";
import { fill, text, type Scenario } from "../data/types";
import type { Game } from "../game";
import { h } from "../ui/dom";
import { hud } from "../ui/hud";
import type { Flags } from "./flags";
import type { ScenarioScreen } from "./screen";

/** Returns true when the player marked enough warning signs and nothing that is normal, within the allowed tries. */
export async function proveIt(game: Game, s: Scenario, screen: ScenarioScreen, flags: Flags, attempt: number): Promise<boolean> {
  const t = text.evidence, marked = new Set<string>(), startedAt = performance.now();
  hud.notice("", 0);
  hud.banner();
  screen.board(marked);
  // Only what is on the board can be marked. A board of two screens keeps what was seen on both.
  if (!s.boardViews) flags.seen.clear();
  flags.look();
  const needed = Math.min(RULES.evidenceNeeded, flags.seen.size);
  let mistakes: string[] = [], warning = "";
  const reveal = () => { const next = s.redFlags.find((f) => flags.seen.has(f.id) && ![...marked].some((a) => flags.of(a) === f)); if (next) screen.outline([next.anchor].flat()); };
  try {
    for (let tries = 1; tries <= RULES.evidenceTries; tries++) {
      game.help(`${s.id}:marking`, t.help, reveal);
      await screen.mark(marked, needed, h("h2", null, t.title), h("p", null, fill(t.body, { n: needed })),
        warning && h("div.bad", { role: "alert" }, h("p", null, warning), h("ul", null, ...mistakes.map((m) => h("li", null, m)))));
      const wrong = s.decoys.filter((d) => marked.has(d.anchor)), right = [...marked].filter((a) => flags.of(a));
      track("choice_made", { scenarioId: s.id, nodeId: `evidence-${tries}`, optionId: `${[...marked].join("+")}:${right.length}/${needed}`, secondsSinceScenarioStart: Math.round((performance.now() - startedAt) / 1000), attempt });
      flags.mark(right.map((a) => flags.of(a)!.id));
      if (!wrong.length) return true;
      game.day.tick(RULES.evidencePenalty);
      game.checkDay();
      breachSound();
      for (const d of wrong) marked.delete(d.anchor);
      mistakes = wrong.map((d) => d.why);
      warning = fill(t.wrong, { seconds: RULES.evidencePenalty });
    }
  } finally { screen.hide(); game.help(null); }
  hud.notice(t.failed, 6000);
  return false;
}
