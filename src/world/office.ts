/**
 * office.ts: the Day 1 office, 8 x 8 m.
 * x runs west (-4) to east (+4), z runs south (-4, exit) to north (+4, server room).
 */
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { Kit, random } from "./kit";
import { acUnit, doubleDoor, keypad, phone, shell, type Room } from "./parts";

export function buildOffice(scene: Scene, root: TransformNode): Room {
  const kit = new Kit(scene, root);
  const room: Room = { kit, things: [], doors: {}, screens: [], glow: [] };
  const wall = kit.grain("office wall", "#d9d5cb", 0.05, 30000);
  const thing = (id: string, prompt: string, node: TransformNode, reach = 0.24): void => {
    room.things.push({ id, prompt, node, reach });
  };

  // ---------------------------------------------------------- the room itself
  shell(room, {
    x: [-4, 4], z: [-4, 4], height: 3, wall,
    floor: kit.wood("office floor", "#a9794c", "#5d3a1e", 8), floorUv: 0.62,
    skirting: kit.color("#34434a", 0.1),
    gaps: { n: [-0.95, 0.95], s: [-0.95, 0.95] },
    panels: [[-2, -2], [0, -2], [2, -2], [-2, 0.2], [0, 0.2], [2, 0.2], [-2, 2.4], [0, 2.4], [2, 2.4]],
  });
  const steel = kit.color("#46545c", 0.3);
  room.doors.exit = doubleDoor(room, "exitDoor", 0, -4, steel, "s");
  room.doors.server = doubleDoor(room, "serverDoor", 0, 4, kit.color("#27333b", 0.3), "n");
  thing("exitDoor", "Exit door", room.doors.exit.node, 0.9);
  thing("secureDoor", "Server room door", room.doors.server.node, 0.9);

  // Behind the exit: a short bright corridor.
  kit.box([3, 0.02, 3], [0, -0.02, -5.6], kit.color("#8b9094", 0.1));
  for (const x of [-1.5, 1.5]) kit.box([0.1, 3, 3], [x, 0, -5.6], wall);
  kit.box([3, 3, 0.1], [0, 0, -7.1], kit.color("#e8e4da", 0, 0.5));
  kit.box([3, 0.1, 3], [0, 2.6, -5.6], kit.color("#f3f1ea", 0, 0.5));

  // Behind the server-room door: racks with small lights.
  kit.box([4, 0.02, 3], [0, -0.02, 5.6], kit.color("#3b444b", 0.2));
  kit.box([4, 3, 0.1], [0, 0, 7.1], kit.color("#1d262d", 0.1));
  for (const x of [-2, 2]) kit.box([0.1, 3, 3], [x, 0, 5.6], kit.color("#1d262d", 0.1));
  kit.box([4, 0.1, 3], [0, 2.7, 5.6], kit.color("#27323a", 0.1));
  const lights = kit.painted("rack", [256, 512], (c, w, h) => {
    c.fillStyle = "#0a0f13"; c.fillRect(0, 0, w, h);
    for (let y = 10; y < h; y += 26) {
      c.fillStyle = "#1b242b"; c.fillRect(10, y, w - 20, 21);
      for (let x = 20; x < w - 30; x += 11) {
        c.fillStyle = random() > 0.45 ? ["#35d0a5", "#4aa8ff", "#f2a93b"][Math.floor(random() * 3)]! : "#0c1216";
        c.fillRect(x, y + 8, 5, 5);
      }
    }
  }, { glow: 1 });
  for (const x of [-1.35, -0.45, 0.45, 1.35]) {
    kit.box([0.8, 2.2, 0.7], [x, 0, 6.6], kit.color("#11181d", 0.3));
    kit.picture(0.66, 2.02, [x, 1.1, 6.24], "n", lights);
  }

  // ------------------------------------------------------------- desk pods
  for (const x of [-2, 2]) pod(room, x);
  const mine = kit.node("smartphone", -1.27, 0.742, 1.16, 0.25);
  phone(kit, mine);
  thing("smartphone", "Check phone", mine, 0.12);

  // -------------------------------------------------------------- south wall
  const exitPad = kit.node("exitKeypad", -1.35, 1.35, -3.985, Math.PI);
  keypad(kit, exitPad);
  thing("exitKeypad", "Enter exit code", exitPad, 0.16);

  const beacon = kit.node("beacon", 0, 2.99, -3.3);
  kit.cylinder(0.2, 0.05, [0, -0.05, 0], kit.color("#2b3238", 0.3), beacon);
  const bulb = kit.cylinder([0.17, 0.13], 0.15, [0, -0.2, 0], kit.color("#d8372f", 0.4, 0.35), beacon);
  kit.keep(beacon);
  room.beacon = { node: beacon, bulb };

  const printer = kit.node("printer", 2.75, 0, -3.5);
  const shellWhite = kit.color("#e7e8e6", 0.18), dark = kit.color("#2c343a", 0.2);
  kit.shade(1.3, 1.1, 2.75, -3.5);
  kit.box([0.72, 0.52, 0.62], [0, 0.04, 0], dark, { parent: printer });
  for (const y of [0.09, 0.33]) kit.box([0.64, 0.2, 0.02], [0, y, 0.315], kit.color("#46525a", 0.2), { parent: printer });
  kit.box([0.74, 0.34, 0.64], [0, 0.57, 0], shellWhite, { parent: printer, r: 0.03 });
  kit.box([0.52, 0.05, 0.3], [-0.05, 0.7, 0.19], dark, { parent: printer });
  kit.box([0.4, 0.012, 0.3], [-0.05, 0.752, 0.26], kit.color("#ffffff", 0), { parent: printer });
  kit.box([0.74, 0.12, 0.6], [0, 0.93, -0.01], shellWhite, { parent: printer, r: 0.03 });
  kit.box([0.2, 0.03, 0.13], [0.24, 1.0, 0.31], dark, { parent: printer });
  kit.picture(0.16, 0.09, [0.24, 1.034, 0.31], "up", kit.painted("printer screen", [160, 90], (c) => {
    c.fillStyle = "#123c55"; c.fillRect(0, 0, 160, 90); c.fillStyle = "#e8f4fa"; c.font = "600 20px sans-serif"; c.fillText("Ready", 14, 34); c.fillRect(14, 52, 70, 6); c.fillRect(14, 66, 110, 6);
  }, { glow: 1 }), printer);
  kit.block(2.75, -3.5, 0.8, 0.75);
  thing("printer", "Printer", printer, 0.5);
  kit.cylinder([0.3, 0.23], 0.36, [2.05, 0, -3.72], kit.color("#4a565d", 0.2));
  kit.ball(0.16, [2.03, 0.35, -3.7], kit.color("#f2efe8", 0));
  kit.block(2.05, -3.72, 0.28, 0.28);
  kit.plant(3.62, -3.6, 1.35);

  const usb = kit.node("usbDrive", 1.72, 0.016, -2.95, 0.7);
  kit.box([0.036, 0.018, 0.075], [0, 0, 0], kit.color("#f0bf2c", 0.3), { parent: usb, r: 0.006 });
  kit.box([0.024, 0.01, 0.03], [0, 0.004, 0.05], kit.color("#c9ced2", 0.6), { parent: usb, r: 0.002 });
  kit.box([0.028, 0.002, 0.045], [0, 0.0175, -0.006], kit.color("#ffffff", 0), { parent: usb, r: 0.0009 });
  usb.scaling.setAll(1.8);
  thing("usbDrive", "Pick up USB drive", usb, 0.22);
  const spot = kit.node("usbSpot", 1.72, 0.012, -2.95);
  kit.cylinder(0.3, 0.004, [0, 0, 0], kit.color("#f2a93b", 0, 0.8), spot, 32);
  thing("usbSpot", "Put the USB drive back", spot, 0.25);

  for (const [x, s, r] of [[-3.05, 0.48, 0.15], [-2.5, 0.34, -0.3]] as const) {
    kit.shade(s * 1.7, s * 1.5, x, -3.6);
    kit.box([s, s * 0.72, s * 0.8], [x, 0, -3.6], kit.color("#b98a57", 0.03), { rotY: r });
    kit.box([0.055, s * 0.722, s * 0.802], [x, 0, -3.6], kit.color("#d9b98b", 0.2), { rotY: r, r: 0.002 });
    kit.block(x, -3.6, s, s);
  }
  kit.plant(-3.62, -3.55, 0.8);
  art(kit, 1, 0.7, 0.9, [-2.75, 1.75, -3.96], "s");

  // The floor number is the first riddle of the exit code.
  kit.box([0.5, 0.36, 0.02], [-1.9, 1.62, -3.985], kit.color("#10181d", 0.3));
  kit.picture(0.46, 0.32, [-1.9, 1.8, -3.972], "s", kit.painted("floor sign", [460, 320], (c) => {
    c.fillStyle = "#10181d"; c.fillRect(0, 0, 460, 320); c.textAlign = "center"; c.fillStyle = "#f2a93b"; c.font = "700 170px 'Space Grotesk', sans-serif"; c.fillText("4", 230, 180); c.fillStyle = "#fff"; c.font = "600 52px 'Space Grotesk', sans-serif"; c.fillText("LEVEL 4", 230, 270);
  }, { glow: 0.5 }));

  // -------------------------------------------------------------- north wall
  sign(kit, [0, 2.52, 3.94]);
  const reader = kit.node("badgeReader", 1.25, 1.3, 3.985);
  kit.box([0.1, 0.17, 0.035], [0, -0.085, -0.018], kit.color("#1c242a", 0.4), { parent: reader, r: 0.01 });
  room.readerLight = kit.box([0.06, 0.012, 0.01], [0, 0.045, -0.036], kit.color("#f0645a", 0, 1), { parent: reader, r: 0.003 });
  kit.picture(0.06, 0.06, [0, -0.012, -0.0365], "n", kit.painted("badge icon", [64, 64], (c) => {
    c.fillStyle = "#1c242a"; c.fillRect(0, 0, 64, 64); c.strokeStyle = "#9fb0ba"; c.lineWidth = 5;
    for (const r of [10, 20, 30]) { c.beginPath(); c.arc(12, 32, r, -0.9, 0.9); c.stroke(); }
  }), reader);
  thing("badgeReader", "Tap badge", reader, 0.17);

  const wallPhone = kit.node("wallPhone", 1.85, 1.35, 3.985);
  kit.box([0.2, 0.26, 0.05], [0, -0.13, -0.025], kit.color("#b3372f", 0.25), { parent: wallPhone, r: 0.018 });
  kit.box([0.055, 0.23, 0.05], [-0.055, -0.11, -0.075], kit.color("#8f2a24", 0.35), { parent: wallPhone, r: 0.022 });
  for (let i = 0; i < 9; i++) kit.box([0.02, 0.018, 0.01], [0.02 + (i % 3) * 0.028, 0.01 - Math.floor(i / 3) * 0.028, -0.054], kit.color("#f1e9e6", 0.1), { parent: wallPhone, r: 0.004 });
  thing("wallPhone", "Use wall phone", wallPhone, 0.2);
  label(kit, "SECURITY", [1.85, 1.6, 3.96], 0.26, 0.055);
  clock(room, [2.6, 2.35, 3.93]);

  const drop = kit.node("itDropBox", -1.55, 0, 3.7);
  kit.shade(0.9, 0.75, -1.55, 3.65);
  const blue = kit.color("#2a62b8", 0.2);
  kit.box([0.5, 0.95, 0.42], [0, 0.04, 0], blue, { parent: drop, r: 0.025 });
  kit.box([0.54, 0.05, 0.46], [0, 0.98, 0], kit.color("#1c4688", 0.2), { parent: drop, r: 0.02 });
  kit.box([0.34, 0.04, 0.02], [0, 0.82, -0.212], kit.color("#0c1c36", 0.1), { parent: drop, r: 0.005 });
  kit.picture(0.42, 0.24, [0, 0.62, -0.216], "n", kit.painted("dropbox label", [420, 240], (c) => {
    c.fillStyle = "#2a62b8"; c.fillRect(0, 0, 420, 240); c.fillStyle = "#fff"; c.textAlign = "center";
    c.font = "700 62px 'Space Grotesk', sans-serif"; c.fillText("IT DROP BOX", 210, 92); c.font = "500 32px 'Space Grotesk', sans-serif"; c.fillText("Found a device?", 210, 150); c.fillText("Leave it here.", 210, 192);
  }), drop);
  kit.block(-1.55, 3.7, 0.56, 0.5);
  thing("itDropBox", "IT drop box", drop, 0.5);

  const poster = new StandardMaterial("poster", scene);
  poster.diffuseTexture = new Texture("assets/textures/poster-997.jpg", scene);
  poster.specularColor = Color3.Black();
  kit.box([0.91, 1.26, 0.025], [-2.7, 1.12, 3.98], kit.color("#20282d", 0.3), { r: 0.008 });
  kit.picture(0.85, 1.2, [-2.7, 1.75, 3.964], "n", poster);
  kit.cylinder(0.14, 0.42, [-2.55, 0.28, 3.88], kit.color("#cc2f28", 0.5));
  kit.cylinder([0.05, 0.1], 0.09, [-2.55, 0.7, 3.88], kit.color("#1f262b", 0.4));
  kit.box([0.12, 0.03, 0.03], [-2.52, 0.78, 3.88], kit.color("#1f262b", 0.4));
  kit.picture(0.1, 0.16, [-2.55, 0.5, 3.808], "n", kit.color("#f4f1ea"));
  kit.plant(-3.58, 3.55, 1.4);

  // water cooler and filing cabinet, north-east corner
  kit.shade(0.7, 0.7, 3.66, 3.62);
  kit.box([0.33, 0.98, 0.33], [3.68, 0, 3.7], shellWhite, { r: 0.025 });
  kit.box([0.22, 0.2, 0.02], [3.68, 0.62, 3.53], dark);
  for (const [x, hex] of [[3.63, "#3a7bd0"], [3.73, "#d0453a"]] as const) kit.box([0.03, 0.05, 0.05], [x, 0.76, 3.51], kit.color(hex, 0.2));
  kit.cylinder(0.27, 0.36, [3.68, 1.03, 3.7], kit.color("#8fc3dd", 0.7, 0.12));
  kit.cylinder([0.27, 0.1], 0.06, [3.68, 0.98, 3.7], kit.color("#8fc3dd", 0.7, 0.12));
  kit.block(3.68, 3.7, 0.36, 0.36);
  kit.shade(0.8, 0.8, 3.12, 3.66);
  kit.box([0.46, 1.3, 0.5], [3.12, 0, 3.72], kit.color("#7d8a90", 0.2));
  for (let i = 0; i < 4; i++) {
    kit.box([0.42, 0.29, 0.015], [3.12, 0.05 + i * 0.31, 3.467], kit.color("#8d999f", 0.2));
    kit.box([0.14, 0.018, 0.02], [3.12, 0.24 + i * 0.31, 3.455], kit.color("#d5dade", 0.6));
  }
  kit.block(3.12, 3.72, 0.5, 0.54);

  // ------------------------------------------------------- west and east walls
  kit.box([0.03, 1.12, 2.12], [-3.985, 1.3, 0], kit.color("#aeb6ba", 0.5));
  kit.picture(2.04, 1.04, [-3.965, 1.86, 0], "w", whiteboard(kit));
  kit.box([0.06, 0.02, 1.2], [-3.95, 1.3, 0], kit.color("#aeb6ba", 0.5));
  kit.box([0.03, 1.0, 1.5], [3.985, 1.36, 0], kit.color("#6b4a2f", 0.1));
  kit.picture(1.4, 0.9, [3.965, 1.86, 0], "e", noticeboard(kit));
  acUnit(kit, -3.88, 0, "w"); acUnit(kit, 3.88, 0, "e");
  art(kit, 2, 0.9, 0.65, [3.96, 1.75, -2.3], "e");
  art(kit, 3, 0.65, 0.65, [3.96, 1.75, 2.2], "e");
  return room;
}

/** Four cubicles back to back around a cross of felt dividers. The first is the player's. */
function pod(room: Room, x: number): void {
  const { kit } = room;
  const felt = kit.grain(x < 0 ? "felt teal" : "felt sand", x < 0 ? "#3d6b70" : "#b0683f", 0.12);
  const rail = kit.color("#c9cfd1", 0.4);
  kit.box([0.05, 1.2, 2.96], [x, 0.04, 0], felt, { r: 0.01, uv: 1.5 });
  kit.box([1.7, 1.2, 0.05], [x, 0.04, 0], felt, { r: 0.01, uv: 1.5 });
  kit.box([0.06, 0.03, 2.98], [x, 1.23, 0], rail); kit.box([1.72, 0.03, 0.06], [x, 1.23, 0], rail);
  kit.block(x, 0, 1.74, 3.0);
  for (const side of [1, -1]) for (const end of [1, -1]) {
    const isMine = x < 0 && side === 1 && end === 1;
    // Built facing west (the player's way) and turned round for the other side.
    const desk = kit.node(isMine ? "laptop" : "desk", x + side * 0.03, 0, end * 0.76, side === 1 ? 0 : Math.PI);
    cubicle(room, desk, isMine);
    kit.shade(1.5, 1.9, x + side * 0.55, end * 0.76, 0.5);
    kit.block(x + side * 1.02, end * 0.76 + side * 0.05, 0.42, 0.44);
  }
}

function cubicle(room: Room, desk: TransformNode, isMine: boolean): void {
  const { kit } = room;
  const dark = kit.color("#2a3238", 0.25), metal = kit.color("#aab3b7", 0.5);
  const parent = desk;
  const top = kit.wood("desk wood", "#d8b98d", "#8a6238", 1);
  kit.box([0.8, 0.035, 1.42], [0.41, 0.7, 0], top, { parent, r: 0.01, uv: 0.8 });
  for (const z of [-0.67, 0.67]) kit.box([0.7, 0.7, 0.03], [0.4, 0, z], kit.color("#dfe2e0", 0.1), { parent });
  kit.box([0.5, 0.56, 0.38], [0.4, 0.05, -0.44], kit.color("#dfe2e0", 0.1), { parent });
  for (let i = 0; i < 3; i++) kit.box([0.01, 0.16, 0.34], [0.655, 0.07 + i * 0.18, -0.44], kit.color("#c6ccca", 0.15), { parent });

  // Computer. Only the player's monitor is white.
  const computer = kit.node("computer", desk.position.x, 0, desk.position.z, desk.rotation.y);
  const frame = isMine ? kit.color("#f5f6f4", 0.4) : dark;
  kit.box([0.2, 0.012, 0.24], [0.24, 0.735, 0.06], isMine ? frame : metal, { parent: computer });
  kit.box([0.03, 0.2, 0.05], [0.2, 0.74, 0.06], isMine ? frame : metal, { parent: computer });
  kit.box([0.03, 0.34, 0.56], [0.23, 0.85, 0.06], frame, { parent: computer, r: 0.012 });
  const screen = kit.picture(0.52, 0.3, [0.2465, 1.022, 0.06], "w", screenMaterial(kit, isMine ? "my screen" : `screen ${room.screens.length}`, isMine), computer);
  kit.box([0.13, 0.018, 0.42], [0.5, 0.735, 0.06], frame, { parent: computer, r: 0.006 });
  for (let r = 0; r < 4; r++) kit.box([0.022, 0.006, 0.39], [0.455 + r * 0.03, 0.752, 0.06], isMine ? kit.color("#d9dedc", 0.1) : kit.color("#48545b", 0.1), { parent: computer, r: 0.002 });
  kit.box([0.095, 0.025, 0.06], [0.52, 0.735, 0.36], frame, { parent: computer, r: 0.012 });
  if (isMine) {
    room.myScreen = screen;
    room.things.push({ id: "laptop", prompt: "Use computer", node: computer, reach: 0.4 });
  } else {
    kit.keep(screen);
    room.screens.push(screen);
  }

  // Things people leave on desks.
  const colors = ["#c9502e", "#2f6f73", "#e0b23c", "#5d6f9a"];
  kit.cylinder(0.08, 0.095, [0.42, 0.735, -0.36], kit.color(colors[room.screens.length % 4]!, 0.3), parent);
  kit.box([0.2, 0.02, 0.15], [0.55, 0.735, -0.52], kit.color(colors[(room.screens.length + 1) % 4]!, 0.05), { parent, rotY: 0.2 });
  kit.box([0.28, 0.004, 0.2], [0.3, 0.735, -0.5], kit.color("#fbfaf6", 0), { parent, rotY: -0.15 });
  kit.box([0.004, 0.11, 0.11], [0.0, 0.98, -0.42], kit.color("#f5dc6b", 0), { parent });
  kit.box([0.004, 0.11, 0.11], [0.0, 0.96, -0.56], kit.color("#f0a7a0", 0), { parent });

  // Chair
  const chair = kit.node("chair", 0, 0, 0);
  chair.parent = parent; chair.position.set(1.02, 0, 0.05); chair.rotation.y = isMine ? 0 : (random() - 0.5) * 0.9;
  const seat = kit.grain("seat", "#333f46", 0.12);
  kit.box([0.46, 0.07, 0.46], [0, 0.43, 0], seat, { parent: chair, r: 0.03 });
  kit.box([0.06, 0.5, 0.42], [0.23, 0.55, 0], seat, { parent: chair, r: 0.028 });
  kit.cylinder(0.05, 0.36, [0, 0.08, 0], metal, chair, 12);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    kit.box([0.27, 0.025, 0.04], [Math.cos(a) * 0.14, 0.06, -Math.sin(a) * 0.14], dark, { parent: chair, rotY: a });
    kit.ball(0.05, [Math.cos(a) * 0.27, 0.027, -Math.sin(a) * 0.27], dark, chair);
  }
}

function screenMaterial(kit: Kit, name: string, mail: boolean): StandardMaterial {
  return kit.painted(name, [520, 300], (c) => {
    c.fillStyle = mail ? "#f4f6f8" : ["#12303c", "#2b2438", "#1d3327"][Math.floor(random() * 3)]!; c.fillRect(0, 0, 520, 300);
    if (mail) {
      c.fillStyle = "#17465a"; c.fillRect(0, 0, 520, 36); c.fillStyle = "#fff"; c.font = "700 19px sans-serif"; c.fillText("NexMail", 14, 25);
      c.fillStyle = "#e3e9ed"; c.fillRect(0, 36, 180, 264);
      for (let i = 0; i < 4; i++) { c.fillStyle = i ? "#fff" : "#fdebc8"; c.fillRect(8, 46 + i * 60, 164, 52); c.fillStyle = "#41525c"; c.fillRect(18, 58 + i * 60, 80, 8); c.fillStyle = "#9fb0ba"; c.fillRect(18, 74 + i * 60, 130, 6); }
      c.fillStyle = "#41525c"; c.fillRect(204, 62, 200, 12); c.fillStyle = "#b4c1c9"; for (let i = 0; i < 6; i++) c.fillRect(204, 96 + i * 20, 180 + random() * 100, 7);
    } else {
      for (let i = 0; i < 9; i++) { c.fillStyle = ["#6fd3c1", "#f2c46b", "#8fb7e8", "#7f8d96"][Math.floor(random() * 4)]!; c.fillRect(24 + (i % 3) * 14, 28 + i * 28, 90 + random() * 260, 8); }
    }
  }, { glow: 1 });
}

function clock(room: Room, at: [number, number, number]): void {
  const { kit } = room;
  const ring = kit.cylinder(0.4, 0.04, at, kit.color("#20282d", 0.3), undefined, 40);
  ring.rotation.x = Math.PI / 2; ring.position.y = at[1]; ring.position.z = at[2] + 0.03;
  kit.picture(0.36, 0.36, [at[0], at[1], at[2] - 0.0], "n", kit.painted("clock", [256, 256], (c) => {
    c.fillStyle = "#20282d"; c.fillRect(0, 0, 256, 256);
    c.fillStyle = "#faf8f2"; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill();
    c.translate(128, 128); c.fillStyle = "#20282d";
    for (let i = 0; i < 12; i++) { c.save(); c.rotate((i * Math.PI) / 6); c.fillRect(-3, -114, 6, 20); c.restore(); }
    // five o'clock, when the lockdown starts
    c.save(); c.rotate((5 * Math.PI) / 6); c.fillRect(-5, -64, 10, 74); c.restore(); c.fillRect(-3, -96, 6, 106);
    c.fillStyle = "#d8372f"; c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fill();
  }));
}

function sign(kit: Kit, at: [number, number, number]): void {
  kit.box([1.3, 0.34, 0.03], [at[0], at[1] - 0.17, at[2] + 0.035], kit.color("#10181d", 0.3));
  kit.picture(1.26, 0.3, [at[0], at[1], at[2] + 0.018], "n", kit.painted("server sign", [1008, 240], (c, w, h) => {
    c.fillStyle = "#10181d"; c.fillRect(0, 0, w, h); c.fillStyle = "#fff"; c.textAlign = "center";
    c.font = "700 96px 'Space Grotesk', sans-serif"; c.fillText("SERVER ROOM", w / 2, 118); c.fillStyle = "#f2a93b"; c.font = "500 52px 'Space Grotesk', sans-serif"; c.fillText("Authorised staff only", w / 2, 192);
  }, { glow: 0.6 }));
}

function label(kit: Kit, words: string, at: [number, number, number], w: number, h: number): void {
  kit.picture(w, h, at, "n", kit.painted(`label ${words}`, [416, 88], (c) => {
    c.fillStyle = "#b3372f"; c.fillRect(0, 0, 416, 88); c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "700 58px 'Space Grotesk', sans-serif"; c.fillText(words, 208, 65);
  }));
}

function whiteboard(kit: Kit): StandardMaterial {
  return kit.painted("whiteboard", [1024, 522], (c, w, h) => {
    c.fillStyle = "#fbfcfb"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#1e4f8f"; c.font = "700 56px 'Segoe Print', 'Comic Sans MS', cursive"; c.fillText("WEEKLY PLAN", 50, 84);
    c.fillRect(50, 100, 400, 5); c.font = "400 38px 'Segoe Print', 'Comic Sans MS', cursive";
    ["Mon   Sprint planning 10:00", "Wed   Client demo (Aina)", "Fri     Server room maintenance"].forEach((l, i) => { c.fillStyle = ["#2b2f33", "#b3372f", "#2b2f33"][i]!; c.fillText(l, 60, 175 + i * 68); });
    c.fillStyle = "#2d7a4b"; c.fillText("Welcome to the team, new interns!", 60, 440);
    c.strokeStyle = "#b3372f"; c.lineWidth = 5; c.strokeRect(720, 60, 230, 130); c.beginPath(); c.moveTo(835, 190); c.lineTo(835, 260); c.stroke(); c.strokeRect(740, 260, 190, 90);
  }, { shine: 0.2 });
}

function noticeboard(kit: Kit): StandardMaterial {
  return kit.painted("noticeboard", [840, 540], (c, w, h) => {
    c.fillStyle = "#c39a68"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { c.fillStyle = random() > 0.5 ? "rgba(90,55,20,.25)" : "rgba(255,230,190,.25)"; c.fillRect(random() * w, random() * h, 3, 3); }
    const notes: [number, number, number, number, string, string, string][] = [
      [40, 40, 220, 280, "#fdfcf7", "Fire drill", "Assembly point: car park B"], [300, 60, 200, 200, "#f7e08a", "Futsal", "Thursdays, 8 pm"],
      [540, 40, 260, 180, "#d8ecf2", "Wear your badge", "Visitors sign in at reception"], [300, 300, 220, 190, "#f3c9c0", "Potluck", "Friday lunch, pantry"], [560, 270, 230, 230, "#fdfcf7", "IT helpdesk", "it@nexora.com.my"]];
    for (const [x, y, nw, nh, fill, head, line] of notes) {
      c.save(); c.translate(x + nw / 2, y + nh / 2); c.rotate((random() - 0.5) * 0.09);
      c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(-nw / 2 + 6, -nh / 2 + 8, nw, nh); c.fillStyle = fill; c.fillRect(-nw / 2, -nh / 2, nw, nh);
      c.fillStyle = "#22303a"; c.textAlign = "center"; c.font = "700 30px 'Space Grotesk', sans-serif"; c.fillText(head, 0, -nh / 2 + 62, nw - 20);
      c.font = "400 19px 'Space Grotesk', sans-serif"; c.fillText(line, 0, -nh / 2 + 100, nw - 24);
      c.fillStyle = "rgba(34,48,58,.25)"; for (let i = 0; i < 3; i++) c.fillRect(-nw * 0.35, -nh / 2 + 120 + i * 18, nw * 0.7, 5);
      c.fillStyle = "#c23b30"; c.beginPath(); c.arc(0, -nh / 2 + 16, 9, 0, 7); c.fill(); c.restore();
    }
  });
}

/** Framed prints with simple Malaysian landscapes. */
function art(kit: Kit, n: number, w: number, h: number, at: [number, number, number], face: "s" | "e"): void {
  const wall = face === "s" ? [w + 0.07, h + 0.07, 0.025] : [0.025, h + 0.07, w + 0.07];
  kit.box(wall as [number, number, number], [at[0] + (face === "e" ? 0.02 : 0), at[1] - h / 2 - 0.035, at[2] - (face === "s" ? 0.02 : 0)], kit.color("#2a2320", 0.2), { r: 0.006 });
  kit.picture(w, h, at, face, kit.painted(`art ${n}`, [Math.round(w * 600), Math.round(h * 600)], (c, W, H) => {
    const sets = [["#f3d9b1", "#e58f5b", "#8a4a4f", "#3c2f4a"], ["#cfe5e2", "#7fb7a9", "#3d7a72", "#1f4a4d"], ["#f2e6cf", "#e3a33f", "#b7532f", "#4a2a33"]];
    const [sky, a, b, d] = sets[n - 1] as [string, string, string, string];
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.fillStyle = "#fff6e2"; c.beginPath(); c.arc(W * (0.3 + n * 0.12), H * 0.3, W * 0.12, 0, 7); c.fill();
    [a, b, d].forEach((col, i) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W; x += 6) c.lineTo(x, H * (0.5 + i * 0.16) + Math.sin(x / (W * (0.12 + i * 0.05)) + i * 2 + n) * H * 0.06);
      c.lineTo(W, H); c.fill();
    });
  }));
}
