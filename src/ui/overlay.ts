/** overlay.ts: puts panels on the screen and takes them away again. */
import { clock } from "../core/clock";
import { sound } from "../core/audio";
import { $, h } from "./dom";

const stage = (): HTMLElement => $("stage");

/** Shows an element over the game; returns a function that removes it. */
export function show(element: HTMLElement, dim = true): () => void {
  const layer = h(dim ? "div.layer.dim" : "div.layer", null, element);
  stage().append(layer);
  const first = element.querySelector<HTMLElement>("[data-focus]") ?? element.querySelector<HTMLElement>("h1, h2");
  if (first) { if (!first.matches("button,input")) first.tabIndex = -1; first.focus({ preventScroll: true }); }
  return () => layer.remove();
}
export const clearOverlays = (): void => stage().replaceChildren();
export const overlayOpen = (): boolean => stage().childElementCount > 0;

/** Shows a panel made by `make`, which gets the function to call when it is done. */
export function ask<T>(make: (done: (value: T) => void) => HTMLElement, dim = true): Promise<T> {
  return clock.task<T>((resolve) => show(make(resolve), dim));
}

/** A big title on black, such as "4:55 pm". */
export async function timeCard(...lines: string[]): Promise<void> {
  const card = h("div.time-card", null, ...lines.map((l, i) => h(i ? "p" : "h2", null, l)));
  $("fade").append(card);
  await fade(1, 350);
  await clock.wait(1500);
  card.remove();
}
export async function fade(to: number, ms: number): Promise<void> {
  const box = $("fade"), from = Number(box.style.opacity || 0);
  await clock.animate(ms, (t) => { box.style.opacity = String(from + (to - from) * t); });
}
export function setFade(to: number): void { $("fade").replaceChildren(); $("fade").style.opacity = String(to); }

/** The exit keypad. Resolves true with the right code, false when the player steps away. */
export function keypad(title: string, length: number, isCode: (typed: string) => boolean, words: { ready: string; wrong: string; clear: string; enter: string; leave: string }, clues: () => HTMLElement, onWrong: () => void): Promise<boolean> {
  return clock.task<boolean>((done) => {
    let typed = "";
    const slots = h("div.slots.large"), message = h("p", { role: "status" }, words.ready);
    const draw = () => slots.replaceChildren(...Array.from({ length }, (_, i) => h(typed[i] ? "span.typed" : "span", null, typed[i] ?? "")));
    const press = (key: string) => {
      if (/^\d$/.test(key) && typed.length < length) typed += key;
      else if (key === "back") typed = typed.slice(0, -1);
      else if (key === "clear") typed = "";
      else if (key === "enter") {
        if (isCode(typed)) { sound("door"); done(true); return; }
        message.textContent = words.wrong; message.className = "bad"; typed = ""; onWrong();
        slots.classList.remove("shake"); void slots.offsetWidth; slots.classList.add("shake");
      }
      draw();
    };
    const keys = h("div.keys", null, ...["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => h("button", { onclick: () => press(k) }, k)),
      h("button.word", { onclick: () => press("clear") }, words.clear), h("button", { onclick: () => press("0") }, "0"), h("button.word.go", { onclick: () => press("enter") }, words.enter));
    draw();
    const close = show(h("section.panel.keypad", { role: "dialog", "aria-label": title }, h("h2", null, title), h("div.pad", null, slots, message, keys), h("div.riddles", null, clues(), h("button.quiet", { onclick: () => done(false) }, words.leave))));
    const onKey = (e: KeyboardEvent) => {
      if (clock.paused) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("back");
      else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) press("enter");
    };
    addEventListener("keydown", onKey);
    return () => { close(); removeEventListener("keydown", onKey); };
  });
}
