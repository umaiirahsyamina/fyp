/** flags.ts: the red flags of one scenario: which were found, inspect mode, and hints. */
import { anchorsOf, fill, text, type RedFlag } from "../data/types";
import { h, icon } from "../ui/dom";
import { isTouch } from "../ui/touch";

export class Flags {
  readonly found = new Set<string>();
  readonly hinted = new Set<string>();
  /** Flags that have been on the screen, whether or not the player noticed them. */
  readonly seen = new Set<string>();
  readonly panel = h("section.flags");
  private inspecting = false;
  private button = h("button.inspect", { "aria-pressed": "false", onclick: () => this.inspect() });
  private help = h("p.inspect-help", { hidden: true }, text.scenario.inspectOn);
  private title = h("h3");
  private items = h("ul");

  constructor(readonly list: RedFlag[], private onFound: (id: string) => void, private titleText = text.scenario.flagsTitle) {
    this.button.append(icon("search", 20), text.scenario.inspect, h("kbd", null, text.scenario.inspectKey));
    this.panel.append(this.button, this.help, this.title, this.items);
    this.draw();
  }
  /** Starts listening. Returns a function that stops. */
  listen(): () => void {
    const over = (e: Event) => {
      if (!this.inspecting) return;
      for (let at = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-anchor]"); at; at = at.parentElement?.closest<HTMLElement>("[data-anchor]")) this.reveal(at);
    };
    const key = (e: KeyboardEvent) => { if (e.code === "KeyI" && !(e.target instanceof HTMLInputElement)) this.inspect(); };
    // On a phone there is no pointing without tapping, so a tap inspects instead of pressing.
    const tap = (e: Event) => {
      if (!isTouch || !this.inspecting || !(e.target as HTMLElement).closest(".device")) return;
      if ((e.target as HTMLElement).closest(".mail-row")) return;
      e.preventDefault(); e.stopPropagation();
      over(e);
      document.querySelector(".link-preview:not([hidden])")?.scrollIntoView({ block: "nearest" });
    };
    document.addEventListener("click", tap, true);
    document.addEventListener("mouseover", over);
    document.addEventListener("focusin", over);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", tap, true);
      document.removeEventListener("mouseover", over);
      document.removeEventListener("focusin", over);
      document.removeEventListener("keydown", key);
      this.inspect(false);
    };
  }
  get isInspecting(): boolean { return this.inspecting; }
  inspect(on = !this.inspecting): void {
    if (on && !this.panel.isConnected) return;
    this.inspecting = on;
    this.button.setAttribute("aria-pressed", String(on));
    this.help.hidden = !on;
    document.body.classList.toggle("inspecting", on);
  }
  /** Remembers which flags are on the screen now. */
  look(): void {
    for (const flag of this.list) if (anchorsOf(flag).some((a) => document.querySelector(`#stage [data-anchor="${a}"]`))) this.seen.add(flag.id);
  }
  /** Flags the player named in the evidence check count as spotted. */
  prove(ids: string[]): void { ids.forEach((id) => this.found.add(id)); this.draw(); }
  private reveal(at: HTMLElement): void {
    const name = at.dataset.anchor!;
    for (const flag of this.list) {
      if (!anchorsOf(flag).includes(name)) continue;
      at.classList.add("found");
      if (this.found.has(flag.id)) continue;
      this.found.add(flag.id);
      this.onFound(flag.id);
      this.draw();
    }
  }
  /** Outlines a flag that is on the screen now and not found yet. */
  hint(): string | null {
    for (const flag of this.list) {
      if (this.found.has(flag.id) || this.hinted.has(flag.id)) continue;
      const at = anchorsOf(flag).map((a) => document.querySelector<HTMLElement>(`#stage [data-anchor="${a}"]`)).find(Boolean);
      if (!at) continue;
      this.hinted.add(flag.id);
      at.classList.add("hinted");
      at.scrollIntoView({ block: "nearest" });
      this.draw();
      return flag.id;
    }
    return null;
  }
  private draw(): void {
    this.title.textContent = fill(this.titleText, { n: this.found.size, total: this.list.length });
    this.items.replaceChildren(...this.list.map((f) => {
      const found = this.found.has(f.id), hinted = this.hinted.has(f.id);
      return h("li", { className: found ? "found" : hinted ? "hinted" : "" }, icon("flag", 17), found || hinted ? f.text : text.scenario.flagHidden, hinted && !found && h("em", null, text.scenario.hintTag));
    }));
  }
}
