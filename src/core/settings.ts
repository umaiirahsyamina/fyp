/** settings.ts: the player's settings, remembered on this computer. */
const KEY = "nexora.settings";
export const settings = { master: 0.8, voice: 1, sensitivity: 1, subtitles: true, tension: "full" as "full" | "low", subtitleSize: "medium" as "small" | "medium" | "large" };

/** Browser storage can be switched off or full, so every use goes through these two. What it refuses is kept until the page closes. */
const memory = new Map<string, unknown>();
export function readStore<T>(key: string, fallback: T): T {
  if (memory.has(key)) return memory.get(key) as T;
  try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback; } catch { return fallback; }
}
export function writeStore(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); memory.delete(key); } catch { memory.set(key, value); }
}
Object.assign(settings, readStore(KEY, {}));
export const saveSettings = (): void => writeStore(KEY, settings);
export const reducedMotion = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
