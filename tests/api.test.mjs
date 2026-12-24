import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../api/server.js";

test("CircuitForge REST API serves health, catalog, presets, simulate, and truth-table", async () => {
  const srv = createServer();
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const { port } = srv.address();
  const base = "http://127.0.0.1:" + port;

  try {
    const health = await (await fetch(base + "/api/health")).json();
    assert.equal(health.ok, true);
    assert.equal(health.service, "circuitforge-lab");

    const cat = await (await fetch(base + "/api/catalog")).json();
    assert.ok(cat.gates.length >= 12);
    assert.ok(cat.presets.length >= 6);

    const preset = await (await fetch(base + "/api/presets/half-adder")).json();
    assert.equal(preset.id, "half-adder");

    const simRes = await fetch(base + "/api/simulate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(preset),
    });
    assert.equal(simRes.status, 200);
    const sim = await simRes.json();
    assert.equal(sim.stable, true);
    assert.equal(sim.probes.outputBinary, "01");

    const ttRes = await fetch(base + "/api/truth-table", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(preset),
    });
    assert.equal(ttRes.status, 200);
    const tt = await ttRes.json();
    assert.equal(tt.rows.length, 4);

    const badRes = await fetch(base + "/api/simulate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nodes: "bad" }),
    });
    assert.equal(badRes.status, 400);
  } finally {
    await new Promise((r) => srv.close(r));
  }
});
