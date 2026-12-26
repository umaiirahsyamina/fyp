/** main.ts: starts the game, reads the keyboard and mouse, and runs the screens in order. */
import "./styles/main.css";
import { startReplay, startSession, track } from "./core/analytics";
import { setLineListener, setSubtitleBox, unlockAudio } from "./core/audio";
import { Interrupt, clock } from "./core/clock";
import { language, onLanguage, tr } from "./core/language";
import { settings } from "./core/settings";
import { fill, text } from "./data/types";
import { Game, Run } from "./game";
import { $, h } from "./ui/dom";
import { hud } from "./ui/hud";
import { clearOverlays, overlayOpen } from "./ui/overlay";
import { openPause, resume, toggleProgress } from "./ui/pause";
import { isTouch, touchControls, useTouchWords } from "./ui/touch";
import { consent, dayBreak, ending, feedback, message, quiz, thanks, title, type Scores } from "./ui/screens";
import { results } from "./ui/results";
import { playCue } from "./world/cues";
import { World } from "./world/world";

const params = new URLSearchParams(location.search);
const debug = params.get("debug") === "1";
/** Bytes of the models, for an honest progress bar (hosts often leave the total out). */
const MODEL_BYTES = 6_214_000;

/** A small seated tour of the office behind the title and quiz screens. */
function backdrop(world: World): void {
  world.goTo("office"); world.setAlarm(false); world.mode = "still";
  world.stand(1.0, -3.35, -1.15, 1.25, 2.2, 1.7);
}

async function boot(): Promise<void> {
  if (isTouch) onLanguage(useTouchWords);
  onLanguage(() => { document.documentElement.lang = language(); $("view").setAttribute("aria-label", tr("The office in 3D")); });
  $("loading").firstChild!.textContent = text.loading.title;
  const canvas = $<HTMLCanvasElement>("view");
  let world: World;
  try { world = new World(canvas); } catch (error) {
    console.error(error);
    $("loading").remove(); message(text.webglError.title, text.webglError.body); return;
  }
  const loaded = new Map<string, number>(), bar = $("loading-bar");
  await world.load((file, bytes) => {
    loaded.set(file, bytes);
    const sum = [...loaded.values()].reduce((a, b) => a + b, 0);
    bar.style.width = `${Math.min(100, (sum / MODEL_BYTES) * 100)}%`;
  });
  $("loading").remove();
  setSubtitleBox($("subtitles"));
  setLineListener((id) => playCue(world, id));
  hud.build();
  world.sensitivity = settings.sensitivity;
  const game = new Game(world);
  clock.speed = debug ? Number(params.get("speed") ?? 1) : 1;
  if (debug) {
    Object.assign(window, { nexora: { game, world, clock } });
    const fps = h("output.fps"); document.body.append(fps);
    setInterval(() => { const p = world.camera.position; fps.textContent = `${Math.round(world.fps)} fps · x ${p.x.toFixed(2)} z ${p.z.toFixed(2)}`; }, 500);
  }
  controls(world, game, canvas);
  world.start((ms) => { clock.tick(ms); game.tick(ms * clock.speed); });
  await flow(world, game);
}

// ------------------------------------------------------------- the whole game
async function flow(world: World, game: Game): Promise<void> {
  const scores: Scores = { pre: null, post: null };
  let from = debug ? params.get("start") : null;
  backdrop(world);
  if (from) { startSession("Debug"); unlockAudio(); }
  else {
    const name = await consent();
    if (name === null) { message(text.consent.declinedTitle, text.consent.declinedBody); return; }
    unlockAudio();
    startSession(name);
    track("language_set", { language: language() });
    await title();
    scores.pre = await quiz("A");
  }
  for (let round = 0; ; round++) {
    let complete = true;
    game.run = new Run();
    try {
      await playthrough(game, from);
      await ending(game.run, round > 0);
    } catch (error) {
      if (!(error instanceof Interrupt && error.kind === "quit")) throw error;
      game.quit();
      complete = false;
    }
    from = null;
    backdrop(world);
    if (round === 0 && complete) { scores.post = await quiz("B"); await feedback(); await results(game.run, scores); }
    await thanks(game.run, scores, round === 0 && complete, params.get("researcher") === "1");
    startReplay(round + 1);
  }
}

/** Debug links can start later: ?debug=1&start=tutorial, a scenario id, exit1, day2, exit2 or ending. */
async function playthrough(game: Game, from: string | null): Promise<void> {
  const dayTwo = ["day2", "smishing", "vishing", "shoulderSurfing", "exit2"].includes(from ?? "");
  if (from === "ending") {
    for (const n of [1, 2]) game.run.days.push({ day: n, ending: "clean", reason: null, timeLeft: 400, timeUsed: 200, xp: 300, breaches: 0, breached: [] });
  } else {
    if (!dayTwo) {
      if (!from) await game.intro();
      if (!from || from === "tutorial") await game.tutorial();
      if (from && from !== "tutorial") { game.world.goTo("office"); game.world.setAlarm(true); game.world.stand(0, -1.6, -1.6, 1.0, 0.8); game.world.mode = "walk"; }
      const day = await game.playDay(1, from === "exit1" ? "exit" : from ?? undefined);
      backdrop(game.world);
      await dayBreak(day);
    } else game.run.days.push({ day: 1, ending: "clean", reason: null, timeLeft: 400, timeUsed: 200, xp: 0, breaches: 0, breached: [] });
    await game.dayTwoOpening();
    await game.playDay(2, from === "exit2" ? "exit" : from ?? undefined);
  }
  game.finish();
  backdrop(game.world);
}

// -------------------------------------------------------- keyboard and mouse
function controls(world: World, game: Game, canvas: HTMLCanvasElement): void {
  let refused = 0, everLocked = false, free = false, releasedByGame = false, dragging = 0;
  const locked = () => document.pointerLockElement === canvas;
  /** True when the player should be looking round the room. */
  const roaming = () => game.playing && world.mode !== "still" && !overlayOpen() && !clock.paused;
  const lock = async () => {
    if (locked() || free) return;
    try { await canvas.requestPointerLock(); } catch {
      // Some embedded pages refuse to lock the mouse: then drag to look instead.
      if (!everLocked && ++refused >= 2) { free = true; hud.clickToLook(false); }
    }
  };
  const pause = () => { if (game.playing) openPause(game, () => clock.cancel(new Interrupt("quit")), () => { world.sensitivity = settings.sensitivity; }); };

  if (isTouch) {
    free = true;
    touchControls(world, game, canvas, { roam: roaming, pause, progress: () => { if (!overlayOpen() && !clock.paused) toggleProgress(game); } });
    hud.onUse = () => { if (roaming()) game.interact(); };
  }
  document.addEventListener("pointerlockchange", () => {
    if (locked()) { everLocked = true; return; }
    if (!releasedByGame && roaming()) pause(); // the browser took Esc for itself
    releasedByGame = false;
    world.keys.clear();
  });
  canvas.addEventListener("click", () => {
    if (isTouch || !roaming()) return;
    if (locked() || (free && dragging < 6)) game.interact(); else void lock();
  });
  canvas.addEventListener("pointerdown", () => { dragging = 0; });
  document.addEventListener("mousemove", (e) => {
    if (isTouch || !roaming()) return;
    if (locked()) world.look(e.movementX, e.movementY);
    else if (free) {
      world.aimAt([e.clientX, e.clientY]);
      if (e.buttons & 1) { dragging += Math.abs(e.movementX) + Math.abs(e.movementY); world.look(-e.movementX * 1.6, -e.movementY * 1.6); }
    }
  });
  addEventListener("keydown", (e) => {
    const typing = e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && !["radio", "checkbox", "range"].includes(e.target.type));
    if (typing) return;
    if (e.code === "Tab" && game.playing && !overlayOpen() && !clock.paused) { e.preventDefault(); toggleProgress(game); return; }
    if (e.code === "Escape") { if (clock.paused) resume(); else pause(); return; }
    if (e.code === "KeyH" && !e.repeat) game.hint();
    if (e.code === "KeyE" && !e.repeat && roaming()) game.interact();
    if (roaming()) { world.keys.add(e.code); if (/Arrow|Space/.test(e.code)) e.preventDefault(); }
  });
  addEventListener("keyup", (e) => world.keys.delete(e.code));
  addEventListener("blur", () => world.keys.clear());

  let wasRoaming = false;
  world.scene.onBeforeRenderObservable.add(() => {
    const now = roaming();
    if (now && !isTouch && !wasRoaming && navigator.userActivation?.isActive) void lock();
    if (!now && wasRoaming) { world.keys.clear(); if (locked()) { releasedByGame = true; document.exitPointerLock(); } }
    wasRoaming = now;
    hud.clickToLook(now && !locked() && !free);
    hud.crosshair(now && (!free || isTouch));
    canvas.style.cursor = now && free ? (world.aimed ? "pointer" : "grab") : "";
    const aimed = now ? world.aimed : null;
    hud.prompt(aimed ? tr(aimed.prompt) : null, aimed ? world.project(aimed) : undefined);
    if (!game.playing && $("progress").childElementCount) $("progress").replaceChildren();
  });
}

boot().catch((error) => {
  console.error(error);
  clearOverlays();
  $("loading")?.remove();
  message(fill("{title}", { title: text.webglError.title }), text.webglError.body);
});
