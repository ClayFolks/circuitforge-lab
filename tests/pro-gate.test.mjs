import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await import(path.join(root, "web/js/pro-gate.js"));
const Pro = globalThis.ClayFolksPro;
const L = Pro.License;
const cfg = globalThis.ClayFolksProConfig;

test("pro-gate is configured for CFL with $29.99 All-Access Payhip link", () => {
  assert.equal(cfg.slug, "circuitforge-lab");
  assert.equal(cfg.code, "CFL");
  assert.equal(L.codeForSlug(cfg.slug), "CFL");
  assert.equal(cfg.buyAllUrl, "https://payhip.com/b/DQT94");
  const src = readFileSync(path.join(root, "web/js/pro-gate.js"), "utf8");
  assert.ok(src.includes("$29.99"), "pro-gate must show $29.99 All-Access price");
});

test("accepts synthetic CFL and ALL keys, rejects wrong-app and tampered keys", () => {
  const own = L.buildKey("CFL", "TESTTEST");
  const all = L.buildKey("ALL", "TESTTEST");
  const other = L.buildKey("PFS", "TESTTEST");
  const bad = own.slice(0, -1) + (own.endsWith("A") ? "B" : "A");

  assert.equal(L.validate(own, cfg.slug).ok, true);
  assert.equal(L.validate(all, cfg.slug).scope, "all");
  assert.equal(L.validate(other, cfg.slug).reason, "wrong-app");
  assert.equal(L.validate(bad, cfg.slug).reason, "bad-checksum");

  const ctl = Pro.createController({ app: cfg.slug, storage: Pro.memoryStorage() });
  assert.equal(ctl.isUnlocked(), false);
  assert.equal(ctl.activate(other).ok, false);
  assert.equal(ctl.activate(own).ok, true);
  assert.equal(ctl.isUnlocked(), true);
  ctl.lock();
  assert.equal(ctl.activate(all).ok, true);
  assert.equal(ctl.state().via, "all");
});
