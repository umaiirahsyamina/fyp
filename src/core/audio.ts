/**
 * audio.ts: voices, sound effects and subtitles.
 * All sound goes through one AudioContext, so the pause menu can freeze it.
 * Sounds without a file (success, breach, PA chime, room hum, heartbeat) are made here.
 */
import { voices } from "../data/types";
import { clock } from "./clock";
import { settings } from "./settings";

const FILES = { alarm: "lockdown_alarm", ping: "notification_ping", ring: "phone_ring", door: "keypad_doorbeep" } as const;
export type Sound = keyof typeof FILES;

let context: AudioContext | null = null;
let master: GainNode, voiceGain: GainNode;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const playing = new Set<{ stop: () => void }>();

/** Browsers only allow sound after a click, so this runs on the consent button. */
export function unlockAudio(): void {
  if (context) return;
  try {
    context = new AudioContext();
  } catch {
    return; // no sound on this computer; subtitles still show everything
  }
  master = context.createGain();
  voiceGain = context.createGain();
  voiceGain.connect(master);
  master.connect(context.destination);
  applyVolume();
  for (const id of Object.keys(voices)) void load(`voice/${voices[id]!.file}`);
  for (const file of Object.values(FILES)) void load(`sfx/${file}.mp3`);
  hum();
}
export function applyVolume(): void {
  if (!context) return;
  master.gain.value = settings.master;
  voiceGain.gain.value = settings.voice * 1.3;
}
export function pauseAudio(on: boolean): void {
  if (context) void (on ? context.suspend() : context.resume());
}
function load(path: string): Promise<AudioBuffer | null> {
  let b = buffers.get(path);
  if (!b) {
    b = fetch(`assets/audio/${path}`).then((r) => r.arrayBuffer()).then((data) => context!.decodeAudioData(data)).catch(() => {
      console.warn(`Sound not available: ${path}`);
      return null;
    });
    buffers.set(path, b);
  }
  return b;
}

function start(buffer: AudioBuffer, to: AudioNode, volume = 1, loop = false): () => void {
  const source = context!.createBufferSource(), gain = context!.createGain();
  source.buffer = buffer; source.loop = loop; gain.gain.value = volume;
  source.connect(gain).connect(to);
  source.start();
  const handle = { stop: () => {
    playing.delete(handle);
    gain.gain.setTargetAtTime(0, context!.currentTime, 0.06);
    source.stop(context!.currentTime + 0.4);
  } };
  playing.add(handle);
  source.onended = () => playing.delete(handle);
  return handle.stop;
}

/** Plays an effect; returns a function that stops it. */
export function sound(name: Sound, volume = 0.6, loop = false): () => void {
  let stopped = false, stop: (() => void) | null = null;
  if (context) void load(`sfx/${FILES[name]}.mp3`).then((b) => { if (b && !stopped) stop = start(b, master, volume, loop); });
  return () => { stopped = true; stop?.(); };
}

/** A short tune from plain tones: [frequency, start, length] in Hz and seconds. */
function tones(notes: [number, number, number][], type: OscillatorType, volume: number): void {
  if (!context) return;
  const now = context.currentTime;
  for (const [hz, at, length] of notes) {
    const osc = context.createOscillator(), gain = context.createGain();
    osc.type = type; osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, now + at);
    gain.gain.linearRampToValueAtTime(volume, now + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
    osc.connect(gain).connect(master);
    osc.start(now + at); osc.stop(now + at + length + 0.05);
  }
}
export const chime = (): void => tones([[784, 0, 0.5], [622, 0.28, 0.8]], "sine", 0.16);
export const success = (): void => tones([[523, 0, 0.25], [659, 0.11, 0.25], [784, 0.22, 0.5]], "triangle", 0.16);
export const breachSound = (): void => tones([[196, 0, 0.5], [147, 0.18, 0.8]], "sawtooth", 0.1);
export const click = (): void => tones([[900, 0, 0.05]], "square", 0.03);

/** The quiet noise of an air conditioner. */
function hum(): void {
  const c = context!, buffer = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) data[i] = (last = last * 0.985 + (Math.random() * 2 - 1) * 0.015) * 2.2;
  const source = c.createBufferSource(), gain = c.createGain();
  source.buffer = buffer; source.loop = true; gain.gain.value = 0.12;
  source.connect(gain).connect(master); source.start();
}

// ------------------------------------------------- sounds of the lockdown
/** Two low thumps. */
export const heartbeat = (volume: number): void => { thump(62, 0, volume); thump(48, 0.19, volume * 0.72); };
export const tick = (volume: number): void => tones([[2100, 0, 0.035]], "square", volume * 0.5);
/** A heavy door somewhere else in the building. */
export function doorBang(): void { thump(70, 0, 0.5); noise(0.28, 260, 0.35, 0); thump(52, 0.09, 0.25); }
export function knock(): void { for (const at of [0, 0.2, 0.42]) { thump(150, at, 0.28); noise(0.05, 900, 0.12, at); } }
/** The security radio, with nobody on it. */
export function staticNoise(): void { noise(0.4, 2400, 0.05, 0); noise(0.18, 1800, 0.06, 0.55); }

function thump(hz: number, at: number, volume: number): void {
  if (!context) return;
  const from = context.currentTime + at, osc = context.createOscillator(), gain = context.createGain();
  osc.frequency.setValueAtTime(hz * 1.7, from);
  osc.frequency.exponentialRampToValueAtTime(hz, from + 0.06);
  gain.gain.setValueAtTime(0.0001, from);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), from + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, from + 0.2);
  osc.connect(gain).connect(master);
  osc.start(from); osc.stop(from + 0.25);
}
let hiss: AudioBuffer | null = null;
function noise(length: number, hz: number, volume: number, at: number): void {
  if (!context) return;
  if (!hiss) {
    hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const from = context.currentTime + at, source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  source.buffer = hiss; filter.type = "bandpass"; filter.frequency.value = hz; filter.Q.value = 0.8;
  gain.gain.setValueAtTime(volume, from);
  gain.gain.exponentialRampToValueAtTime(0.0001, from + length);
  source.connect(filter).connect(gain).connect(master);
  source.start(from); source.stop(from + length);
}
let low: GainNode | null = null;
/** A deep note that never quite settles: two tones slightly out of tune. */
export function drone(volume: number): void {
  if (!context) return;
  if (!low) {
    if (volume === 0) return;
    low = context.createGain(); low.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 210;
    for (const hz of [55, 55.7, 82.1]) { const osc = context.createOscillator(); osc.type = "sawtooth"; osc.frequency.value = hz; osc.connect(filter); osc.start(); }
    filter.connect(low).connect(master);
  }
  low.gain.setTargetAtTime(volume, context.currentTime, 0.4);
}

export function stopSounds(): void {
  for (const p of [...playing]) p.stop();
  showSubtitle(null);
}

// ------------------------------------------------------------------ subtitles
let subtitleBox: HTMLElement;
export function setSubtitleBox(box: HTMLElement): void { subtitleBox = box; }

/** Splits a long line at sentence ends into cards of at most about 84 letters. */
export function cards(line: string): string[] {
  const parts = line.match(/[^.!?…]+[.!?…]+["']?\s*|[^.!?…]+$/g) ?? [line];
  const out: string[] = [];
  for (const part of parts) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length + part.length <= 84) out[out.length - 1] = last + part;
    else out.push(part);
  }
  return out.map((c) => c.trim());
}
function showSubtitle(card: { speaker: string; text: string } | null): void {
  subtitleBox.hidden = !card || !settings.subtitles;
  subtitleBox.replaceChildren();
  if (!card) return;
  const name = document.createElement("b");
  name.textContent = card.speaker;
  subtitleBox.append(name, card.text);
  subtitleBox.dataset.size = settings.subtitleSize;
}
/** Counts the lines, so that a line that was talked over does not clear the newer subtitle. */
let current = 0;
export const speaking = (): boolean => !subtitleBox.hidden;
async function subtitle(speaker: string, line: string, ms: number): Promise<void> {
  const mine = ++current;
  const list = cards(line), letters = list.reduce((n, c) => n + c.length, 0);
  try {
    for (const c of list) {
      if (mine === current) showSubtitle({ speaker, text: c });
      await clock.wait(Math.max(1200, (ms * c.length) / letters));
    }
  } finally {
    if (mine === current) showSubtitle(null);
  }
}

/** Told about every line as it starts, so the speaker can act it out. */
let onLine: (id: string) => void = () => {};
export function setLineListener(listener: (id: string) => void): void { onLine = listener; }

/** Plays a recorded line with its subtitle and waits until it has been said. */
export async function say(id: string): Promise<void> {
  const line = voices[id]!;
  hush();
  const buffer = context ? await load(`voice/${line.file}`) : null;
  const stop = buffer ? start(buffer, voiceGain) : () => {};
  onLine(id);
  const ms = buffer ? buffer.duration * 1000 : Math.max(2000, line.subtitle.length * 62);
  try {
    await subtitle(line.speaker, line.subtitle, ms);
  } finally {
    stop();
  }
}
/** Stops an announcement when a person starts to speak. */
let hush: () => void = () => {};
/** A loudspeaker or radio message: a chime, then the recording that has the same words. */
export async function announce(speaker: string, line: string): Promise<void> {
  chime();
  await clock.wait(500);
  const id = Object.keys(voices).find((k) => voices[k]!.speaker === speaker && voices[k]!.subtitle === line);
  const buffer = id && context ? await load(`voice/${voices[id]!.file}`) : null;
  hush();
  const stop = buffer ? start(buffer, voiceGain) : () => {};
  hush = stop;
  try {
    await subtitle(speaker, line, buffer ? buffer.duration * 1000 : Math.max(2600, line.length * 58));
  } finally { stop(); }
}
