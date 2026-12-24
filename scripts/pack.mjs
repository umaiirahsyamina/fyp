/**
 * pack.mjs: turns dist/ into dist-share/, for hosts that will not serve .glb files.
 * The characters become one JSON file of base64 text, and index.html says so.
 */
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const out = "dist-share", folder = `${out}/assets/models`;
rmSync(out, { recursive: true, force: true });
cpSync("dist", out, { recursive: true });

const packed = {};
for (const file of readdirSync(folder, { recursive: true }).map(String).filter((f) => f.endsWith(".glb"))) {
  packed[file.replaceAll("\\", "/")] = readFileSync(`${folder}/${file}`).toString("base64");
  rmSync(`${folder}/${file}`);
}
writeFileSync(`${folder}/packed.json`, JSON.stringify(packed));
const page = readFileSync(`${out}/index.html`, "utf8");
writeFileSync(`${out}/index.html`, page.replace('<html lang="en"', '<html lang="en" data-models="packed"'));
console.log(`Packed ${Object.keys(packed).length} models into ${folder}/packed.json`);
