/** parts.ts: pieces both rooms share: the walls, doors, keypad, phone and air conditioner. */
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Kit } from "./kit";

/** Something the player can use with E. `reach` is the radius of the area that reacts. */
export interface Thing { id: string; prompt: string; node: TransformNode; reach: number }
export interface Door { node: TransformNode; leaves: { hinge: TransformNode; sign: number }[]; blockIndex: number }
export interface Room {
  kit: Kit;
  things: Thing[];
  doors: Record<string, Door>;
  /** Other people's monitors, which turn red in the USB scene. */
  screens: Mesh[];
  /** The player's own monitor. */
  myScreen?: Mesh;
  /** Ceiling light panels, dimmed in the lockdown. */
  glow: StandardMaterial[];
  beacon?: { node: TransformNode; bulb: Mesh };
  readerLight?: Mesh;
}

interface Shell {
  x: [number, number]; z: [number, number]; height: number;
  wall: StandardMaterial; floor: StandardMaterial; floorUv: number; skirting: StandardMaterial;
  gaps: { n?: [number, number]; s?: [number, number] };
  panels: [number, number][];
}
const DOOR_HEIGHT = 2.2;

/** Floor, ceiling with light panels, and four walls with gaps for the doors. */
export function shell(room: Room, s: Shell): void {
  const { kit } = room;
  const [x0, x1] = s.x, [z0, z1] = s.z, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, T = 0.12;
  kit.box([w, 0.1, d], [cx, -0.1, cz], s.floor, { uv: s.floorUv, r: 0.00001 });
  kit.box([w, 0.1, d], [cx, s.height, cz], kit.grain("ceiling", "#eceae4", 0.03, 9000), { r: 0.001 });
  const lamp = kit.color("#fff8ea", 0, 1).clone(`lamp ${cx}`);
  lamp.disableLighting = true;
  room.glow.push(lamp);
  for (const [x, z] of s.panels) {
    kit.box([0.66, 0.02, 0.66], [x, s.height - 0.018, z], kit.color("#c9cccb", 0.2));
    kit.box([0.6, 0.02, 0.6], [x, s.height - 0.024, z], lamp);
  }
  const strip = (size: [number, number, number], at: [number, number, number]) => {
    kit.box(size, at, s.wall, { r: 0.00001, uv: 0.7 });
  };
  for (const [name, z, out] of [["n", z1, 1], ["s", z0, -1]] as const) {
    const gap = s.gaps[name];
    const runs: [number, number][] = gap ? [[x0, gap[0]], [gap[1], x1]] : [[x0, x1]];
    for (const [a, b] of runs) {
      strip([b - a, s.height, T], [(a + b) / 2, 0, z + (out * T) / 2]);
      kit.box([b - a, 0.09, 0.02], [(a + b) / 2, 0, z - out * 0.01], s.skirting);
      kit.block((a + b) / 2, z + out * 0.25, b - a, 0.5);
    }
    if (gap) strip([gap[1] - gap[0], s.height - DOOR_HEIGHT, T], [(gap[0] + gap[1]) / 2, DOOR_HEIGHT, z + (out * T) / 2]);
  }
  for (const [x, out] of [[x1, 1], [x0, -1]] as const) {
    strip([T, s.height, d], [x + (out * T) / 2, 0, cz]);
    kit.box([0.02, 0.09, d], [x - out * 0.01, 0, cz], s.skirting);
    kit.block(x + out * 0.25, cz, 0.5, d + 1);
  }
}

/** A door in a north or south wall. It opens away from the room. width 1.9 = two leaves. */
export function doubleDoor(room: Room, name: string, x: number, z: number, material: StandardMaterial, side: "n" | "s", width = 1.9): Door {
  const { kit } = room;
  const out = side === "n" ? 1 : -1;
  const frame = kit.color("#20292f", 0.3), steel = kit.color("#c3cacd", 0.7);
  for (const s of [-1, 1]) kit.box([0.06, DOOR_HEIGHT, 0.16], [x + (s * width) / 2, 0, z + out * 0.06], frame);
  kit.box([width + 0.06, 0.06, 0.16], [x, DOOR_HEIGHT - 0.03, z + out * 0.06], frame);
  const node = kit.node(name, x, 1.1, z);
  const leaves: Door["leaves"] = [];
  const count = width > 1.4 ? 2 : 1;
  const leaf = (width - 0.06) / count;
  for (const s of count === 2 ? [-1, 1] : [-1]) {
    const hinge = kit.node(`${name} hinge`, 0, -1.1, out * 0.06);
    hinge.parent = node;
    hinge.position.x = (s * (width - 0.06)) / 2;
    const mid = -s * (leaf / 2);
    // The leaf is built around a tall window.
    const win = 0.2;
    kit.box([leaf - 0.012, 0.95, 0.045], [mid, 0.02, 0], material, { parent: hinge });
    kit.box([leaf - 0.012, 0.3, 0.045], [mid, DOOR_HEIGHT - 0.35, 0], material, { parent: hinge });
    for (const e of [-1, 1]) kit.box([(leaf - win) / 2 - 0.006, 0.9, 0.045], [mid + (e * (leaf + win)) / 4, 0.96, 0], material, { parent: hinge, r: 0.002 });
    const glass = kit.box([win, 0.9, 0.01], [mid, 0.96, 0], glassMaterial(kit), { parent: hinge, r: 0.001 });
    glass.receiveShadows = false;
    kit.box([0.025, 0.34, 0.05], [mid - s * (leaf / 2 - 0.09), 0.92, -out * 0.05], steel, { parent: hinge });
    leaves.push({ hinge, sign: s * out });
  }
  kit.keep(node);
  kit.block(x, z + out * 0.15, width, 0.3);
  return { node, leaves, blockIndex: kit.blocks.length - 1 };
}

function glassMaterial(kit: Kit): StandardMaterial {
  const m = kit.color("#9fc4cf", 0.8, 0.02);
  m.alpha = 0.3;
  return m;
}

/** A wall keypad that faces south (turn its node for other walls). */
export function keypad(kit: Kit, parent: TransformNode): void {
  kit.box([0.15, 0.24, 0.035], [0, -0.12, -0.0175], kit.color("#2b353b", 0.35), { parent, r: 0.012 });
  kit.picture(0.11, 0.045, [0, 0.075, -0.0362], "n", kit.painted("keypad display", [220, 90], (c) => {
    c.fillStyle = "#07140f"; c.fillRect(0, 0, 220, 90); c.fillStyle = "#4cc38a"; c.font = "700 56px 'JetBrains Mono', monospace"; c.textAlign = "center"; c.fillText("_ _ _", 110, 62);
  }, { glow: 1 }), parent);
  for (let i = 0; i < 12; i++)
    kit.box([0.028, 0.024, 0.01], [(i % 3 - 1) * 0.037, 0.02 - Math.floor(i / 3) * 0.034, -0.04], kit.color(i === 11 ? "#4cc38a" : "#dfe4e4", 0.2), { parent, r: 0.004 });
}

/** The player's phone, lying face up. */
export function phone(kit: Kit, parent: TransformNode): void {
  kit.box([0.075, 0.009, 0.155], [0, 0, 0], kit.color("#10161a", 0.6), { parent, r: 0.0044 });
  kit.picture(0.068, 0.146, [0, 0.0094, 0], "up", kit.painted("phone face", [136, 292], (c) => {
    const g = c.createLinearGradient(0, 0, 60, 292); g.addColorStop(0, "#1f5d63"); g.addColorStop(1, "#d9824a"); c.fillStyle = g; c.fillRect(0, 0, 136, 292);
    c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "600 34px sans-serif"; c.fillText("Nexora", 68, 86); c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(16, 130, 104, 40);
  }, { glow: 0.9 }), parent);
}

export function acUnit(kit: Kit, x: number, z: number, side: "e" | "w", y = 2.55): void {
  const out = side === "e" ? -1 : 1;
  kit.box([0.22, 0.28, 0.9], [x, y, z], kit.color("#f1f2ef", 0.2), { r: 0.04 });
  kit.box([0.06, 0.03, 0.8], [x + out * 0.075, y - 0.004, z], kit.color("#8c979c", 0.1));
}
