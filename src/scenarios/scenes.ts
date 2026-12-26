/**
 * scenes.ts: what happens in the 3D world around each scenario. No rules here:
 * the runner calls these at fixed moments, and the game would still work without them.
 */
import { breachSound, sound } from "../core/audio";
import { background, clock } from "../core/clock";
import { PANTRY_X as P, type World } from "../world/world";

export const SEAT = { office: [-1.08, 1.2, 0.82], pantry: [P + 0.9, 1.3, -0.85] } as const;
const DESK_SCREEN: [number, number, number] = [-1.74, 1.0, 0.82];
const LAPTOP_SCREEN: [number, number, number] = [P + 0.12, 1.02, -0.85];

export interface Scene {
  /** When the scenario is announced, while the player is still walking around. */
  arrive?(w: World): void;
  /** After the player uses the scenario's object, before its screen opens. */
  begin?(w: World): Promise<void>;
  /** When a node of the decision tree starts. */
  node?(w: World, nodeId: string): Promise<void> | void;
  /** After an unsafe choice, back at the decision. */
  retry?(w: World): Promise<void> | void;
  end?(w: World, outcome: string): Promise<void> | void;
}

/** The other monitors that are already locked when the player gets to the desk. */
const LOCKED = [1, 4, 0];
function lockScreens(w: World): void { for (const i of LOCKED) w.infect(i); w.infect("mine"); }

let stopRing = (): void => {};

export const scenes: Record<string, Scene> = {
  phishing: {
    begin: (w) => sit(w),
    end: (w) => standUp(w),
  },
  baiting: {
    node(w, id) {
      const carrying = id === "carrying";
      if (carrying) { w.setVisible("usbDrive", false); w.setVisible("usbSpot", true); }
      for (const thing of ["itDropBox", "usbSpot", "printer", "laptop"]) carrying ? w.glowing.add(thing) : w.glowing.delete(thing);
    },
    end(w, outcome) {
      w.setVisible("usbSpot", false);
      if (outcome === "partly") w.setVisible("usbDrive", true);
      w.glowing.clear();
      w.mode = "walk";
    },
  },
  tailgating: {
    async begin(w) {
      sound("door");
      w.badgeLight("#4cc38a");
      w.mode = "still";
      background(w.glide(500, [0.25, 0.9, 2.1], [1.45, 1.62, 3.1]));
      const { courier } = w.people;
      courier.at(0, -0.6, 0, 3);
      const stop = w.follow(courier, 0.9);
      background(courier.walk([[0, 1.5], [0.25, 2.1]]).then(() => courier.turnTo(w.camera.position.x, w.camera.position.z)).then(() => courier.play("talk")).finally(stop));
    },
    node(w, id) {
      if (id !== "callSecurity") return;
      const { courier } = w.people;
      w.glowing.add("wallPhone").add("badgeReader");
      background((async () => {
        await courier.walk([[0, 1.4], [0, -3.1]], 1.6);
        await w.door("exit", true, 500);
        await courier.walk([[0, -5.4]], 1.6);
        courier.show(false);
        await w.door("exit", false, 500);
      })());
    },
    retry(w) {
      w.closeDoors();
      w.stand(1.45, 3.1, 0.25, 0.9, 2.1);
      w.people.courier.at(0.25, 2.1, 1.45, 3.1).play("talk");
    },
    end(w) { w.glowing.clear(); w.badgeLight("#f0645a"); w.people.courier.show(false); w.closeDoors(); w.mode = "walk"; },
  },
  ransomware: {
    arrive(w) {
      sound("alarm", 0.3);
      w.flicker();
      background((async () => {
        for (const i of LOCKED) { await clock.wait(650); w.infect(i); breachSound(); }
        await clock.wait(650);
        w.infect("mine");
      })());
    },
    // The player can reach the desk before the last screen has turned.
    begin: async (w) => { lockScreens(w); await sit(w); },
    async node(w, id) {
      const choosing = id === "tellIT";
      for (const thing of ["wallPhone", "smartphone", "laptop"]) choosing ? w.glowing.add(thing) : w.glowing.delete(thing);
      if (choosing) await standUp(w);
      if (id === "reconnect") await sit(w);
      if (id === "search") await w.glide(500, [-1.27, 0.76, 1.16]);
      if (id === "call") await w.glide(500, [1.85, 1.35, 3.98]);
    },
    // A consequence cleans the screens when it ends.
    retry: (w) => lockScreens(w),
    end(w) { w.glowing.clear(); w.mode = "walk"; },
  },
  smishing: { begin: async (w) => { w.mode = "still"; await w.glide(500, [P + 0.3, 0.93, -0.5]); }, end: (w) => settle(w) },
  vishing: {
    begin: async (w) => { w.mode = "still"; await w.glide(500, [P + 0.3, 0.93, -0.5]); },
    node(_w, id) { ring(id === "incoming" || id === "incomingAgain"); },
    end: (w) => { ring(false); settle(w); },
  },
  shoulderSurfing: {
    async begin(w) {
      w.mode = "still";
      const { daniel } = w.people;
      daniel.at(P + 2.35, 1.5, P + 1.6, -0.8);
      background(daniel.walk([[P + 1.72, 0.2], [P + 1.5, -0.8]]).then(() => daniel.turnTo(P + 0.1, -0.85)));
      await w.glide(600, LAPTOP_SCREEN);
    },
    async node(w, id) {
      if (id === "cut") { w.people.daniel.at(P + 1.5, -0.8, P + 0.1, -0.85); w.stand(P + 2.55, -0.28, P + 0.55, 1.15, -0.9, 1.92); }
      if (id === "login") this.retry!(w);
    },
    retry(w) {
      w.closeDoors();
      w.people.daniel.at(P + 1.5, -0.8, P + 0.1, -0.85);
      w.stand(...pantrySeat(), ...LAPTOP_SCREEN, SEAT.pantry[1]);
    },
    async end(w, outcome) {
      const { daniel } = w.people;
      const away = daniel.walk(outcome === "safe" ? [[P + 2.2, 0.2], [P + 2.3, 1.2]] : [[P + 2.3, 0.6]]);
      background(away.then(() => daniel.turnTo(P, 0)));
      await w.glide(700, [P + 0.9, 1.4, -2.1], [P + 1.15, 1.62, -1.25]);
      w.mode = "walk";
    },
  },
};

export async function sit(w: World): Promise<void> {
  w.mode = "still";
  await w.glide(700, DESK_SCREEN, [...SEAT.office]);
}
export async function standUp(w: World): Promise<void> {
  await w.glide(600, [1.2, 1.1, -1.2], [-0.42, 1.62, 0.82]);
  w.mode = "walk";
}
export const pantrySeat = (): [number, number] => [SEAT.pantry[0], SEAT.pantry[2]];
function settle(w: World): void { w.mode = "seat"; background(w.glide(500, [P - 0.4, 1.0, -0.6])); }

/** The phone rings again and again until it is stopped. */
export function ring(on: boolean): void {
  stopRing();
  stopRing = () => {};
  if (!on) return;
  let active = true, stop = (): void => {};
  stopRing = () => { active = false; stop(); };
  background((async () => { while (active) { stop = sound("ring", 0.5); await clock.wait(6500); } })());
}
