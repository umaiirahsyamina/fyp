/** cues.ts: what the characters do while they say each line. */
import { background, clock } from "../core/clock";
import type { Act } from "./acting";
import type { World } from "./world";

/** Voice line: who acts, what they do, and after how many ms. */
const CUES: Record<string, ["aina" | "daniel" | "courier", Act, number]> = {
  AIN_01: ["aina", "watch", 1500],
  AIN_03: ["aina", "wave", 3600],
  COU_02: ["courier", "hitch", 1400],
  COU_04: ["courier", "hitch", 300],
  DAN_01: ["daniel", "sip", 3000],
  DAN_03: ["daniel", "lean", 0],
  DAN_04: ["daniel", "sorry", 0],
  DAN_06: ["daniel", "phone", 200],
};
export function playCue(world: World, voiceId: string): void {
  const cue = CUES[voiceId];
  if (cue) background(clock.wait(cue[2]).then(() => { const p = world.people[cue[0]]; if (p.root.isEnabled()) p.actor.perform(cue[1]); }));
}
