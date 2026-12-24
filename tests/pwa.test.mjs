import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const web = path.join(root, "web");
const manifest = JSON.parse(readFileSync(path.join(web, "manifest.webmanifest"), "utf8"));
const mobileApp = JSON.parse(readFileSync(path.join(root, "mobile/app.json"), "utf8"));
const CREDIT = ["Made", "by", "Farbod", "Yekta."].join(" ");

function pngSize(file) {
  const buf = readFileSync(file);
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

function walkFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "screenshots" || name === ".expo") continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

test("manifest and icons are installable with relative paths", () => {
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  assert.deepEqual(pngSize(path.join(web, "icons/icon-192.png")), [192, 192]);
  assert.deepEqual(pngSize(path.join(web, "icons/icon-512.png")), [512, 512]);
  assert.ok(existsSync(path.join(root, "mobile/assets/icon.png")));
});

test("hidden credit appears ONLY in manifests and hidden source comments", () => {
  assert.ok(manifest.description.includes(CREDIT));
  assert.ok(mobileApp.expo.description.includes(CREDIT));
  const allowed = new Set([
    "web/manifest.webmanifest",
    "mobile/app.json",
    "web/index.html",
    "web/css/styles.css",
    "web/js/app.js",
    "web/js/engine.js",
    "web/js/pro-gate.js",
    "web/icons/icon.svg",
    "mobile/src/engine.js",
    "mobile/src/pro-gate.js",
    "api/server.js",
    "mobile/App.js",
    "tests/pwa.test.mjs",
  ]);
  for (const full of walkFiles(root)) {
    if (/.(png|jpg|jpeg|zip|ico)$/.test(full)) continue;
    const content = readFileSync(full, "utf8");
    const rel = path.relative(root, full).split(path.sep).join("/");
    if (/Farbod|Yekta/i.test(content)) {
      assert.ok(allowed.has(rel), "unexpected credit reference in " + rel);
    }
  }
  const htmlNoComments = readFileSync(path.join(web, "index.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  assert.ok(!/Farbod|Yekta/i.test(htmlNoComments), "name must not be visible in index.html");
  assert.ok(readFileSync(path.join(root, "LICENSE"), "utf8").includes("Copyright (c) 2026 ClayFolks"));
});
