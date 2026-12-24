// Copies canonical JSON data and shared engine into web/ and mobile/.
import { copyFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const copies = [
  ["data/circuits.json", "web/data/circuits.json"],
  ["data/circuits.json", "mobile/data/circuits.json"],
  ["web/js/engine.js", "mobile/src/engine.js"],
  ["web/js/pro-gate.js", "mobile/src/pro-gate.js"],
];
for (const [from, toRel] of copies) {
  const to = path.join(root, toRel);
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(path.join(root, from), to);
  console.log("synced " + from + " -> " + toRel);
}
