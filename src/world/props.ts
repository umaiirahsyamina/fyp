/** props.ts: the things people carry or wear, built from the same boxes as the rooms. */
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { Kit } from "./kit";
import type { Person } from "./people";

export function dressPeople(scene: Scene, people: Record<"aina" | "daniel" | "courier", Person>): void {
  const kit = new Kit(scene, new TransformNode("props", scene));
  /** Builds one thing and hands it to a person: either loose in their hands, or fixed to a bone. */
  const make = (person: Person, name: string, build: (node: TransformNode) => void, bone?: string): TransformNode => {
    const node = kit.node(name, 0, 0, 0);
    build(node);
    for (const mesh of kit.keep(node)) { mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; person.meshes.push(mesh); }
    if (bone) {
      const at = person.bone(bone)!;
      at.computeWorldMatrix(true);
      node.position.addInPlace(at.getAbsolutePosition());
      node.computeWorldMatrix(true);
      node.setParent(at);
    } else node.parent = person.root;
    return node;
  };
  const badge = (stripe: string) => (node: TransformNode) => {
    const cord = kit.color("#2a5d78", 0.1);
    // Two cords meet at the card, a little in front of the chest.
    kit.box([0.075, 0.1, 0.004], [0, -0.06, 0.158], kit.color("#f4f1ea", 0.3), { parent: node, r: 0.002 });
    kit.box([0.075, 0.026, 0.006], [0, 0.014, 0.158], kit.color(stripe, 0.2), { parent: node, r: 0.001 });
    kit.box([0.03, 0.034, 0.006], [-0.014, -0.032, 0.1585], kit.color("#8a6a55"), { parent: node, r: 0.001 });
    kit.box([0.007, 0.13, 0.005], [0, 0.04, 0.15], cord, { parent: node, r: 0.001 });
  };

  // Aina: a manager's tablet with today's list, a watch, a staff badge.
  const { aina, daniel, courier } = people;
  aina.actor.props.tablet = make(aina, "tablet", (n) => {
    kit.box([0.17, 0.235, 0.009], [0, -0.1175, 0], kit.color("#23282d", 0.4), { parent: n, r: 0.004 });
    const list = kit.painted("tablet list", [340, 470], (c) => {
      c.fillStyle = "#f7f8f6"; c.fillRect(0, 0, 340, 470); c.fillStyle = "#17465a"; c.fillRect(0, 0, 340, 62);
      for (let i = 0; i < 6; i++) { c.fillStyle = i < 3 ? "#4cc38a" : "#c4cccf"; c.fillRect(24, 92 + i * 60, 30, 30); c.fillStyle = "#5d6a72"; c.fillRect(72, 100 + i * 60, 220 - (i % 3) * 40, 13); }
    }, { glow: 0.5 });
    kit.picture(0.152, 0.215, [0, 0, -0.0052], "s", list, n);
  });
  make(aina, "watch", (n) => kit.cylinder(0.062, 0.022, [0, -0.045, 0], kit.color("#c9a24a", 0.6), n, 14), "RightHand");
  make(aina, "aina badge", badge("#f2a93b"), "Spine2");

  // Daniel: the coffee he is never without, a phone, and a Finance badge.
  daniel.actor.props.mug = make(daniel, "mug", (n) => {
    kit.cylinder([0.076, 0.068], 0.092, [0, 0, 0], kit.color("#d9573f", 0.3), n);
    kit.cylinder(0.064, 0.002, [0, 0.0915, 0], kit.color("#3a2418", 0.4), n);
  });
  daniel.actor.props.phone = make(daniel, "daniel phone", (n) => {
    kit.box([0.072, 0.148, 0.009], [0, -0.074, 0], kit.color("#15181b", 0.5), { parent: n, r: 0.004 });
    kit.box([0.064, 0.136, 0.002], [0, -0.068, -0.0055], kit.color("#bfe3f5", 0, 0.8), { parent: n, r: 0.0005 });
  });
  make(daniel, "daniel badge", badge("#7a5bb0"), "Spine2");

  // The courier: two taped parcels, a company cap and a strap bag. He has no badge, on purpose.
  courier.actor.props.parcel = make(courier, "parcel", (n) => {
    kit.box([0.42, 0.29, 0.32], [0, 0, 0], kit.color("#b98a57", 0.03), { parent: n });
    kit.box([0.055, 0.292, 0.322], [0, 0, 0], kit.color("#d9b98b", 0.2), { parent: n, r: 0.002 });
    kit.box([0.3, 0.17, 0.25], [0.03, 0.29, 0], kit.color("#a97a49", 0.03), { parent: n });
    kit.box([0.302, 0.172, 0.04], [0.03, 0.29, 0], kit.color("#d9b98b", 0.2), { parent: n, r: 0.002 });
    const slip = kit.painted("delivery slip", [300, 200], (c) => {
      c.fillStyle = "#fbfaf5"; c.fillRect(0, 0, 300, 200); c.fillStyle = "#20262b"; c.font = "700 34px sans-serif"; c.fillText("AINA", 20, 48); c.font = "24px sans-serif"; c.fillText("Nexora Sdn Bhd", 20, 84);
      for (let i = 0; i < 34; i++) c.fillRect(20 + i * 7.6, 112, i % 3 ? 3 : 5, 66);
    });
    kit.picture(0.14, 0.095, [-0.11, 0.17, 0.1625], "n", slip, n);
  });
  flattenHair(courier);
  make(courier, "cap", (n) => {
    const cloth = kit.color("#d5742a", 0.05);
    // A round crown, built from narrow rings, with a button on top and a peak in front.
    const wide = (t: number) => 0.228 * Math.sqrt(Math.max(0.0004, 1 - t ** 2.4)), rings = 12, tall = 0.1;
    kit.cylinder([0.228, 0.222], 0.03, [0, 0.092, 0.012], cloth, n, 32);
    for (let i = 0; i < rings; i++) kit.cylinder([wide((i + 1) / rings), wide(i / rings)], tall / rings, [0, 0.122 + i * tall / rings, 0.012], cloth, n, 32);
    const trim = kit.color("#a85518", 0.05);
    kit.cylinder(0.02, 0.007, [0, 0.221, 0.012], trim, n, 12);
    kit.cylinder([0.172, 0.18], 0.008, [0, 0.094, 0.115], trim, n, 28);
  }, "Head");
}

/** Presses the hair on top of the head down, so that it stays inside the cap. */
function flattenHair(person: Person): void {
  for (const mesh of person.meshes) {
    if (!(mesh instanceof Mesh) || !mesh.material?.name.includes("Hair")) continue;
    // The three people share one hair shape, so this one gets its own copy first.
    mesh.makeGeometryUnique();
    const at = mesh.getVerticesData(VertexBuffer.PositionKind)!, line = 1.72, middle = 0.01;
    for (let i = 0; i < at.length; i += 3) {
      const [x, y, z] = [at[i]!, at[i + 1]!, at[i + 2]! - middle];
      if (y < line) continue;
      const squeeze = Math.min(1, 0.086 / Math.hypot(x, z));
      at[i] = x * squeeze; at[i + 1] = line + (y - line) * 0.45; at[i + 2] = middle + z * squeeze;
    }
    mesh.setVerticesData(VertexBuffer.PositionKind, at);
  }
}
