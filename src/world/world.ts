/**
 * world.ts: the 3D side of the game: the engine, the two rooms, the player's eyes
 * and body, the light, and the objects that react to E. It knows no game rules.
 */
import "@babylonjs/core/Culling/ray";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import "@babylonjs/core/Materials/Textures/Loaders/envTextureLoader";
import "@babylonjs/core/Rendering/outlineRenderer";
import "@babylonjs/loaders/glTF/2.0";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { background, clock, ease } from "../core/clock";
import { tension } from "../core/tension";
import type { Block } from "./kit";
import { buildOffice } from "./office";
import { buildPantry } from "./pantry";
import type { Door, Room } from "./parts";
import { dressPeople } from "./props";
import { Person, walkOnTheSpot, type Move } from "./people";

export const PANTRY_X = 20;
const EYE = 1.62, REACH = 2.3, BODY = 0.24, SPEED = 2.5;
const AMBER = Color3.FromHexString("#F2A93B");

export interface Usable { id: string; prompt: string; area: "office" | "pantry"; node: TransformNode; hit: Mesh; parts: AbstractMesh[] }
type Area = "office" | "pantry";
/** walk = free; seat = can only look round; still = the game moves the camera. */
export type Mode = "walk" | "seat" | "still";

export class World {
  readonly scene: Scene;
  readonly camera: FreeCamera;
  readonly things = new Map<string, Usable>();
  readonly people = {} as Record<"aina" | "daniel" | "courier", Person>;
  rooms!: Record<Area, Room>;
  mode: Mode = "still";
  area: Area = "office";
  yaw = 0;
  pitch = 0;
  sensitivity = 1;
  readonly keys = new Set<string>();
  /** The touch walking stick: [right, forward], each -1 to 1. */
  stick: [number, number] = [0, 0];
  /** 1 is normal; lower while the lights flicker. */
  private dip = 1;
  /** The object under the crosshair. */
  aimed: Usable | null = null;
  /** Objects that glow to show where to go. */
  readonly glowing = new Set<string>();

  private engine: Engine;
  private roots!: Record<Area, TransformNode>;
  private sky: HemisphericLight;
  private sun: DirectionalLight;
  private spin: SpotLight;
  private shadows: ShadowGenerator;
  private red = 0;
  private bob = 0;
  private hidden = new Set<string>();
  private slowFor = 0;
  private aimPoint: [number, number] | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true, { stencil: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
    this.engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 1.25 : 1.5));
    const scene = (this.scene = new Scene(this.engine));
    scene.clearColor = Color4.FromHexString("#0F1419FF");
    scene.skipPointerMovePicking = true;
    scene.imageProcessingConfiguration.toneMappingEnabled = true;
    scene.imageProcessingConfiguration.toneMappingType = 2; // neutral: keeps colours true, softens highlights
    scene.imageProcessingConfiguration.exposure = 1.0;
    scene.imageProcessingConfiguration.contrast = 1.06;
    this.camera = new FreeCamera("eyes", new Vector3(0, EYE, 0), scene);
    this.camera.minZ = 0.04;
    this.camera.maxZ = 40;
    this.camera.fov = 1.05;
    this.camera.inputs.clear();
    this.sky = new HemisphericLight("sky", new Vector3(0.15, 1, -0.2), scene);
    this.sun = new DirectionalLight("sun", new Vector3(-0.35, -1, 0.28), scene);
    this.sun.position = new Vector3(2, 6, -2);
    this.shadows = new ShadowGenerator(1536, this.sun);
    this.shadows.usePercentageCloserFiltering = true;
    this.shadows.bias = 0.004;
    this.shadows.normalBias = 0.012;
    this.shadows.setDarkness(0.35);
    this.spin = new SpotLight("alarm", new Vector3(0, 2.8, -3.3), new Vector3(0, -0.25, 1), 2.4, 6, scene);
    this.spin.diffuse = new Color3(1, 0.12, 0.08);
    this.spin.intensity = 0;
    const fit = () => {
      this.engine.resize();
      // On an upright phone the picture is narrow, so the view opens up a little.
      this.camera.fov = innerWidth < innerHeight ? 1.3 : 1.05;
    };
    fit();
    window.addEventListener("resize", fit);
  }

  // --------------------------------------------------------------- loading
  /** Builds both rooms and loads the people. onProgress gets bytes received. */
  async load(onProgress: (file: string, loaded: number) => void): Promise<void> {
    this.roots = { office: new TransformNode("office", this.scene), pantry: new TransformNode("pantry", this.scene) };
    this.roots.pantry.position.x = PANTRY_X;
    this.rooms = { office: buildOffice(this.scene, this.roots.office), pantry: buildPantry(this.scene, this.roots.pantry) };
    for (const area of ["office", "pantry"] as const) this.finishRoom(area);

    // scripts/pack.mjs can put all the characters in one JSON file, for hosts that refuse .glb.
    const packed = document.documentElement.dataset.models === "packed"
      ? (await (await fetch("assets/models/packed.json")).json()) as Record<string, string> : null;
    const get = (file: string) => LoadAssetContainerAsync(
      packed ? Uint8Array.from(atob(packed[file]!), (c) => c.charCodeAt(0)) : `assets/models/${file}`,
      this.scene, { pluginExtension: ".glb", onProgress: (e) => onProgress(file, e.loaded) });
    const files = ["aina_manager.glb", "daniel_employee.glb", ...["idle_f", "walk_f", "talk_f", "idle_m", "walk_m", "talk_m"].map((n) => `animations/${n}.glb`)];
    const [aina, daniel, idleF, walkF, talkF, idleM, walkM, talkM] = await Promise.all(files.map(get));
    walkOnTheSpot(walkF!); walkOnTheSpot(walkM!);
    const f = { idle: idleF, walk: walkF, talk: talkF } as Record<Move, NonNullable<typeof idleF>>;
    const m = { idle: idleM, walk: walkM, talk: talkM } as typeof f;
    this.people.aina = new Person(this.scene, "aina", aina!, f, "manager");
    this.people.daniel = new Person(this.scene, "daniel", daniel!, m, "finance");
    this.people.courier = new Person(this.scene, "courier", daniel!, m, "courier");
    this.people.courier.dress({ Outfit_Top: "#d5742a", Outfit_Bottom: "#4a3b2e", Hair: "#2b2320" }, ["Glasses"]);
    dressPeople(this.scene, this.people);
    for (const person of Object.values(this.people)) for (const mesh of person.meshes) { this.shadows.addShadowCaster(mesh); mesh.receiveShadows = false; }

    this.scene.onAfterAnimationsObservable.add(() => { for (const p of Object.values(this.people)) p.lateUpdate(this.engine.getDeltaTime()); });
    this.goTo("office");
    await this.scene.whenReadyAsync();
  }

  private finishRoom(area: Area): void {
    const room = this.rooms[area];
    for (const t of room.things) {
      const parts = room.kit.keep(t.node);
      const hit = CreateSphere(`hit:${t.id}`, { diameter: t.reach * 2, segments: 6 }, this.scene);
      const box = t.node.getHierarchyBoundingVectors(true);
      hit.position = box.min.add(box.max).scale(0.5);
      hit.visibility = 0;
      hit.setParent(t.node);
      this.things.set(t.id, { id: t.id, prompt: t.prompt, area, node: t.node, hit, parts });
      for (const p of parts) if (t.reach > 0.3 && !/Door/.test(t.id)) this.shadows.addShadowCaster(p);
    }
    for (const mesh of room.kit.finish()) {
      // Ceilings and walls would put the whole room in shadow, so only furniture casts.
      if (!/ceiling|wall|plaster|floor|lamp|shade|c9cccb/.test(mesh.name)) this.shadows.addShadowCaster(mesh);
    }
    for (const id of ["usbDrive", "usbSpot"]) if (this.things.has(id)) this.setVisible(id, false);
  }

  /** Starts drawing. `onFrame` runs the game's clock with the time since the last frame. */
  start(onFrame: (ms: number) => void): void {
    this.engine.runRenderLoop(() => {
      const ms = Math.min(100, this.engine.getDeltaTime());
      onFrame(ms);
      this.frame(ms);
      this.scene.render();
      this.watchSpeed(ms);
    });
  }
  /** On a slow computer the 3D picture gets a little less sharp; text stays sharp. */
  private watchSpeed(ms: number): void {
    this.slowFor = this.engine.getFps() < 30 && document.hasFocus() ? this.slowFor + ms : 0;
    const level = this.engine.getHardwareScalingLevel();
    if (this.slowFor > 3000 && level < 2) { this.engine.setHardwareScalingLevel(level * 1.25); this.slowFor = 0; }
  }
  get fps(): number { return this.engine.getFps(); }
  get drawCalls(): number { return this.scene.getActiveMeshes().length; }

  // ----------------------------------------------------------------- places
  goTo(area: Area): void {
    this.dip = 1;
    this.area = area;
    this.roots.office.setEnabled(area === "office");
    this.roots.pantry.setEnabled(area === "pantry");
    for (const p of Object.values(this.people)) p.show(false);
    this.setLight();
  }
  stand(x: number, z: number, lookX: number, lookY: number, lookZ: number, height = EYE): void {
    this.camera.position.set(x, height, z);
    this.lookAt(lookX, lookY, lookZ);
  }
  lookAt(x: number, y: number, z: number): void {
    [this.yaw, this.pitch] = this.angles(this.camera.position, new Vector3(x, y, z));
  }
  private angles(from: Vector3, to: Vector3): [number, number] {
    const d = to.subtract(from);
    return [Math.atan2(d.x, d.z), -Math.atan2(d.y, Math.hypot(d.x, d.z))];
  }
  /** Moves the view smoothly. Leave `to` out to only turn the head. */
  async glide(ms: number, look: [number, number, number], to?: [number, number, number]): Promise<void> {
    const from = this.camera.position.clone(), end = to ? new Vector3(...to) : from;
    const [yaw, pitch] = this.angles(end, new Vector3(...look));
    const y0 = this.yaw, p0 = this.pitch;
    let turn = yaw - y0; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    await clock.animate(ms, (t) => {
      const e = ease(t);
      Vector3.LerpToRef(from, end, e, this.camera.position);
      this.yaw = y0 + turn * e; this.pitch = p0 + (pitch - p0) * e;
    });
  }
  /** Keeps the view on a person until the returned function is called. */
  follow(person: Person, height = 1.5): () => void {
    const observer = this.scene.onBeforeRenderObservable.add(() => {
      const [yaw, pitch] = this.angles(this.camera.position, person.root.position.add(new Vector3(0, height, 0)));
      let turn = yaw - this.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const k = 1 - Math.exp(-this.engine.getDeltaTime() / 140);
      this.yaw += turn * k; this.pitch += (pitch - this.pitch) * k;
    });
    return () => void this.scene.onBeforeRenderObservable.remove(observer);
  }

  // ----------------------------------------------------------------- lights
  /** 0 = normal office light, 1 = red emergency light. */
  async alarm(to: 0 | 1, ms = 1500): Promise<void> {
    const from = this.red;
    await clock.animate(ms, (t) => { this.red = from + (to - from) * t; this.setLight(); });
  }
  /** The lights fail for a moment, twice. */
  flicker(): void {
    background(clock.animate(620, (t) => {
      this.dip = t >= 1 ? 1 : t < 0.18 || (t > 0.62 && t < 0.78) ? 0.45 : 1;
      this.setLight();
    }));
  }
  setAlarm(on: boolean): void { this.red = on ? 1 : 0; this.setLight(); }
  private setLight(): void {
    const r = this.red, mix = (a: number[], b: number[]) => new Color3(...a.map((v, i) => v + (b[i]! - v) * r) as [number, number, number]);
    const pantry = this.area === "pantry";
    this.sky.diffuse = mix(pantry ? [1, 0.94, 0.86] : [1, 0.98, 0.95], [0.92, 0.66, 0.64]);
    this.sky.groundColor = mix([0.66, 0.63, 0.6], [0.46, 0.26, 0.27]);
    this.sky.intensity = (0.86 - 0.1 * r) * this.dip;
    this.sun.diffuse = mix([1, 0.95, 0.86], [1, 0.5, 0.42]);
    this.sun.intensity = (0.55 - 0.2 * r) * this.dip;
    this.spin.intensity = pantry ? 0 : 2.2 * r;
    for (const room of Object.values(this.rooms)) for (const lamp of room.glow) lamp.emissiveColor = mix([1, 0.97, 0.9], [0.62, 0.13, 0.1]);
    if (this.rooms.office.readerLight) this.lampOf(this.rooms.office.readerLight).emissiveColor = Color3.FromHexString("#f0645a");
  }
  private lampOf(mesh: Mesh): StandardMaterial { return mesh.material as StandardMaterial; }
  badgeLight(hex: string): void {
    this.lampOf(this.rooms.office.readerLight!).emissiveColor = Color3.FromHexString(hex);
  }
  /** Turns an office monitor red: one of the others by number, or the player's own. */
  infect(which: number | "mine"): void {
    const screen = which === "mine" ? this.rooms.office.myScreen : this.rooms.office.screens[which];
    if (!screen?.material || screen.metadata?.clean) return;
    screen.metadata = { clean: screen.material };
    screen.material = this.rooms.office.kit.painted("ransom screen", [520, 300], (c) => {
      c.fillStyle = "#c3231c"; c.fillRect(0, 0, 520, 300); c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "700 56px sans-serif"; c.fillText("LOCKED", 260, 215);
      c.lineWidth = 14; c.strokeStyle = "#fff"; c.strokeRect(222, 88, 76, 62); c.beginPath(); c.arc(260, 88, 27, Math.PI, 0); c.stroke();
    }, { glow: 1 });
  }
  cleanScreens(): void {
    for (const s of [...this.rooms.office.screens, this.rooms.office.myScreen!]) if (s.metadata?.clean) { s.material = s.metadata.clean; s.metadata = null; }
  }

  // ---------------------------------------------------------------- objects
  setVisible(id: string, on: boolean): void {
    this.things.get(id)!.node.setEnabled(on);
    if (on) this.hidden.delete(id); else this.hidden.add(id);
  }
  isVisible(id: string): boolean { return !this.hidden.has(id); }
  async door(which: "exit" | "server" | "pantry", open: boolean, ms = 800): Promise<void> {
    const room = which === "pantry" ? this.rooms.pantry : this.rooms.office;
    const door: Door = room.doors[which]!;
    const from = door.leaves.map((l) => l.hinge.rotation.y);
    await clock.animate(ms, (t) => door.leaves.forEach((l, i) => {
      l.hinge.rotation.y = from[i]! + ((open ? -l.sign * 1.45 : 0) - from[i]!) * ease(t);
    }));
  }
  closeDoors(): void {
    for (const room of Object.values(this.rooms)) for (const d of Object.values(room.doors)) for (const l of d.leaves) l.hinge.rotation.y = 0;
  }
  /** Uses the mouse position instead of the crosshair (when the browser refuses to lock the mouse). */
  aimAt(point: [number, number] | null): void { this.aimPoint = point; }

  // ------------------------------------------------------------ every frame
  private frame(ms: number): void {
    if (!clock.paused) {
      if (this.mode === "walk") this.step(ms / 1000);
      const now = performance.now();
      for (const p of Object.values(this.people)) {
        p.update(ms);
        // People look at you when you are near, unless something else has their attention.
        const near = Vector3.Distance(p.root.position, this.camera.position) < 4.2;
        p.actor.gaze = p.stare ?? (near && !p.walking ? this.camera.position : null);
      }
      const glow = 0.28 + 0.24 * Math.sin(now / 260);
      for (const [id, t] of this.things) {
        const on = this.glowing.has(id) || this.aimed === t;
        for (const p of t.parts) {
          p.renderOverlay = on;
          if (on) { p.overlayColor = AMBER; p.overlayAlpha = this.glowing.has(id) ? Math.max(0.06, glow) : 0.16; }
        }
      }
      if (this.red > 0 && this.area === "office") {
        const a = now / 700;
        this.spin.direction.set(Math.sin(a), -0.3, Math.cos(a));
        this.rooms.office.beacon!.bulb.renderOverlay = true;
        this.rooms.office.beacon!.bulb.overlayColor = Color3.Red();
        this.rooms.office.beacon!.bulb.overlayAlpha = this.red * (0.4 + 0.4 * Math.sin(now / 220));
      } else if (this.rooms) this.rooms.office.beacon!.bulb.renderOverlay = false;
    }
    this.camera.rotation.set(this.pitch + (this.mode === "still" ? 0 : tension.sway[1]), this.yaw + (this.mode === "still" ? 0 : tension.sway[0]), 0);
    this.aimed = this.mode === "still" ? null : this.findAimed();
  }

  look(dx: number, dy: number): void {
    if (this.mode === "still") return;
    const k = 0.0021 * this.sensitivity;
    this.yaw += dx * k;
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch + dy * k));
  }

  /** Walking with W A S D. The body is a circle that slides along furniture. */
  private step(s: number): void {
    let f = Number(this.keys.has("KeyW") || this.keys.has("ArrowUp")) - Number(this.keys.has("KeyS") || this.keys.has("ArrowDown"));
    let r = Number(this.keys.has("KeyD") || this.keys.has("ArrowRight")) - Number(this.keys.has("KeyA") || this.keys.has("ArrowLeft"));
    const eye = this.camera.position;
    [f, r] = [f + this.stick[1], r + this.stick[0]];
    if (!f && !r) { eye.y += (EYE - eye.y) * Math.min(1, s * 8); return; }
    const length = Math.max(1, Math.hypot(f, r)), sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const dx = ((f * sin + r * cos) / length) * SPEED * s, dz = ((f * cos - r * sin) / length) * SPEED * s;
    const inside = this.blocked(eye.x, eye.z);
    if (inside || !this.blocked(eye.x + dx, eye.z)) eye.x += dx;
    if (inside || !this.blocked(eye.x, eye.z + dz)) eye.z += dz;
    this.bob += s * 9;
    eye.y += (EYE + Math.sin(this.bob) * 0.018 - eye.y) * Math.min(1, s * 12);
  }
  blocked(x: number, z: number): boolean {
    const shift = this.area === "pantry" ? PANTRY_X : 0;
    const hit = (b: Block) => {
      const nx = Math.max(b.minX, Math.min(x - shift, b.maxX)), nz = Math.max(b.minZ, Math.min(z, b.maxZ));
      return (x - shift - nx) ** 2 + (z - nz) ** 2 < BODY * BODY;
    };
    if (this.rooms[this.area].kit.blocks.some(hit)) return true;
    return Object.values(this.people).some((p) => p.root.isEnabled() && Vector3.Distance(p.root.position, new Vector3(x, 0, z)) < 0.5);
  }

  /** The nearest usable object under the crosshair, within reach. */
  private findAimed(): Usable | null { return this.thingAt(...(this.aimPoint ?? [this.canvas.clientWidth / 2, this.canvas.clientHeight / 2])); }
  thingAt(px: number, py: number): Usable | null {
    const ray = this.scene.createPickingRay(px, py, Matrix.Identity(), this.camera);
    let best: Usable | null = null, bestDistance = REACH;
    for (const t of this.things.values()) {
      if (t.area !== this.area || this.hidden.has(t.id)) continue;
      const hit = ray.intersectsMesh(t.hit);
      const centre = t.hit.getAbsolutePosition();
      const distance = Vector3.Distance(centre, this.camera.position);
      const inReach = hit.hit && distance - (t.hit.getBoundingInfo().boundingSphere.radiusWorld ?? 0) < REACH;
      if (inReach && hit.distance < bestDistance) { best = t; bestDistance = hit.distance; }
    }
    return best;
  }
  /** Where an object is on the screen, for the "E" prompt. */
  project(thing: Usable): [number, number] {
    const p = Vector3.Project(thing.hit.getAbsolutePosition(), Matrix.Identity(), this.scene.getTransformMatrix(), this.camera.viewport.toGlobal(this.canvas.clientWidth, this.canvas.clientHeight));
    return [p.x, p.y];
  }
}
