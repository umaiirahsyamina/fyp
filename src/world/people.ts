/** people.ts: Aina, Daniel and the courier. They share one set of walking and talking animations. */
import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup";
import type { AssetContainer } from "@babylonjs/core/assetContainer";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { clock } from "../core/clock";
import { Actor, type Role } from "./acting";

export type Move = "idle" | "walk" | "talk";

/** Walking speed that each walking clip was made for, in metres per second. */
const paces = new Map<AssetContainer, number>();
/**
 * The walking clips also carry the body forward, then jump back when they repeat.
 * walk() moves the person itself, so that drift is taken out: the feet, the body
 * and anything in the hands stay together.
 */
export function walkOnTheSpot(clip: AssetContainer): void {
  const group = clip.animationGroups[0]!;
  let drift = 0;
  for (const { animation, target } of group.targetedAnimations) {
    if (animation.targetProperty !== "position" || !/Hips/.test((target as { name: string }).name)) continue;
    const keys = animation.getKeys(), first = keys[0]!, last = keys[keys.length - 1]!;
    const moved = (last.value as Vector3).subtract(first.value as Vector3), seconds = (last.frame - first.frame) / animation.framePerSecond;
    drift = moved.length() / seconds;
    if (drift > 20) drift /= 100; // some exporters use centimetres
    animation.setKeys(keys.map((k) => ({ frame: k.frame, value: (k.value as Vector3).subtract(moved.scale((k.frame - first.frame) / (last.frame - first.frame))) })));
  }
  paces.set(clip, drift);
}

/** "LeftArm_012" and "LeftArm" are the same bone: some exporters add numbers. */
const plain = (name: string): string => name.replace(/_\d+$/, "");

export class Person {
  readonly root: TransformNode;
  readonly meshes: AbstractMesh[];
  private moves: Record<Move, AnimationGroup>;
  private weights: Record<Move, number> = { idle: 1, walk: 0, talk: 0 };
  private move: Move = "idle";
  private bones = new Map<string, TransformNode>();
  readonly actor: Actor;
  private pace: number;
  private stride = 1;

  constructor(scene: Scene, name: string, body: AssetContainer, moves: Record<Move, AssetContainer>, role: Role) {
    const copy = body.instantiateModelsToScene((n) => n, true, { doNotInstantiate: true });
    this.root = new TransformNode(name, scene);
    for (const node of copy.rootNodes) node.parent = this.root;
    this.meshes = this.root.getChildMeshes(false);
    for (const node of this.root.getDescendants(false)) if (node instanceof TransformNode) this.bones.set(plain(node.name), node);
    for (const mesh of this.meshes) { mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; }
    this.moves = Object.fromEntries(
      Object.entries(moves).map(([key, container]) => {
        const group = container.animationGroups[0]!.clone(`${name} ${key}`, (old: { name: string }) => this.bones.get(plain(old.name)) ?? null);
        // A few helper targets do not exist on every body; they are left out.
        for (const t of [...group.targetedAnimations]) if (!t.target) group.removeTargetedAnimation(t.animation);
        return [key, group];
      }),
    ) as Record<Move, AnimationGroup>;
    this.pace = paces.get(moves.walk) || 1.4;
    this.actor = new Actor(this.root, (n) => this.bones.get(n), role);
    this.show(false);
  }

  bone(name: string): TransformNode | undefined { return this.bones.get(name); }

  /** Recolours clothes, e.g. { Outfit_Top: "#C9742B" }. */
  dress(colors: Record<string, string>, hide: string[] = []): void {
    for (const mesh of this.meshes) {
      const m = mesh.material as (typeof mesh.material & { albedoColor?: Color3 }) | null;
      if (!m) continue;
      for (const [part, hex] of Object.entries(colors)) if (m.name.includes(part) && m.albedoColor) m.albedoColor = Color3.FromHexString(hex).toLinearSpace().scale(1.7);
      if (hide.some((h) => m.name.includes(h))) mesh.setEnabled(false);
    }
  }

  show(on: boolean): void {
    this.root.setEnabled(on);
    if (!on) this.stare = null;
    for (const [key, group] of Object.entries(this.moves)) {
      if (on && !group.isPlaying) { group.start(true); group.setWeightForAllAnimatables(this.weights[key as Move]); }
      if (!on) group.stop();
    }
  }
  at(x: number, z: number, faceX?: number, faceZ?: number): this {
    this.root.position.set(x, 0, z);
    if (faceX !== undefined) this.face(faceX, faceZ!);
    this.show(true);
    return this;
  }
  face(x: number, z: number): void { this.root.rotation.y = Math.atan2(x - this.root.position.x, z - this.root.position.z); }
  /** Something to stare at instead of the player. */
  stare: Vector3 | null = null;
  get walking(): boolean { return this.move === "walk"; }
  play(move: Move): void { this.move = move; }

  /** Called every frame: blends between moves. */
  update(ms: number): void {
    if (!this.root.isEnabled()) return;
    for (const key of Object.keys(this.weights) as Move[]) {
      const target = key === this.move ? 1 : 0;
      const w = this.weights[key] + Math.max(-1, Math.min(1, target - this.weights[key])) * Math.min(1, ms / 160);
      this.weights[key] = w;
      this.moves[key].setWeightForAllAnimatables(w);
      this.moves[key].speedRatio = clock.paused ? 0 : key === "walk" ? this.stride : 1;
    }
  }
  /** After the clips have posed the body. */
  lateUpdate(ms: number): void {
    if (this.root.isEnabled()) this.actor.pose(clock.paused ? 0 : ms, this.move, this.weights);
  }

  /** Walks along the points at a natural pace. */
  async walk(points: [number, number][], speed = 1.15): Promise<void> {
    this.play("walk");
    this.stride = speed / this.pace; // the steps match the ground covered
    for (const [x, z] of points) {
      const from = this.root.position.clone(), to = new Vector3(x, 0, z);
      const length = Vector3.Distance(from, to);
      if (length < 0.02) continue;
      const start = this.root.rotation.y;
      let turn = Math.atan2(to.x - from.x, to.z - from.z) - start;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      await clock.animate((length / speed) * 1000, (t) => {
        Vector3.LerpToRef(from, to, t, this.root.position);
        this.root.rotation.y = start + turn * Math.min(1, (t * length) / 0.35);
      });
    }
    this.play("idle");
  }
  async turnTo(x: number, z: number): Promise<void> {
    const start = this.root.rotation.y;
    let turn = Math.atan2(x - this.root.position.x, z - this.root.position.z) - start;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    await clock.animate(350, (t) => { this.root.rotation.y = start + turn * t; });
  }
}
