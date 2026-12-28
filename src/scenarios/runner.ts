/**
 * runner.ts: plays any scenario from scenarios.json, from its first notice to the
 * debrief. It walks the decision tree; the rules for points are in core/rules.ts.
 */
import { track } from "../core/analytics";
import { announce, breachSound, say, sound, success } from "../core/audio";
import { background, clock } from "../core/clock";
import { tr } from "../core/language";
import { reward, RULES, type Outcome } from "../core/rules";
import { fill, text, type Option, type Scenario } from "../data/types";
import type { Game } from "../game";
import { h, icon } from "../ui/dom";
import { hud } from "../ui/hud";
import { ask } from "../ui/overlay";
import { playConsequence } from "./consequences";
import { proveIt } from "./evidence";
import { Flags } from "./flags";
import { scenes } from "./scenes";
import { ScenarioScreen, type Pick } from "./screen";

export async function runScenario(game: Game, s: Scenario): Promise<void> {
  const { world, day } = game;
  const scene = scenes[s.id] ?? {};
  const flags = new Flags(s.redFlags, (flagId) => { game.progress(); track("redflag_found", { scenarioId: s.id, flagId }); });
  game.run.flagsFound.set(s.id, flags.found);
  const screen = new ScenarioScreen(s, s.overlay === "email" || s.overlay === "chat");

  // 1. The notice, and the walk to the object.
  hud.objective(fill(text.hud.objective, { day: s.day, n: s.order, total: day.code.length }), s.objectiveText);
  if (s.id === "baiting") world.setVisible("usbDrive", true);
  if (s.id === "vishing") void scene.node?.(world, "incoming");
  scene.arrive?.(world);
  if (s.activation) { sound("ping"); hud.notice(s.activation.notice, 5000); }
  game.target(s.locationObjectId);
  await game.use([s.locationObjectId]);
  game.target(null);
  track("scenario_start", { scenarioId: s.id, timeLeft: Math.round(day.timeLeft) });
  const startedAt = performance.now();
  await scene.begin?.(world);

  // 2. The decision tree.
  game.busy = true;
  const visited = new Set<string>();
  let nodeId = s.startNode, attempt = 1;
  let ending: { outcome: Outcome; option: Option } | null = null;
  try {
    while (!ending) {
      const node = s.nodes[nodeId]!;
      const again = visited.has(nodeId);
      visited.add(nodeId);
      game.progress();
      if (node.help) game.help(`${s.id}:${node.help[0]}`, node.help);
      await scene.node?.(world, nodeId);
      const inWorld = node.options.length > 0 && node.options.every((o) => o.target);
      let choice: Pick;

      if (inWorld) {
        // The choice is made by carrying or using something in the room.
        screen.hide();
        world.mode = "walk";
        hud.banner(...(s.id === "baiting" ? [icon("usb"), h("b", null, text.hud.carrying)] : []), h("span", null, node.prompt!));
        const used = await game.use(node.options.map((o) => o.target!));
        hud.banner();
        choice = node.options.find((o) => o.target === used)!;
        if (choice.next) world.mode = "still";
      } else {
        screen.render(node, nodeId);
        node.view === "cut" ? screen.hide() : screen.open();
        if (s.id === "baiting") world.mode = "still";
        if (node.waitMs && !again) await clock.wait(node.waitMs);
        if (node.messages && !again) await screen.messages(node.messages);
        if (!again) for (const id of node.speakerLines ?? []) { screen.line(id); await say(id); }
        if (node.autoNext) { nodeId = node.autoNext; continue; }

        const picking = screen.pick(node.options, node.leave);
        if (node.idle && !again) {
          let waiting = true;
          void picking.finally(() => (waiting = false)).catch(() => {});
          const { afterMs, voice } = node.idle;
          background(clock.wait(afterMs).then(async () => { if (waiting) { screen.line(voice); await say(voice); } }));
        }
        choice = await picking;
        flags.look();
        if (choice === "leave") {
          screen.hide();
          await scene.end?.(world, "leave");
          game.target(s.locationObjectId);
          await game.use([s.locationObjectId]);
          game.target(null);
          await scene.begin?.(world);
          screen.open();
          continue;
        }
      }

      track("choice_made", { scenarioId: s.id, nodeId, optionId: choice.id, outcome: choice.outcome, secondsSinceScenarioStart: Math.round((performance.now() - startedAt) / 1000), attempt });
      if (choice.penalty) { day.tick(choice.penalty); breachSound(); }
      if (choice.notice) hud.notice(choice.notice, 7000);
      game.checkDay();
      if (choice.say) screen.you(choice.say);
      if (choice.feedbackVoice) { screen.line(choice.feedbackVoice); await say(choice.feedbackVoice); }
      if (!choice.outcome) {
        nodeId = choice.next!;
        continue;
      }

      // 3. An unsafe choice: see what happens, then try the same decision again.
      if (choice.outcome === "unsafe") {
        screen.hide();
        game.hold(true);
        await playConsequence(`${s.id}`, s.consequences[choice.consequenceId!]!, world);
        day.breach(s.id);
        track("breach", { scenarioId: s.id, breachCount: day.breaches });
        breachSound();
        await debrief(game, s, flags, "unsafe", choice, 0);
        game.hold(false);
        game.checkDay();
        attempt += 1;
        await scene.retry?.(world);
        continue;
      }
      ending = { outcome: choice.outcome, option: choice };
    }
  } finally {
    game.busy = false;
    game.help(null);
    hud.banner();
  }

  // 4. The reward, the debrief and the clue to the next check.
  screen.hide();
  const { outcome, option } = ending;
  if (option.report) track("reported", { scenarioId: s.id, channel: option.report });
  world.mode = "still";
  const proven = outcome !== "safe" || (await proveIt(game, s, screen, flags, attempt));
  game.run.checks.set(s.id, { outcome, proven });
  const earned = reward(outcome, attempt > 1, proven);
  day.digits.push(s.digit);
  day.xp += earned.xp;
  if (earned.badge) { game.run.badges.add(s.badge); game.run.firstTrySafe += 1; }
  success();
  game.hold(true);
  await debrief(game, s, flags, outcome, option, earned.xp, earned.badge);
  game.hold(false);
  await scene.end?.(world, outcome);
  if (s.clue) {
    const clue = option.report && s.clue.ifReported ? s.clue.ifReported : s.clue;
    background(announce(clue.speaker ?? "", clue.text));
    await clock.wait(1200);
  }
}

/** What to learn: the red flags one by one, then the lesson. */
async function debrief(game: Game, s: Scenario, flags: Flags, outcome: Outcome, option: Option, xp: number, badge = false): Promise<void> {
  const t = text.debrief;
  const items = s.redFlags.map((f) => {
    const found = flags.found.has(f.id);
    return h("li", { className: found ? "found" : outcome === "safe" && flags.seen.has(f.id) ? "missed" : "" }, icon(found ? "check" : "flag", 20), h("span", null, f.text), outcome === "safe" && h("em", null, found ? t.spotted : flags.seen.has(f.id) ? t.missed : t.notSeen));
  });
  const over = outcome === "unsafe" && game.day.failed;
  const facts = outcome === "unsafe" ? [fill(t.breach, { seconds: RULES.breachPenalty })] : [fill(t.digit, { n: s.order, clue: s.codeClue }), fill(t.xp, { xp }), ...(badge ? [fill(t.badge, { badge: tr(s.badge) })] : [])];
  const tip = option.tip ?? (outcome === "partly" ? t.defaultTip : null);
  const message = outcome === "unsafe" ? s.consequences[option.consequenceId!]!.message : null;
  const showing = ask<void>((done) => h("section", { className: `panel debrief ${outcome}`, role: "dialog", "aria-label": t.title },
    h("p.outcome", null, text.outcomes[outcome]), h("h2", null, message ?? s.title), h("p.facts", null, ...facts.map((f) => h("span", null, f))),
    h("h3", null, t.redFlags), h("ul", null, ...items),
    h("div.lesson", null, h("h3", null, t.lesson), h("p", null, s.debrief.lesson), s.debrief.card && h("p.card-text", null, s.debrief.card), tip && h("p.card-text", null, tip)),
    h("button.primary", { onclick: () => done() }, outcome === "unsafe" && !over ? t.retry : text.common.continue)));
  background((async () => { for (const item of items) { await clock.wait(380); item.classList.add("on"); } })());
  await showing;
}
