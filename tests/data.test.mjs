import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateCircuit } from "../web/js/engine.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("canonical, web, and mobile circuits.json are identical and valid", () => {
  const c1 = readFileSync(path.join(root, "data/circuits.json"), "utf8");
  const c2 = readFileSync(path.join(root, "web/data/circuits.json"), "utf8");
  const c3 = readFileSync(path.join(root, "mobile/data/circuits.json"), "utf8");
  assert.equal(c1, c2);
  assert.equal(c1, c3);
  const parsed = JSON.parse(c1);
  for (const p of parsed.presets) {
    const v = validateCircuit(p);
    assert.equal(v.valid, true, p.id + " invalid: " + v.errors.join("; "));
  }
});
