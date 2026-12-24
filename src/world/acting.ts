/**
 * acting.ts: what each character does on top of the walking, standing and talking
 * clips, so that they behave like people with a job:
 *   Aina, the manager     checks her tablet, looks at her watch, waves goodbye
 *   the courier           grips a heavy parcel, hitches it up, glances round
 *   Daniel from Finance   sips coffee, leans in to read your screen, raises his hands
 *
 * The clips pose the body first. Then the code here turns single bones: an arm is
 * placed by saying where its hand must be ("reach"), and the elbow follows.
 * All positions are in metres from the person's feet: x to the right, y up, z forward.
 */
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Move } from "./people";

export type Side = "Left" | "Right";
export type Act = "watch" | "wave" | "sip" | "lean" | "sorry" | "hitch" | "phone";
/** How long each act takes, in ms. */
const LENGTH: Record<Act, number> = { watch: 1700, wave: 1700, sip: 2600, lean: 3600, sorry: 1900, hitch: 900, phone: 4000 };
const UP = new Vector3(0, 1, 0);
const v = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);

/** 0 to 1 and back to 0, with soft ends: how strongly an act shows at time t (0..1). */
const swell = (t: number, edge = 0.22): number => {
  const k = Math.min(1, t / edge, (1 - t) / edge);
  return k <= 0 ? 0 : k * k * (3 - 2 * k);
};

/** Turns bones after the clip has posed them. */
class Rig {
  private last = new Map<TransformNode, { base: Quaternion; out: Quaternion }>();
  constructor(private root: TransformNode, private bone: (name: string) => TransformNode | undefined) {}

  /** Undoes our own turns on bones that the clip did not move this frame, so they never add up. */
  reset(): void {
    for (const [node, { base, out }] of this.last) if (node.rotationQuaternion!.equals(out)) node.rotationQuaternion!.copyFrom(base);
    this.last.clear();
    this.root.computeWorldMatrix(true);
    this.refresh(this.bone("Hips")!);
  }
  private refresh(node: TransformNode): void {
    node.computeWorldMatrix(true);
    for (const child of node.getChildTransformNodes(true)) this.refresh(child);
  }
  /** Where a bone is, in metres from the person's feet. */
  place(name: string): Vector3 {
    return Vector3.TransformCoordinates(this.bone(name)!.getAbsolutePosition(), Matrix.Invert(this.root.getWorldMatrix()));
  }
  /** Turns a bone by the turn that takes direction `from` to direction `to`. */
  swing(name: string, from: Vector3, to: Vector3, amount = 1): void {
    const node = this.bone(name);
    if (!node?.parent || amount <= 0) return;
    // The turn is worked out in the parent's own space, so mirrored models work too.
    const inside = this.root.getWorldMatrix().multiply(Matrix.Invert((node.parent as TransformNode).getWorldMatrix()));
    const a = Vector3.TransformNormal(from, inside).normalize(), b = Vector3.TransformNormal(to, inside).normalize();
    let turn = Quaternion.FromUnitVectorsToRef(a, b, new Quaternion());
    if (amount < 1) turn = Quaternion.Slerp(Quaternion.Identity(), turn, amount);
    const now = node.rotationQuaternion!;
    if (!this.last.has(node)) this.last.set(node, { base: now.clone(), out: now.clone() });
    now.copyFrom(turn.multiply(now).normalize());
    this.last.get(node)!.out.copyFrom(now);
    this.refresh(node);
  }
  /** Puts a hand at `target`, with the elbow towards `elbow`. */
  reach(side: Side, target: Vector3, elbow: Vector3, amount = 1): void {
    const s = this.place(`${side}Arm`), e = this.place(`${side}ForeArm`), h = this.place(`${side}Hand`);
    const goal = Vector3.Lerp(h, target, amount);
    const upper = Vector3.Distance(s, e), lower = Vector3.Distance(e, h);
    const line = goal.subtract(s), far = Math.min(line.length(), (upper + lower) * 0.995);
    line.normalize();
    const along = (upper * upper - lower * lower + far * far) / (2 * far);
    const out = Math.sqrt(Math.max(0, upper * upper - along * along));
    const side3 = Vector3.Lerp(e.subtract(s).normalize(), elbow.clone().normalize(), amount);
    const pole = side3.subtract(line.scale(Vector3.Dot(side3, line))).normalize();
    const bend = s.add(line.scale(along)).add(pole.scale(out));
    this.swing(`${side}Arm`, e.subtract(s), bend.subtract(s));
    this.swing(`${side}ForeArm`, this.place(`${side}Hand`).subtract(bend), s.add(line.scale(far)).subtract(bend));
  }
  /** Points the fingers along `fingers`, with the thumb side towards `thumb`, and bends them. Returns where the palm faces. */
  hand(side: Side, fingers: Vector3, thumb: Vector3, curl = 0, amount = 1): Vector3 {
    const wrist = () => this.place(`${side}Hand`);
    this.swing(`${side}Hand`, this.place(`${side}HandMiddle1`).subtract(wrist()), fingers, amount);
    const f = this.place(`${side}HandMiddle1`).subtract(wrist()).normalize();
    const across = this.place(`${side}HandIndex1`).subtract(this.place(`${side}HandPinky1`));
    const flat = (d: Vector3) => d.subtract(f.scale(Vector3.Dot(d, f))).normalize();
    this.swing(`${side}Hand`, flat(across), flat(thumb), amount);
    // The palm faces away from the back of the hand; its side depends on which hand it is.
    const f2 = this.place(`${side}HandMiddle1`).subtract(wrist()).normalize();
    const t2 = this.place(`${side}HandIndex1`).subtract(this.place(`${side}HandPinky1`)).normalize();
    const palm = Vector3.Cross(f2, t2).scale(side === "Left" ? -1 : 1);
    if (curl) for (const finger of ["Index", "Middle", "Ring", "Pinky"]) for (const joint of [1, 2]) {
      const a = this.place(`${side}Hand${finger}${joint}`), b = this.place(`${side}Hand${finger}${joint + 1}`);
      const d = b.subtract(a).normalize();
      this.swing(`${side}Hand${finger}${joint}`, d, d.scale(1 - curl).add(palm.scale(curl)), amount);
    }
    return palm;
  }
}

export type Role = "manager" | "courier" | "finance";

export class Actor {
  private rig: Rig;
  private time = Math.random() * 1000;
  private act: { name: Act; at: number } | null = null;
  private next = 2500;
  private sway = 0;
  /** What the person looks at, in world space; null looks straight ahead. */
  gaze: Vector3 | null = null;
  private gazeAmount = 0;
  private lookAt = new Vector3(0, 1.6, 3);
  /** Things in the hands. World.ts builds them. */
  props: { parcel?: TransformNode; tablet?: TransformNode; mug?: TransformNode; phone?: TransformNode } = {};

  constructor(private root: TransformNode, bone: (name: string) => TransformNode | undefined, private role: Role) {
    this.rig = new Rig(root, bone);
  }
  perform(name: Act): void { this.act = { name, at: 0 }; }
  get acting(): Act | null { return this.act?.name ?? null; }

  /** Runs after the clips, every frame. */
  pose(ms: number, move: Move, weights: Record<Move, number>): void {
    this.time += ms;
    this.rig.reset();
    if (this.act && (this.act.at += ms) >= LENGTH[this.act.name]) this.act = null;
    // Between lines and steps, people do the small habits of their job.
    if (move !== "walk" && !this.act && (this.next -= ms) < 0) {
      this.next = 4200 + Math.random() * 4200;
      const habit = { manager: "watch", courier: "hitch", finance: "sip" } as const;
      if (move === "idle" || this.role === "courier") this.perform(habit[this.role]);
    }
    const k = this.act ? swell(this.act.at / LENGTH[this.act.name]) : 0;
    const on = (name: Act) => (this.act?.name === name ? k : 0);
    this[this.role](on, weights);
    this.look(ms, on);
  }

  private look(ms: number, on: (a: Act) => number): void {
    const step = Math.min(1, ms / 260);
    this.gazeAmount += ((this.gaze ? 1 : 0) - this.gazeAmount) * step;
    const down = Math.max(on("watch"), on("phone"));
    if (this.gaze) Vector3.LerpToRef(this.lookAt, Vector3.TransformCoordinates(this.gaze, Matrix.Invert(this.root.getWorldMatrix())), step, this.lookAt);
    const head = this.rig.place("Head");
    const to = this.lookAt.subtract(head).normalize();
    // Nobody turns their head all the way round.
    if (to.z < 0.35) to.z = 0.35;
    if (this.gazeAmount > 0.02) { this.rig.swing("Neck", v(0, 0, 1), to, this.gazeAmount * 0.35 * (1 - down)); this.rig.swing("Head", v(0, 0, 1), to, this.gazeAmount * 0.5 * (1 - down)); }
    if (down) this.rig.swing("Head", v(0, 0, 1), v(-0.2, -0.75, 1), down);
  }

  // --------------------------------------------------------------- the courier
  private courier(on: (a: Act) => number, w: Record<Move, number>): void {
    const { rig } = this, parcel = this.props.parcel!;
    const hitch = on("hitch"), stand = 1 - w.walk;
    // A heavy load: he leans back against it and shifts his weight from foot to foot.
    const shift = Math.sin(this.time / 900) * 0.045 * stand;
    rig.swing("Spine", UP, v(shift, 1, -0.13 - 0.05 * hitch));
    rig.swing("Spine2", UP, v(-shift * 0.6, 1, 0.05));
    // The box rides on his chest, so it rises, dips and sways with every step.
    const chest = rig.place("Spine2");
    this.sway += (chest.x - this.sway) * 0.35;
    parcel.position.set(this.sway, chest.y - 0.33 + 0.055 * hitch, chest.z + 0.335 - 0.02 * hitch);
    parcel.rotation.set(-0.07 - 0.05 * hitch, 0, shift * 0.7 + (chest.x - this.sway) * 1.5);
    parcel.computeWorldMatrix(true);
    const toRoot = Matrix.Invert(this.root.getWorldMatrix());
    const spot = (x: number, y: number, z: number) => Vector3.TransformCoordinates(Vector3.TransformCoordinates(v(x, y, z), parcel.getWorldMatrix()), toRoot);
    for (const side of ["Left", "Right"] as const) {
      const s = side === "Left" ? -1 : 1;
      // Palms flat on the sides near the bottom edge, fingers wrapped under it.
      rig.reach(side, spot(s * 0.232, 0.07, -0.1), v(s * 0.75, -0.9, -0.35));
      rig.hand(side, v(-s * 0.12, -0.16, 1), v(s * 0.1, 1, 0.16), 0.3);
    }
  }

  // --------------------------------------------------------------- the manager
  private manager(on: (a: Act) => number, w: Record<Move, number>): void {
    const { rig } = this, tablet = this.props.tablet!;
    const watch = on("watch"), wave = on("wave");
    rig.swing("Spine", UP, v(0, 1, -0.03));
    // The tablet stays hugged against her side on the left arm.
    const chest = rig.place("Spine2");
    const elbow = v(-0.55, -0.9, -0.25);
    const hold = v(chest.x - 0.13, chest.y - 0.25, chest.z + 0.235);
    rig.reach("Left", hold, elbow);
    rig.hand("Left", v(0.95, 0.12, 0.25), v(0, 1, 0.1), 0.25);
    const palm = rig.place("Left" + "Hand");
    tablet.position.set(palm.x + 0.085, palm.y + 0.075, palm.z + 0.028);
    tablet.rotation.set(-0.12, 0.2, 0.1);
    if (watch) {
      // The watch is on the right wrist, because the left arm is full.
      rig.reach("Right", v(chest.x + 0.06, chest.y - 0.02, chest.z + 0.33), v(0.8, -0.6, 0), watch);
      rig.hand("Right", v(-1, 0.1, 0.15), v(0, 0.1, 1), 0.35, watch);
    }
    if (wave) {
      const swing = Math.sin(this.time / 95) * 0.075;
      rig.reach("Right", v(0.34 + swing, 1.6, 0.24), v(0.9, -0.7, -0.1), wave);
      rig.hand("Right", v(0.1 + swing * 3, 1, 0.08), v(-1, 0.1, 0.1), 0, wave);
    }
    void w;
  }

  // ------------------------------------------------------------- Finance Daniel
  private finance(on: (a: Act) => number, w: Record<Move, number>): void {
    const { rig } = this, mug = this.props.mug!, phone = this.props.phone!;
    const sip = on("sip"), lean = on("lean"), sorry = on("sorry"), texting = on("phone");
    rig.swing("Spine", UP, v(Math.sin(this.time / 1300) * 0.025, 1, 0.04 + 0.42 * lean - 0.16 * sorry));
    rig.swing("Neck", UP, v(0.12 * lean, 1, 0.12 * lean));
    const chest = rig.place("Spine2"), head = rig.place("Head");
    // The right hand never lets go of the coffee.
    const rest = v(chest.x + 0.2, chest.y - 0.24 + Math.sin(this.time / 1300) * 0.006, chest.z + 0.27);
    const lips = v(head.x + 0.09, head.y - 0.07, head.z + 0.225);
    rig.reach("Right", Vector3.Lerp(rest, lips, sip), v(0.7, -0.9 + 0.35 * sip, -0.2));
    const palm = rig.hand("Right", v(-0.45 - 0.55 * sip, 0.1, 1 - 0.9 * sip), v(-0.1, 1, 0), 0.52);
    const grip = rig.place("RightHandMiddle1"), wrist = rig.place("RightHand");
    const middle = Vector3.Lerp(wrist, grip, 0.85).add(palm.scale(0.048));
    mug.position.set(middle.x, middle.y - 0.045, middle.z);
    mug.rotation.set(-0.5 * Math.max(0, sip - 0.7) / 0.3, 0, 0);
    if (sorry) {
      rig.reach("Left", v(-0.24, 1.36, 0.34), v(-0.8, -0.8, -0.1), sorry);
      rig.hand("Left", v(-0.08, 1, 0.12), v(1, 0.05, 0.1), 0, sorry);
    }
    phone.setEnabled(texting > 0.3);
    if (texting) {
      rig.reach("Left", v(-0.1, chest.y - 0.12, chest.z + 0.31), v(-0.8, -0.8, -0.1), texting);
      rig.hand("Left", v(0.35, 0.55, 0.75), v(-0.8, 0.5, 0), 0.3, texting);
      const p = rig.place("LeftHandMiddle1");
      phone.position.set(p.x + 0.015, p.y + 0.03, p.z + 0.0);
      phone.rotation.set(0.75, 0.1, 0);
    }
    void w;
  }
}
