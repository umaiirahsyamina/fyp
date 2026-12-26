/**
 * check-malay.mjs: compares the English wording with src/data/ms.json. It lists sentences that
 * have no Malay yet, and Malay lines that are no longer used because the English changed.
 */
import { readdirSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const ms = JSON.parse(read("src/data/ms.json"));
const known = new Set([...ms.same, ...Object.values(ms.wording).flatMap(Object.keys)]);

/** Ids, addresses, file names and notes to the researcher are not wording. */
const isWording = (s) => /[A-Za-z]{2}/.test(s) && !/^[a-z@][\w@.-]*$/.test(s) && !/^[A-Z]{2,3}_\w+(\.mp3)?$/.test(s)
  && !/^https?:/.test(s) && !/^(DRAFT|PLACEHOLDER)/.test(s) && !/^[A-Z]+\d+$/.test(s);
const english = new Set();
function collect(value) {
  if (typeof value === "string") { if (isWording(value)) english.add(value); }
  else if (value && typeof value === "object") for (const [key, inner] of Object.entries(value)) if (key !== "_readme") collect(inner);
}
for (const file of readdirSync(new URL("../src/data/", import.meta.url))) if (file.endsWith(".json") && file !== "ms.json") collect(JSON.parse(read(`src/data/${file}`)));
// The few words that are in the code: tr("...") and the prompts of the objects in the rooms.
for (const file of readdirSync(new URL("../src/", import.meta.url), { recursive: true }).map(String).filter((f) => f.endsWith(".ts")))
  for (const [, a, b, c] of read(`src/${file}`).matchAll(/\btr\("([^"]+)"\)|\bthing\("\w+", "([^"]+)"|\bprompt: "([^"]+)"/g)) english.add(a ?? b ?? c);

const show = (title, list) => { if (list.length) console.log(`\n${title} (${list.length}):\n${list.map((s) => `  ${JSON.stringify(s)}`).join("\n")}`); };
const missing = [...english].filter((s) => !known.has(s)), unused = [...known].filter((s) => !english.has(s));
show("No Malay yet, shown in English", missing);
show("In ms.json but not in the game any more", unused);
if (!missing.length) console.log("All wording has a Malay version.");
process.exitCode = missing.length ? 1 : 0;
