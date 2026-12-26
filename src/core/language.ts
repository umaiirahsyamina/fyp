/**
 * language.ts: English or Bahasa Melayu.
 *
 * The English wording stays where it is (src/data/ and a few words in the code). ms.json holds
 * the Malay for each English sentence. A sentence with no Malay yet is simply shown in English,
 * so new wording never breaks the game. `npm run check:malay` lists what still needs translating.
 */
import malayFile from "../data/ms.json";
import { readStore, writeStore } from "./settings";

export type Language = "en" | "ms";
const KEY = "nexora.language";
const malay = new Map<string, string>(Object.values(malayFile.wording).flatMap((part) => Object.entries(part)));

const isLanguage = (value: unknown): value is Language => value === "en" || value === "ms";
/** ?lang=ms in the address wins, then the last choice on this computer, then English. */
function first(): Language {
  const asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("lang"), kept = readStore<unknown>(KEY, "en");
  return isLanguage(asked) ? asked : isLanguage(kept) ? kept : "en";
}
let current: Language = first();
export const language = (): Language => current;

/** The wording in the chosen language. Badge names keep their English name in the data and the badge rules, and pass through here when shown. */
export const tr = (english: string): string => (current === "ms" ? malay.get(english) ?? english : english);

/** Names that the rules, the icons and the research data use, so they are only translated when shown. */
const isName = (path: string[]): boolean => (path[0] === "scenarios" && path.at(-1) === "badge") || (path[0] === "badges" && path.at(-1) === "name");

const content: { live: unknown; english: unknown }[] = [];
/** Content whose wording follows the language. It is changed in place, so everything that already holds it sees the change. */
export function translated<T>(live: T): T {
  const entry = { live, english: structuredClone(live) };
  content.push(entry);
  copy(entry.live, entry.english, []);
  return live;
}
function copy(live: any, english: any, path: string[]): void {
  if (Array.isArray(live)) live.length = english.length;
  for (const key of Object.keys(english)) {
    const value = english[key], here = [...path, key];
    if (typeof value === "string") live[key] = isName(here) ? value : tr(value);
    else if (value && typeof value === "object") {
      if (typeof live[key] !== "object" || Array.isArray(live[key]) !== Array.isArray(value)) live[key] = Array.isArray(value) ? [] : {};
      copy(live[key], value, here);
    } else live[key] = value;
  }
}

const listeners: (() => void)[] = [];
/** Runs now and again after every change of language, for words that are drawn only once. */
export function onLanguage(run: () => void): void { listeners.push(run); run(); }

export function setLanguage(to: Language): void {
  current = to;
  writeStore(KEY, to);
  for (const c of content) copy(c.live, c.english, []);
  for (const run of listeners) run();
}
