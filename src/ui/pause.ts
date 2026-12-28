/** pause.ts: the pause menu, settings and the Tab progress panel. They work while the game's clock is frozen. */
import { applyVolume, pauseAudio } from "../core/audio";
import { clock } from "../core/clock";
import { saveSettings, settings } from "../core/settings";
import { text } from "../data/types";
import type { Game } from "../game";
import { $, h } from "./dom";
import { codeClues } from "./notebook";
import { badgeGrid } from "./screens";

const t = text.pause;
export const isPaused = (): boolean => clock.paused;

function freeze(on: boolean): void {
  clock.paused = on;
  pauseAudio(on);
  if (!on) $("menu").replaceChildren();
}
export function openPause(game: Game, onQuit: () => void, onSettings: () => void): void {
  if (clock.paused) return;
  freeze(true);
  const put = (...content: Node[]) => {
    const panel = h("section.panel.pause", { role: "dialog", "aria-modal": "true" }, ...content);
    $("menu").replaceChildren(h("div.layer.dim", null, panel));
    panel.querySelector<HTMLElement>("button, input")?.focus();
  };
  const main = () => put(h("h1", null, t.title), h("button.primary", { onclick: () => freeze(false) }, t.resume), h("button", { onclick: options }, t.settings), h("button", { onclick: quit }, t.quit));
  const quit = () => put(h("h1", null, t.quitTitle), h("p", null, t.quitBody), h("button.primary", { onclick: main }, t.quitCancel), h("button", { onclick: () => { freeze(false); onQuit(); } }, t.quitConfirm));
  const slider = (label: string, key: "master" | "voice" | "sensitivity", min: number, max: number) => h("label.slider", null, label, h("input", { type: "range", min: String(min), max: String(max), step: "0.05", value: String(settings[key]), oninput: (e: Event) => { settings[key] = Number((e.target as HTMLInputElement).value); changed(); } }));
  const changed = () => { saveSettings(); applyVolume(); onSettings(); };
  const options = () => put(h("h1", null, t.settings), slider(t.masterVolume, "master", 0, 1), slider(t.voiceVolume, "voice", 0, 1), slider(t.mouseSensitivity, "sensitivity", 0.3, 2.5),
    h("label.tick", null, h("input", { type: "checkbox", checked: settings.subtitles, onchange: (e: Event) => { settings.subtitles = (e.target as HTMLInputElement).checked; changed(); } }), t.subtitles),
    h("fieldset.sizes", null, h("legend", null, t.subtitleSize), ...(["small", "medium", "large"] as const).map((s) => h("label", null, h("input", { type: "radio", name: "size", checked: settings.subtitleSize === s, onchange: () => { settings.subtitleSize = s; changed(); } }), t.subtitleSizes[s]))),
    h("fieldset.sizes", null, h("legend", null, t.tension), ...(["full", "low"] as const).map((s) => h("label", null, h("input", { type: "radio", name: "tension", checked: settings.tension === s, onchange: () => { settings.tension = s; changed(); } }), s === "full" ? t.tensionFull : t.tensionLow)), h("small", null, t.tensionNote)),
    h("button.primary", { onclick: main }, t.back));
  main();
  void game;
}
export const resume = (): void => freeze(false);

/** The Tab panel. The timer keeps running, as in the design. */
export function toggleProgress(game: Game): void {
  const open = $("progress");
  if (open.childElementCount) { open.replaceChildren(); return; }
  open.append(h("section.panel.progress-panel", { role: "dialog" }, h("h2", null, text.hud.progressTitle), codeClues(game.day), badgeGrid(game.run, false), h("p", null, text.hud.progressClose)));
}
