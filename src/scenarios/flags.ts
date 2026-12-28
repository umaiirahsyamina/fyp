/** flags.ts: the red flags of one scenario: which were on the screen, and which the player marked. */
import { anchorsOf, type RedFlag } from "../data/types";

const on = (anchor: string): HTMLElement | null => document.querySelector<HTMLElement>(`#stage [data-anchor="${anchor}"]`);

export class Flags {
  readonly found = new Set<string>();
  /** Flags that have been on the screen, whether or not the player noticed them. */
  readonly seen = new Set<string>();
  constructor(readonly list: RedFlag[], private onFound: (id: string) => void) {}

  /** Remembers which flags are on the screen now. */
  look(): void {
    for (const flag of this.list) if (anchorsOf(flag).some(on)) this.seen.add(flag.id);
  }
  of(anchor: string): RedFlag | undefined { return this.list.find((f) => anchorsOf(f).includes(anchor)); }
  /** Flags the player marked count as spotted. */
  mark(ids: string[]): void {
    for (const id of ids) if (!this.found.has(id)) { this.found.add(id); this.onFound(id); }
  }
}
