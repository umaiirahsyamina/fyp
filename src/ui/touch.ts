/**
 * touch.ts: playing on a phone or tablet.
 * The left side of the screen is a walking stick, the right side turns the head,
 * and a tap uses the object under the finger. The same game runs underneath.
 */
import { onLanguage } from "../core/language";
import { text } from "../data/types";
import type { Game } from "../game";
import type { World } from "../world/world";
import { $, h, icon } from "./dom";

export const isTouch = matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine) and (any-hover: hover)").matches;

/** Swaps "Press E" and other keyboard words for touch words (text.json, touch.words). */
export function useTouchWords(): void {
  document.body.classList.add("touch");
  for (const [path, words] of Object.entries(text.touch.words)) {
    const keys = path.split("."), last = keys.pop()!;
    const place = keys.reduce((at, k) => at[k] as Record<string, unknown>, text as unknown as Record<string, unknown>) as Record<string, unknown>;
    place[last] = structuredClone(words);
  }
}

const RADIUS = 56;
export function touchControls(world: World, game: Game, canvas: HTMLCanvasElement, can: { roam: () => boolean; pause: () => void; progress: () => void }): void {
  const knob = h("i"), stick = h("div.thumbstick", { hidden: true }, knob);
  document.body.append(stick);
  const progress = h("button", { onclick: can.progress }, icon("star", 22)), pause = h("button", { onclick: can.pause }, icon("pause", 22));
  onLanguage(() => { progress.setAttribute("aria-label", text.touch.progress); pause.setAttribute("aria-label", text.touch.pause); });
  $("hud").append(h("div.touch-buttons", null, progress, pause));

  let walk: { id: number; x: number; y: number } | null = null;
  const fingers = new Map<number, { x: number; y: number; from: [number, number]; at: number }>();
  const drop = (id: number) => {
    fingers.delete(id);
    if (walk?.id === id) { walk = null; world.stick = [0, 0]; stick.hidden = true; }
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (!can.roam()) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, from: [e.clientX, e.clientY], at: performance.now() });
    if (!walk && e.clientX < innerWidth * 0.45 && world.mode === "walk") {
      walk = { id: e.pointerId, x: e.clientX, y: e.clientY };
      stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`;
      knob.style.transform = "";
      stick.hidden = false;
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    if (walk?.id === e.pointerId) {
      let dx = e.clientX - walk.x, dy = e.clientY - walk.y;
      const far = Math.hypot(dx, dy), k = far > RADIUS ? RADIUS / far : 1;
      dx *= k; dy *= k;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      world.stick = far < 7 ? [0, 0] : [dx / RADIUS, -dy / RADIUS];
    } else if (can.roam()) world.look((e.clientX - f.x) * 2.6, (e.clientY - f.y) * 2.6);
    f.x = e.clientX; f.y = e.clientY;
  });
  const up = (e: PointerEvent) => {
    const f = fingers.get(e.pointerId);
    drop(e.pointerId);
    if (!f || e.type !== "pointerup" || !can.roam()) return;
    const still = Math.hypot(e.clientX - f.from[0], e.clientY - f.from[1]) < 12 && performance.now() - f.at < 400;
    if (still) game.interact(world.thingAt(e.clientX, e.clientY)?.id ?? undefined);
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  world.scene.onBeforeRenderObservable.add(() => { if (fingers.size && !can.roam()) for (const id of [...fingers.keys()]) drop(id); });
}
