/**
 * kit.ts: the small building set used to make both rooms.
 *
 * Every piece of furniture is made in code from soft-edged boxes, cylinders and
 * painted textures, so the rooms download nothing. When a room is finished, all
 * its still pieces with the same material are merged into one mesh, which keeps
 * the number of draw calls (and so the graphics work) small.
 */
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";

type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

/** A solid the player cannot walk through, seen from above. */
export interface Block { minX: number; maxX: number; minZ: number; maxZ: number }

let seed = 7;
/** Repeatable random numbers, so the rooms look the same every time. */
export const random = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

export class Kit {
  readonly blocks: Block[] = [];
  private materials = new Map<string, StandardMaterial>();
  private still: Mesh[] = [];

  constructor(readonly scene: Scene, readonly root: TransformNode) {}

  // ------------------------------------------------------------- materials
  color(hex: string, shine = 0.08, glow = 0): StandardMaterial {
    const key = `${hex}/${shine}/${glow}`;
    let m = this.materials.get(key);
    if (!m) {
      m = new StandardMaterial(key, this.scene);
      m.diffuseColor = Color3.FromHexString(hex);
      m.specularColor = new Color3(shine, shine, shine);
      m.specularPower = 40;
      if (glow) m.emissiveColor = m.diffuseColor.scale(glow);
      this.materials.set(key, m);
    }
    return m;
  }

  /** A material painted on a canvas. metres = how much of the world one copy covers. */
  painted(name: string, size: [number, number], paint: Paint, options: { shine?: number; glow?: number } = {}): StandardMaterial {
    let m = this.materials.get(name);
    if (!m) {
      const texture = new DynamicTexture(name, { width: size[0], height: size[1] }, this.scene, true);
      const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
      paint(ctx, size[0], size[1]);
      texture.update();
      texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
      texture.anisotropicFilteringLevel = 8;
      m = new StandardMaterial(name, this.scene);
      m.diffuseTexture = texture;
      const shine = options.shine ?? 0.04;
      m.specularColor = new Color3(shine, shine, shine);
      m.specularPower = 50;
      if (options.glow) {
        m.emissiveTexture = texture;
        m.emissiveColor = new Color3(options.glow, options.glow, options.glow);
        m.disableLighting = options.glow >= 1;
      }
      this.materials.set(name, m);
    }
    return m;
  }

  wood(name: string, base: string, dark: string, planks: number): StandardMaterial {
    return this.painted(name, [1024, 1024], (c, w, h) => {
      const step = w / planks;
      for (let i = 0; i < planks; i++) {
        const cut = random() * h;
        for (const [y0, y1] of [[0, cut], [cut, h]] as const) {
          c.save();
          c.beginPath(); c.rect(i * step, y0, step, y1 - y0); c.clip();
          c.fillStyle = base; c.fillRect(i * step, y0, step, y1 - y0);
          c.globalAlpha = random() * 0.28; c.fillStyle = dark; c.fillRect(i * step, y0, step, y1 - y0);
          c.strokeStyle = dark;
          for (let g = 0; g < 26; g++) {
            const x = (i + random()) * step, bend = (random() - 0.5) * step * 0.25;
            c.globalAlpha = 0.05 + random() * 0.14; c.lineWidth = 0.6 + random() * 2.2;
            c.beginPath(); c.moveTo(x, y0); c.bezierCurveTo(x + bend, y0 + h * 0.3, x - bend, y0 + h * 0.6, x + bend / 2, y1); c.stroke();
          }
          c.restore();
          if (planks > 1) { c.globalAlpha = 0.5; c.fillStyle = "#1c120a"; c.fillRect(i * step, y0, 2.5, y1 - y0); c.fillRect(i * step, y0, step, 2.5); }
          c.globalAlpha = 1;
        }
      }
    }, { shine: 0.16 });
  }

  /** Noise on a flat colour: plaster, felt, carpet. */
  grain(name: string, base: string, strength: number, dots = 26000, shine = 0.02): StandardMaterial {
    return this.painted(name, [512, 512], (c, w, h) => {
      c.fillStyle = base; c.fillRect(0, 0, w, h);
      for (let i = 0; i < dots; i++) {
        c.fillStyle = random() > 0.5 ? `rgba(255,255,255,${random() * strength})` : `rgba(0,0,0,${random() * strength})`;
        const s = 1 + random() * 2.4;
        c.fillRect(random() * w, random() * h, s, s);
      }
    }, { shine });
  }

  // ---------------------------------------------------------------- shapes
  private place<T extends Mesh>(mesh: T, at: number[], material: StandardMaterial, parent?: TransformNode): T {
    mesh.position.set(at[0]!, at[1]!, at[2]!);
    mesh.material = material;
    mesh.parent = parent ?? this.root;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    this.still.push(mesh);
    return mesh;
  }

  /** A box with soft edges. `at` is the centre of its base. uv = texture copies per metre. */
  box(size: [number, number, number], at: [number, number, number], material: StandardMaterial, o: { r?: number; uv?: number; parent?: TransformNode; rotY?: number } = {}): Mesh {
    const [w, h, d] = size;
    const mesh = softBox(this.scene, w, h, d, Math.min(o.r ?? 0.012, w / 2.01, h / 2.01, d / 2.01), o.uv ?? 1);
    this.place(mesh, [at[0], at[1] + h / 2, at[2]], material, o.parent);
    if (o.rotY) mesh.rotation.y = o.rotY;
    return mesh;
  }

  cylinder(d: number | [number, number], h: number, at: [number, number, number], material: StandardMaterial, parent?: TransformNode, sides = 20): Mesh {
    const [top, bottom] = Array.isArray(d) ? d : [d, d];
    const mesh = CreateCylinder("cyl", { diameterTop: top, diameterBottom: bottom, height: h, tessellation: sides }, this.scene);
    return this.place(mesh, [at[0], at[1] + h / 2, at[2]], material, parent);
  }

  ball(d: number, at: [number, number, number], material: StandardMaterial, parent?: TransformNode): Mesh {
    return this.place(CreateSphere("ball", { diameter: d, segments: 10 }, this.scene), at, material, parent);
  }

  /** A flat picture. face = the side of the room it hangs on, so it looks inwards. */
  picture(w: number, h: number, at: [number, number, number], face: "n" | "s" | "e" | "w" | "up", material: StandardMaterial, parent?: TransformNode): Mesh {
    const mesh = CreatePlane("picture", { width: w, height: h }, this.scene);
    this.place(mesh, at, material, parent);
    if (face === "up") mesh.rotation.x = Math.PI / 2;
    else mesh.rotation.y = { n: 0, e: Math.PI / 2, s: Math.PI, w: -Math.PI / 2 }[face];
    return mesh;
  }

  /** A soft dark patch under furniture, so it looks as if it stands on the floor. */
  shade(w: number, d: number, x: number, z: number, strength = 0.55): void {
    const m = this.painted("shade", [128, 128], (c, s) => {
      const g = c.createRadialGradient(s / 2, s / 2, s * 0.12, s / 2, s / 2, s / 2);
      g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.55, "rgba(0,0,0,.6)"); g.addColorStop(1, "rgba(0,0,0,0)");
      c.clearRect(0, 0, s, s); c.fillStyle = g; c.fillRect(0, 0, s, s);
    });
    m.diffuseTexture!.hasAlpha = true;
    m.useAlphaFromDiffuseTexture = true;
    m.disableLighting = true;
    m.alpha = strength;
    m.zOffset = -1;
    const mesh = this.picture(w, d, [x, 0.004, z], "up", m);
    mesh.receiveShadows = false;
  }

  plant(x: number, z: number, height: number): void {
    const green = [this.color("#3f6b45", 0.12), this.color("#5b8a4e", 0.12), this.color("#2f5640", 0.12)];
    this.shade(0.7, 0.7, x, z);
    this.cylinder([0.34, 0.25], 0.34, [x, 0, z], this.color("#d8d2c6", 0.1));
    this.cylinder(0.3, 0.02, [x, 0.325, z], this.color("#3a2b20", 0));
    for (let i = 0; i < 15; i++) {
      const leaf = leafMesh(this.scene, height * (0.5 + random() * 0.45), 0.075 + random() * 0.05, 0.25 + random() * 0.5);
      this.place(leaf, [x, 0.32, z], green[i % 3]!);
      leaf.rotation.y = i * 2.4 + random() * 0.4;
    }
    this.block(x, z, 0.36, 0.36);
  }

  // ------------------------------------------------------------- finishing
  block(x: number, z: number, w: number, d: number): void {
    this.blocks.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }

  node(name: string, x: number, y: number, z: number, rotY = 0): TransformNode {
    const n = new TransformNode(name, this.scene);
    n.parent = this.root;
    n.position = new Vector3(x, y, z);
    n.rotation.y = rotY;
    return n;
  }

  /** Takes everything under `node` out of the merge, because it moves or is used. */
  keep(node: TransformNode): Mesh[] {
    const parts = node.getChildMeshes(false) as Mesh[];
    if (node instanceof Mesh) parts.push(node);
    this.still = this.still.filter((m) => !parts.includes(m));
    return parts;
  }

  /** Merges the still pieces, one mesh per material. Returns the merged meshes. */
  finish(): Mesh[] {
    const groups = new Map<unknown, Mesh[]>();
    for (const m of this.still) groups.set(m.material, [...(groups.get(m.material) ?? []), m]);
    const out: Mesh[] = [];
    for (const [material, meshes] of groups) {
      // Merging works in world space, so the parent is put back afterwards.
      const merged = Mesh.MergeMeshes(meshes, true, true)!;
      merged.material = material as StandardMaterial;
      merged.name = `still:${merged.material.name}`;
      merged.receiveShadows = merged.material.name !== "shade";
      merged.isPickable = false;
      merged.setParent(this.root);
      merged.freezeWorldMatrix();
      out.push(merged);
    }
    this.still = [];
    return out;
  }
}

/** A box whose edges are bevelled and shaded smoothly. The texture is laid out in metres. */
function softBox(scene: Scene, w: number, h: number, d: number, r: number, uv: number): Mesh {
  const half = [w / 2, h / 2, d / 2] as const;
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [-1, 1]) {
      const a = (axis + 1) % 3, b = (axis + 2) % 3;
      const base = positions.length / 3;
      const steps = (n: number) => [-half[n]!, -half[n]! + r, half[n]! - r, half[n]!];
      for (const u of steps(a)) for (const v of steps(b)) {
        const p = [0, 0, 0];
        p[axis] = side * half[axis]!; p[a] = u; p[b] = v;
        const inner = p.map((x, i) => Math.max(-half[i]! + r, Math.min(half[i]! - r, x)));
        const n = p.map((x, i) => x - inner[i]!);
        const length = Math.hypot(...n);
        n.forEach((x, i) => { normals.push(x / length); positions.push(inner[i]! + (x / length) * r); });
        // Up is always up in the picture on the four sides; the top is seen from above.
        const [tu, tv] = axis === 0 ? [p[2]!, p[1]!] : axis === 1 ? [p[0]!, p[2]!] : [p[0]!, p[1]!];
        uvs.push((tu + 50) * uv, (tv + 50) * uv);
      }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const q = base + i * 4 + j;
        const quad = [q, q + 1, q + 5, q, q + 5, q + 4];
        indices.push(...(side > 0 ? quad : quad.reverse()));
      }
    }
  }
  const mesh = new Mesh("box", scene);
  Object.assign(new VertexData(), { positions, normals, uvs, indices }).applyToMesh(mesh);
  return mesh;
}

/** One curved leaf that rises from the pot and bends over. Visible from both sides. */
function leafMesh(scene: Scene, length: number, width: number, bend: number): Mesh {
  const positions: number[] = [], indices: number[] = [], normals: number[] = [], uvs: number[] = [];
  const n = 7;
  for (const side of [1, -1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n, half = width * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06));
      const out = bend * t * t * length, up = length * (t - 0.28 * bend * t * t * t);
      positions.push(-half, up, out, 0, up - half * 0.35, out, half, up, out);
      for (let k = 0; k < 3; k++) { normals.push(0, 0.8 * side, -0.6 * side); uvs.push(0, 0); }
      if (i < n) for (const k of [0, 1]) {
        const q = base + i * 3 + k, quad = [q, q + 1, q + 4, q, q + 4, q + 3];
        indices.push(...(side > 0 ? quad : quad.reverse()));
      }
    }
  }
  const mesh = new Mesh("leaf", scene);
  Object.assign(new VertexData(), { positions, indices, normals, uvs }).applyToMesh(mesh);
  return mesh;
}
