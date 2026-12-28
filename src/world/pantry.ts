/**
 * pantry.ts: the Day 2 staff pantry, 6 x 4.3 m. Its own origin is the middle of the
 * room (the room itself stands at x = 20, well away from the office).
 */
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { Kit, random } from "./kit";
import { acUnit, doubleDoor, keypad, phone, shell, type Room } from "./parts";

const TOP = 0.93; // height of the worktops and of the bar

export function buildPantry(scene: Scene, root: TransformNode): Room {
  const kit = new Kit(scene, root);
  const room: Room = { kit, things: [], doors: {}, screens: [], glow: [] };
  const front = kit.color("#2f4d4a", 0.12), inside = kit.color("#1f2f2e", 0.1);
  const steel = kit.color("#b9c1c4", 0.7), black = kit.color("#14191c", 0.6);
  const worktop = kit.wood("worktop", "#b57f4b", "#6a3f1c", 6);

  shell(room, {
    x: [-3, 3], z: [-2.15, 2.15], height: 2.7,
    wall: kit.grain("pantry plaster", "#a4998a", 0.07, 34000),
    floor: tiles(kit), floorUv: 0.83, skirting: kit.color("#4b443c", 0.1),
    gaps: { s: [1.2, 2.2] },
    panels: [[-1.8, -0.9], [-1.8, 0.9], [0.9, -0.9], [0.9, 0.9]],
  });
  room.doors.pantry = doubleDoor(room, "pantryDoor", 1.7, -2.15, kit.color("#6d4a30", 0.15), "s", 1.0);
  room.things.push({ id: "pantryDoor", prompt: "Pantry door", node: room.doors.pantry.node, reach: 0.6 });
  // A lit corridor behind the door.
  kit.box([2.4, 0.02, 2], [1.7, -0.02, -3.2], kit.color("#8b9094", 0.1));
  kit.box([2.4, 2.7, 0.1], [1.7, 0, -4.2], kit.color("#e8e4da", 0, 0.5));
  for (const x of [0.5, 2.9]) kit.box([0.1, 2.7, 2], [x, 0, -3.2], kit.color("#d9d5cb", 0, 0.2));

  // ------------------------------------------------------ L-shaped kitchen
  const lower = (x: number, z: number, w: number, along: "x" | "z", doors: number) => {
    const size: [number, number, number] = along === "x" ? [w, 0.78, 0.58] : [0.58, 0.78, w];
    kit.box(size, [x, 0.1, z], inside);
    kit.box(along === "x" ? [w, 0.1, 0.5] : [0.5, 0.1, w], [x, 0, z], black);
    for (let i = 0; i < doors; i++) {
      const dw = w / doors, o = -w / 2 + dw * (i + 0.5);
      if (along === "x") {
        kit.box([dw - 0.012, 0.75, 0.02], [x + o, 0.115, z + 0.295], front, { r: 0.004 });
        kit.box([0.14, 0.014, 0.022], [x + o, 0.8, z + 0.315], steel, { r: 0.005 });
      } else {
        kit.box([0.02, 0.75, dw - 0.012], [x + 0.295, 0.115, z + o], front, { r: 0.004 });
        kit.box([0.022, 0.014, 0.14], [x + 0.315, 0.8, z + o], steel, { r: 0.005 });
      }
    }
  };
  // south run (sink), west run (cooker), and the fridge in the north-west corner
  lower(-1.55, -1.85, 1.7, "x", 3);
  lower(-2.7, -1.72, 0.84, "z", 1);
  lower(-2.7, 0.0, 1.0, "z", 2);
  kit.box([2.36, 0.045, 0.64], [-1.84, 0.88, -1.83], worktop, { uv: 0.9 });
  kit.box([0.64, 0.045, 0.79], [-2.68, 0.88, -1.12], worktop, { uv: 0.9 });
  kit.box([0.64, 0.045, 1.0], [-2.68, 0.88, 0.0], worktop, { uv: 0.9 });
  const splash = kit.painted("splash tiles", [512, 512], (c, w, h) => {
    c.fillStyle = "#b9b4a8"; c.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { const v = 224 + random() * 22; c.fillStyle = `rgb(${v},${v - 4},${v - 14})`; c.fillRect(x * 128 + (y % 2) * 64 + 3, y * 64 + 3, 122, 58); }
  }, { shine: 0.35 });
  kit.box([2.4, 0.55, 0.012], [-1.8, TOP, -2.142], splash, { uv: 1.6, r: 0.001 });
  kit.box([0.012, 0.55, 2.7], [-2.992, TOP, -0.8], splash, { uv: 1.6, r: 0.001 });
  // cooker and oven
  kit.box([0.6, 0.88, 0.6], [-2.69, 0.03, -0.75 - 0.05], kit.color("#343c40", 0.4));
  kit.box([0.02, 0.4, 0.5], [-2.385, 0.18, -0.8], black, { r: 0.008 });
  kit.box([0.035, 0.02, 0.44], [-2.365, 0.62, -0.8], steel, { r: 0.008 });
  for (let i = 0; i < 5; i++) { const k = kit.cylinder(0.035, 0.025, [-2.375, 0.76, -1.0 + i * 0.1], steel); k.rotation.z = Math.PI / 2; }
  kit.box([0.56, 0.012, 0.56], [-2.69, 0.915, -0.8], black, { r: 0.004 });
  for (const [x, z] of [[-2.82, -0.93], [-2.56, -0.93], [-2.82, -0.67], [-2.56, -0.67]] as const) kit.cylinder(0.17, 0.003, [x, 0.927, z], kit.color("#3a4348", 0.3), undefined, 32);
  kit.cylinder(0.2, 0.13, [-2.82, 0.93, -0.67], kit.color("#c9502e", 0.4)); kit.ball(0.035, [-2.82, 1.09, -0.67], black); kit.cylinder(0.205, 0.02, [-2.82, 1.055, -0.67], kit.color("#a83e21", 0.4));
  kit.box([0.35, 0.09, 0.6], [-2.82, 1.62, -0.8], steel); kit.box([0.22, 0.9, 0.24], [-2.88, 1.71, -0.8], steel);
  // sink and tap
  kit.box([0.52, 0.012, 0.38], [-1.35, 0.916, -1.83], steel, { r: 0.005 });
  kit.box([0.45, 0.014, 0.31], [-1.35, 0.917, -1.82], kit.color("#69757a", 0.6), { r: 0.005 });
  kit.cylinder(0.03, 0.26, [-1.35, 0.92, -2.03], steel); kit.box([0.025, 0.025, 0.19], [-1.35, 1.17, -1.95], steel);
  // microwave, kettle, jars
  kit.box([0.34, 0.27, 0.48], [-2.78, TOP, 0.05], kit.color("#e8e8e4", 0.3), { r: 0.015 });
  kit.box([0.01, 0.2, 0.32], [-2.607, TOP + 0.035, 0.0], black, { r: 0.004 });
  kit.box([0.012, 0.025, 0.07], [-2.606, TOP + 0.19, 0.225], kit.color("#4cc38a", 0, 0.9), { r: 0.003 });
  kit.cylinder([0.11, 0.16], 0.2, [-2.72, TOP, -1.45], steel); kit.box([0.02, 0.15, 0.03], [-2.61, TOP + 0.04, -1.45], black);
  ["#d9a441", "#7a4a2c", "#e9e2d2"].forEach((hex, i) => { kit.cylinder(0.095, 0.14, [-2.25 + i * 0.13, TOP, -2.02], kit.color(hex, 0.3)); kit.cylinder(0.1, 0.02, [-2.25 + i * 0.13, TOP + 0.14, -2.02], worktop); });
  // upper cabinets
  for (let i = 0; i < 3; i++) kit.box([0.56, 0.68, 0.34], [-1.0 - i * 0.57, 1.62, -1.98], front, { r: 0.008 });
  kit.box([0.34, 0.68, 0.9], [-2.83, 1.62, -1.68], front, { r: 0.008 });
  for (let i = 0; i < 2; i++) kit.box([0.34, 0.68, 0.5], [-2.83, 1.62, -0.2 + i * 0.51], front, { r: 0.008 });
  kit.box([1.7, 0.012, 0.05], [-1.57, 1.605, -1.9], kit.color("#ffe9c0", 0, 1));
  // fridge
  kit.shade(1.1, 1.1, -2.6, 1.6);
  kit.box([0.68, 1.86, 0.74], [-2.65, 0.03, 1.1], kit.color("#cfd5d7", 0.55), { r: 0.025 });
  kit.box([0.012, 0.008, 0.72], [-2.31, 1.2, 1.1], black, { r: 0.002 });
  for (const y of [0.75, 1.28]) kit.box([0.03, 0.34, 0.025], [-2.295, y, 0.84], steel, { r: 0.01 });
  [["#f2a93b", 1.55, 1.2], ["#c9502e", 1.45, 1.32], ["#fdfcf7", 1.6, 1.0]].forEach(([hex, y, z]) => kit.box([0.006, 0.1, 0.1], [-2.309, y as number, z as number], kit.color(hex as string, 0), { r: 0.002 }));
  kit.block(-1.85, -1.83, 2.4, 0.7); kit.block(-2.68, -0.3, 0.7, 3.6);

  // --------------------------------------------------------- breakfast bar
  kit.shade(1.5, 3.2, 0, 0);
  kit.box([0.52, 0.86, 2.3], [-0.08, 0.02, 0], front, { r: 0.008 });
  for (let i = 0; i < 4; i++) kit.box([0.012, 0.74, 0.55], [0.186, 0.07, -0.85 + i * 0.57], kit.color("#38605c", 0.12), { r: 0.004 });
  kit.box([0.86, 0.05, 2.6], [0.05, 0.88, 0], worktop, { uv: 0.9, r: 0.012 });
  kit.block(0.05, 0, 0.86, 2.6);
  for (const z of [-0.85, 0.05, 0.9]) stool(kit, 0.86, z);
  fruit(kit, -0.12, 0.05);
  // plates and snacks
  const white = kit.color("#f6f4ee", 0.35);
  kit.cylinder([0.23, 0.13], 0.018, [0.2, TOP, 0.85], white, undefined, 36);
  for (const [x, z] of [[0.16, 0.82], [0.24, 0.84], [0.2, 0.91]] as const) kit.ball(0.07, [x, TOP + 0.035, z], kit.color("#c98a3c", 0.05));
  kit.cylinder([0.21, 0.12], 0.018, [-0.16, TOP, 0.95], white, undefined, 36);
  kit.cylinder(0.08, 0.1, [-0.05, TOP, -0.5], kit.color("#c9502e", 0.3)); kit.cylinder(0.08, 0.1, [0.3, TOP, 0.35], kit.color("#2f6f73", 0.3));
  kit.box([0.07, 0.2, 0.15], [-0.22, TOP, 0.55], kit.color("#d8b13a", 0.1), { rotY: 0.3 });
  // lunch box beside the laptop
  kit.box([0.2, 0.07, 0.15], [0.2, TOP, -1.17], kit.color("#e07a4a", 0.2), { r: 0.02 }); kit.box([0.205, 0.015, 0.155], [0.2, TOP + 0.065, -1.17], white, { r: 0.007 });
  for (const z of [-0.8, 0.05, 0.9]) {
    kit.cylinder(0.012, 0.75, [0.05, 1.95, z], black); kit.cylinder([0.08, 0.3], 0.18, [0.05, 1.78, z], kit.color("#d99b3d", 0.3), undefined, 32);
    kit.ball(0.09, [0.05, 1.8, z], kit.color("#fff2d0", 0, 1));
  }

  // The player's laptop (its screen looks east, at the south stool) and phone.
  const laptop = kit.node("pantryLaptop", 0.14, TOP, -0.85);
  const grey = kit.color("#8d979c", 0.5);
  kit.box([0.23, 0.014, 0.33], [0.05, 0, 0], grey, { parent: laptop, r: 0.006 });
  kit.box([0.1, 0.002, 0.28], [0.02, 0.0138, 0], kit.color("#1b2226", 0.2), { parent: laptop, r: 0.0009 });
  kit.box([0.065, 0.002, 0.1], [0.115, 0.0138, 0], kit.color("#77828a", 0.4), { parent: laptop, r: 0.0009 });
  const lid = kit.node("lid", 0, 0, 0);
  lid.parent = laptop; lid.position.set(-0.065, 0.012, 0); lid.rotation.z = 0.28;
  kit.box([0.01, 0.22, 0.33], [0, 0, 0], grey, { parent: lid, r: 0.004 });
  kit.picture(0.31, 0.195, [0.0062, 0.112, 0], "w", kit.painted("laptop screen", [620, 390], (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#1e63c9"); g.addColorStop(1, "#0e3a86"); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "600 34px sans-serif"; c.fillText("Pantry door release", w / 2, 110);
    c.fillStyle = "rgba(255,255,255,.92)"; c.fillRect(170, 150, 280, 46); c.fillRect(170, 214, 280, 46); c.fillStyle = "#7f8d96"; c.textAlign = "left"; c.font = "400 22px sans-serif"; c.fillText("intern", 186, 181); c.fillText("Password", 186, 245);
  }, { glow: 1 }), lid);
  room.things.push({ id: "pantryLaptop", prompt: "Use laptop", node: laptop, reach: 0.24 });
  const mobile = kit.node("pantryPhone", 0.3, TOP, -0.5, -1.4);
  phone(kit, mobile);
  room.things.push({ id: "pantryPhone", prompt: "Check phone", node: mobile, reach: 0.13 });

  const pad = kit.node("pantryKeypad", 0.92, 1.35, -2.135, Math.PI);
  keypad(kit, pad);
  room.things.push({ id: "pantryKeypad", prompt: "Enter door code", node: pad, reach: 0.17 });

  // East and north walls: air conditioner, a poster, a bench with a plant.
  acUnit(kit, 2.88, 0, "e", 2.2);
  kit.box([0.02, 0.86, 0.66], [2.98, 1.1, 0], kit.color("#20282d", 0.2));
  kit.picture(0.6, 0.8, [2.965, 1.53, 0], "e", kit.painted("pantry poster", [600, 800], (c, w, h) => {
    c.fillStyle = "#f2a93b"; c.fillRect(0, 0, w, h); c.fillStyle = "#1c2429"; c.textAlign = "center"; c.font = "700 78px 'Space Grotesk', sans-serif";
    ["Wash", "your own", "mug"].forEach((l, i) => c.fillText(l, w / 2, 170 + i * 88)); c.fillStyle = "#fff"; c.fillRect(190, 460, 200, 210); c.lineWidth = 26; c.strokeStyle = "#fff"; c.beginPath(); c.arc(400, 560, 54, -1.5, 1.5); c.stroke();
    c.fillStyle = "#1c2429"; c.font = "500 36px 'Space Grotesk', sans-serif"; c.fillText("Terima kasih!", w / 2, 740);
  }));
  // The scam hotline, for anyone who looks up from the phone.
  const hotline = new StandardMaterial("pantry hotline", scene);
  hotline.diffuseTexture = new Texture("assets/textures/poster-997.jpg", scene);
  hotline.specularColor = Color3.Black();
  kit.box([0.91, 1.26, 0.025], [1.2, 0.97, 2.13], kit.color("#20282d", 0.3), { r: 0.008 });
  kit.picture(0.85, 1.2, [1.2, 1.6, 2.114], "n", hotline);
  kit.plant(2.66, 1.8, 1.25);
  return room;
}

function stool(kit: Kit, x: number, z: number): void {
  const white = kit.color("#f4f3ee", 0.3), steel = kit.color("#b9c1c4", 0.7);
  kit.shade(0.6, 0.6, x, z, 0.45);
  kit.cylinder([0.36, 0.3], 0.06, [x, 0.62, z], white, undefined, 36);
  kit.box([0.04, 0.2, 0.3], [x + 0.16, 0.68, z], white, { r: 0.018 });
  kit.cylinder(0.045, 0.6, [x, 0.02, z], steel); kit.cylinder([0.32, 0.38], 0.02, [x, 0, z], steel, undefined, 36);
  kit.cylinder(0.26, 0.015, [x, 0.25, z], steel, undefined, 28);
  kit.block(x, z, 0.3, 0.3);
}

function fruit(kit: Kit, x: number, z: number): void {
  kit.cylinder([0.32, 0.16], 0.08, [x, TOP, z], kit.color("#e9e4d8", 0.4), undefined, 36);
  const fruits: [string, number, number, number, number][] = [["#cf3d2e", 0.08, -0.07, 0.03, 0], ["#e8942d", 0.085, 0.05, 0.06, 0], ["#7fae3f", 0.08, 0.02, -0.07, 0], ["#e8942d", 0.085, -0.03, -0.01, 0.06], ["#cf3d2e", 0.075, 0.09, -0.02, 0.01]];
  for (const [hex, d, dx, dz, dy] of fruits) kit.ball(d, [x + dx, TOP + 0.09 + dy, z + dz], kit.color(hex, 0.25));
}

function tiles(kit: Kit) {
  return kit.painted("pantry floor", [1024, 1024], (c, w) => {
    c.fillStyle = "#6f6a62"; c.fillRect(0, 0, w, w);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const v = 142 + random() * 14; c.fillStyle = `rgb(${v + 6},${v},${v - 10})`; c.fillRect(x * 512 + 3, y * 512 + 3, 506, 506);
      for (let i = 0; i < 5000; i++) { c.fillStyle = random() > 0.5 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.09)"; const s = 1 + random() * 4; c.fillRect(x * 512 + 3 + random() * 502, y * 512 + 3 + random() * 502, s, s); }
    }
  }, { shine: 0.22 });
}
