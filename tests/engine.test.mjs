import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  evaluateGate,
  simulateCircuit,
  generateTruthTable,
  truthTableToCSV,
  packageCustomIC,
  validateCircuit,
} from "../web/js/engine.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = JSON.parse(readFileSync(path.join(root, "data/circuits.json"), "utf8"));

test("basic and universal logic gates evaluate accurately", () => {
  assert.deepEqual(evaluateGate("AND", [1, 1]).outputs, [1]);
  assert.deepEqual(evaluateGate("AND", [1, 0]).outputs, [0]);
  assert.deepEqual(evaluateGate("OR", [0, 1]).outputs, [1]);
  assert.deepEqual(evaluateGate("NOT", [1]).outputs, [0]);
  assert.deepEqual(evaluateGate("XOR", [1, 1]).outputs, [0]);
  assert.deepEqual(evaluateGate("XOR", [1, 0]).outputs, [1]);
  assert.deepEqual(evaluateGate("NAND", [1, 1]).outputs, [0]);
  assert.deepEqual(evaluateGate("NOR", [0, 0]).outputs, [1]);
  assert.deepEqual(evaluateGate("XNOR", [1, 1]).outputs, [1]);
  assert.deepEqual(evaluateGate("MUX", [0, 1, 1]).outputs, [1]);
  assert.deepEqual(evaluateGate("MUX", [1, 0, 0]).outputs, [1]);
});

test("D Flip-Flop captures D on rising clock edge only", () => {
  const s1 = evaluateGate("DFF", [1, 0], { q: 0, prevClk: 0 });
  assert.deepEqual(s1.outputs, [0, 1]);
  const s2 = evaluateGate("DFF", [1, 1], s1.state);
  assert.deepEqual(s2.outputs, [1, 0]);
  const s3 = evaluateGate("DFF", [0, 1], s2.state); // still high, no rising edge
  assert.deepEqual(s3.outputs, [1, 0]);
});

test("Half Adder preset produces exact binary sum and carry", () => {
  const halfAdder = catalog.presets.find((p) => p.id === "half-adder");
  const table = generateTruthTable(halfAdder);
  assert.deepEqual(table.inputs, ["A", "B"]);
  assert.deepEqual(table.outputs, ["SUM", "CARRY"]);
  assert.equal(table.rows.length, 4);
  assert.deepEqual(table.rows[0].outputs, [0, 0]); // 0+0
  assert.deepEqual(table.rows[1].outputs, [1, 0]); // 0+1
  assert.deepEqual(table.rows[2].outputs, [1, 0]); // 1+0
  assert.deepEqual(table.rows[3].outputs, [0, 1]); // 1+1
});

test("Full Adder preset computes all 8 rows accurately", () => {
  const fullAdder = catalog.presets.find((p) => p.id === "full-adder");
  const table = generateTruthTable(fullAdder);
  assert.equal(table.rows.length, 8);
  assert.deepEqual(table.rows[7].outputs, [1, 1]); // 1+1+1 = sum 1, carry 1
});

test("4-Bit Hex 7-Segment preset decodes 1010 -> 0xA", () => {
  const hexPreset = catalog.presets.find((p) => p.id === "hex-display");
  const sim = simulateCircuit(hexPreset);
  assert.equal(sim.nodeStates.hex.hex, "A");
  assert.equal(sim.nodeStates.hex.value, 10);
});

test("SR NOR Latch stabilizes with SET=1, RESET=0 -> Q=1, Qbar=0", () => {
  const sr = catalog.presets.find((p) => p.id === "sr-latch");
  const sim = simulateCircuit(sr);
  assert.equal(sim.stable, true);
  assert.equal(sim.nodeStates.outQ.value, 1);
  assert.equal(sim.nodeStates.outQn.value, 0);
});

test("validateCircuit catches broken wires and packageCustomIC generates valid IC JSON", () => {
  const bad = validateCircuit({ nodes: [{ id: "a", type: "AND" }], wires: [{ id: "w1", from: "a", to: "missing" }] });
  assert.equal(bad.valid, false);
  const halfAdder = catalog.presets.find((p) => p.id === "half-adder");
  const ic = packageCustomIC(halfAdder, "MyHalfAdder");
  assert.equal(ic.schema, "circuitforge-ic-v1");
  assert.equal(ic.pins.inputs.length, 2);
  assert.equal(ic.truthTable.length, 4);
  const csv = truthTableToCSV(generateTruthTable(halfAdder));
  assert.ok(csv.startsWith("A,B,SUM,CARRY"));
});
