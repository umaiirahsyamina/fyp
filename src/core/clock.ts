/**
 * clock.ts: the game's own time.
 *
 * Everything that waits (speech, animations, choices) goes through this clock, so:
 *   - the pause menu can freeze all of it at once;
 *   - when a day ends early, cancel() stops every pending wait and the game moves on.
 */
interface Job { tick(ms: number): void; cancel(reason: unknown): void }

export class Clock {
  paused = false;
  speed = 1;
  private jobs = new Set<Job>();

  /** Called once per frame with the real time that passed. */
  tick(ms: number): void {
    if (this.paused) return;
    for (const job of [...this.jobs]) job.tick(ms * this.speed);
  }

  /** Calls draw(0..1) every frame for `ms` milliseconds. */
  animate(ms: number, draw: (t: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      let elapsed = 0;
      const job: Job = {
        tick: (step) => {
          elapsed += step;
          const t = ms <= 0 ? 1 : Math.min(1, elapsed / ms);
          draw(t);
          if (t === 1) {
            this.jobs.delete(job);
            resolve();
          }
        },
        cancel: reject,
      };
      this.jobs.add(job);
    });
  }

  wait(ms: number): Promise<void> {
    return this.animate(ms, () => {});
  }

  /**
   * A wait for something the player does. `setup` receives the function to call
   * with the answer and returns a clean-up function, which always runs at the end.
   */
  task<T>(setup: (resolve: (value: T) => void) => (() => void) | void): Promise<T> {
    return new Promise((resolve, reject) => {
      let cleanUp: (() => void) | void = undefined;
      let done = false;
      const job: Job = {
        tick: () => {},
        cancel: (reason) => finish(() => reject(reason)),
      };
      const finish = (then: () => void) => {
        if (done) return;
        done = true;
        this.jobs.delete(job);
        then();
        // Runs after setup has returned, even if setup answered at once.
        queueMicrotask(() => cleanUp?.());
      };
      this.jobs.add(job);
      cleanUp = setup((value) => finish(() => resolve(value)));
    });
  }

  /** Stops every pending wait; each of them throws `reason`. */
  cancel(reason: unknown): void {
    const jobs = [...this.jobs];
    this.jobs.clear();
    for (const job of jobs) job.cancel(reason);
  }
}

export const clock = new Clock();

/** Runs something without waiting for it. Being cancelled is normal, so that is not an error. */
export function background(work: Promise<unknown>): void {
  work.catch((error) => {
    if (error instanceof Error && !(error instanceof Interrupt)) console.error(error);
  });
}

/** Thrown through the game's flow when a day or the whole game stops early. */
export class Interrupt extends Error {
  constructor(readonly kind: "dayOver" | "quit" | "jump") {
    super(kind);
  }
}

export const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
