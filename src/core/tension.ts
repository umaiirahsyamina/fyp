/**
 * tension.ts: makes the lockdown feel more and more urgent.
 *
 * One number, `level` (0 calm to 1 panic), rises as time runs out, with every breach,
 * and while the player hesitates over a choice. Everything else follows it: the
 * heartbeat, the low drone, the dark red edge of the screen, the unsteady view.
 * Players can turn it down under Pause > Settings; the rules and the timer stay the same.
 */
import { doorBang, drone, heartbeat, knock, staticNoise, tick } from "./audio";
import { reducedMotion, settings } from "./settings";

export interface Moment {
  /** Share of the day's time that is left, 1 to 0. */
  timeLeft: number;
  secondsLeft: number;
  breaches: number;
  /** Seconds the player has been looking at the same choice. */
  hesitating: number;
  /** The player is walking around with nothing on the screen. */
  roaming: boolean;
  running: boolean;
}

export const tension = { level: 0, sway: [0, 0] as [number, number] };
let beatIn = 0, eventIn = 9, lastSecond = -1, kick = 0, time = 0;

/** How tense a moment is. Kept apart from the effects so that it can be tested. */
export function levelOf(m: Moment): number {
  if (!m.running) return 0;
  const clock = 0.68 * Math.pow(1 - m.timeLeft, 1.2);
  const doubt = 0.22 * Math.min(1, Math.max(0, m.hesitating - 5) / 20);
  return Math.min(1, 0.16 + clock + 0.2 * m.breaches + doubt);
}

/** Runs every frame. `flicker` dips the lights in the room. */
export function updateTension(seconds: number, m: Moment, edge: HTMLElement, flicker: () => void): void {
  const full = settings.tension === "full", goal = full ? levelOf(m) : 0;
  tension.level += (goal - tension.level) * Math.min(1, seconds * (goal > tension.level ? 0.8 : 2));
  const level = tension.level;
  time += seconds;
  drone(level < 0.02 ? 0 : 0.02 + 0.075 * level);

  // The heart: slow at first, racing near the end.
  beatIn -= seconds;
  if (beatIn <= 0) {
    beatIn = 60 / (56 + 82 * level);
    if (level > 0.05) { heartbeat(0.1 + 0.5 * level); kick = 1; }
  }
  kick = Math.max(0, kick - seconds * 3.2);
  edge.style.opacity = String(Math.min(1, level * (reducedMotion() ? 0.75 : 0.62 + 0.38 * kick)));
  const shake = full && !reducedMotion() ? 0.0045 * level : 0;
  tension.sway = [Math.sin(time * 1.1) * shake + Math.sin(time * 2.7) * shake * 0.4, Math.sin(time * 1.7) * shake * 0.8 + kick * shake * 0.5];

  // The last minute ticks, once a second.
  const second = Math.ceil(m.secondsLeft);
  if (m.running && second !== lastSecond && second <= 60 && second > 0) tick(second <= 10 ? 0.16 : 0.07);
  lastSecond = second;

  // Something happens in the building while the player walks around.
  if (!full || !m.running || !m.roaming) return;
  eventIn -= seconds;
  if (eventIn > 0) return;
  eventIn = 9 + Math.random() * 13 * (1.25 - level);
  const events = [() => { doorBang(); }, () => knock(), () => staticNoise(), () => {}];
  events[Math.floor(Math.random() * events.length)]!();
  // At most two short dips, far below the rate that can trigger photosensitive seizures.
  if (!reducedMotion() && Math.random() < 0.65) flicker();
}
export function calm(): void { tension.level = 0; eventIn = 9; drone(0); }
