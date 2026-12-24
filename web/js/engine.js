// Made by Farbod Yekta.
/**
 * CircuitForge Lab — Digital Logic Simulation Engine (zero dependencies, ESM).
 * Handles combinational gates, sequential feedback (SR latches), D flip-flops,
 * clock oscillators, 7-segment hex decoding, truth tables, and custom IC packaging.
 */

export const FREE_GATES = new Set(["INPUT", "OUTPUT", "AND", "OR", "NOT", "XOR"]);
export const FREE_PRESETS = new Set(["half-adder", "alarm-logic"]);

export const GATE_SPECS = {
  INPUT:  { inputs: 0, outputs: 1 },
  OUTPUT: { inputs: 1, outputs: 0 },
  AND:    { inputs: 2, outputs: 1 },
  OR:     { inputs: 2, outputs: 1 },
  NOT:    { inputs: 1, outputs: 1 },
  XOR:    { inputs: 2, outputs: 1 },
  NAND:   { inputs: 2, outputs: 1 },
  NOR:    { inputs: 2, outputs: 1 },
  XNOR:   { inputs: 2, outputs: 1 },
  MUX:    { inputs: 3, outputs: 1 },
  DFF:    { inputs: 2, outputs: 2 },
  CLOCK:  { inputs: 0, outputs: 1 },
  SEG7:   { inputs: 4, outputs: 0 },
};

/** 7-segment bitmask [a,b,c,d,e,f,g] for hex digits 0..F */
export const SEG7_MAP = [
  [1,1,1,1,1,1,0], // 0
  [0,1,1,0,0,0,0], // 1
  [1,1,0,1,1,0,1], // 2
  [1,1,1,1,0,0,1], // 3
  [0,1,1,0,0,1,1], // 4
  [1,0,1,1,0,1,1], // 5
  [1,0,1,1,1,1,1], // 6
  [1,1,1,0,0,0,0], // 7
  [1,1,1,1,1,1,1], // 8
  [1,1,1,1,0,1,1], // 9
  [1,1,1,0,1,1,1], // A
  [0,0,1,1,1,1,1], // b
  [1,0,0,1,1,1,0], // C
  [0,1,1,1,1,0,1], // d
  [1,0,0,1,1,1,1], // E
  [1,0,0,0,1,1,1], // F
];

export function evaluateGate(type, ins, prevState = {}, clockValue = 0) {
  const a = ins[0] ? 1 : 0;
  const b = ins[1] ? 1 : 0;
  const c = ins[2] ? 1 : 0;
  const d = ins[3] ? 1 : 0;

  switch (type) {
    case "INPUT":  return { outputs: [prevState.value ? 1 : 0], state: { value: prevState.value ? 1 : 0 } };
    case "CLOCK":  return { outputs: [clockValue ? 1 : 0], state: { value: clockValue ? 1 : 0 } };
    case "OUTPUT": return { outputs: [], state: { value: a } };
    case "AND":    return { outputs: [a & b], state: {} };
    case "OR":     return { outputs: [a | b], state: {} };
    case "NOT":    return { outputs: [a ? 0 : 1], state: {} };
    case "XOR":    return { outputs: [a ^ b], state: {} };
    case "NAND":   return { outputs: [(a & b) ? 0 : 1], state: {} };
    case "NOR":    return { outputs: [(a | b) ? 0 : 1], state: {} };
    case "XNOR":   return { outputs: [(a ^ b) ? 0 : 1], state: {} };
    case "MUX":    return { outputs: [c ? b : a], state: {} };
    case "DFF": {
      const prevClk = prevState.prevClk ? 1 : 0;
      let q = prevState.q ? 1 : 0;
      if (!prevClk && b === 1) q = a; // rising edge capture
      return { outputs: [q, q ? 0 : 1], state: { q, prevClk: b } };
    }
    case "SEG7": {
      const val = (a << 3) | (b << 2) | (c << 1) | d;
      const hex = val.toString(16).toUpperCase();
      return { outputs: [], state: { value: val, hex, segments: SEG7_MAP[val] } };
    }
    default:
      return { outputs: [0], state: {} };
  }
}

export function validateCircuit(circuit) {
  const errors = [];
  if (!circuit || !Array.isArray(circuit.nodes) || !Array.isArray(circuit.wires)) {
    return { valid: false, errors: ["Circuit must contain nodes[] and wires[]."] };
  }
  const nodeMap = new Map();
  for (const n of circuit.nodes) {
    if (!n || !n.id || !GATE_SPECS[n.type]) {
      errors.push("Invalid node: " + (n ? n.id || n.type : "null"));
      continue;
    }
    if (nodeMap.has(n.id)) errors.push("Duplicate node id: " + n.id);
    nodeMap.set(n.id, n);
  }
  for (const w of circuit.wires) {
    const src = nodeMap.get(w.from);
    const dst = nodeMap.get(w.to);
    if (!src || !dst) {
      errors.push("Wire references unknown node: " + w.id);
      continue;
    }
    const srcSpec = GATE_SPECS[src.type];
    const dstSpec = GATE_SPECS[dst.type];
    if ((w.fromPort ?? 0) < 0 || (w.fromPort ?? 0) >= srcSpec.outputs) {
      errors.push("Invalid source port on wire " + w.id);
    }
    if ((w.toPort ?? 0) < 0 || (w.toPort ?? 0) >= dstSpec.inputs) {
      errors.push("Invalid destination port on wire " + w.id);
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Simulates a digital circuit using iterative signal relaxation (handles DAGs + latches).
 */
export function simulateCircuit(circuit, options = {}) {
  const nodes = circuit.nodes || [];
  const wires = circuit.wires || [];
  const clockValue = options.clockValue ? 1 : 0;
  const prevStates = options.prevStates || {};
  const maxIterations = options.maxIterations || Math.max(12, nodes.length * 3);

  const nodeOutputs = {};
  const nodeStates = {};
  const nodeInputs = {};

  for (const n of nodes) {
    const spec = GATE_SPECS[n.type] || { inputs: 0, outputs: 0 };
    nodeInputs[n.id] = new Array(spec.inputs).fill(0);
    const initState = Object.assign({}, prevStates[n.id] || {});
    if (n.type === "INPUT") initState.value = n.value ? 1 : 0;
    nodeStates[n.id] = initState;
    if (n.type === "INPUT") nodeOutputs[n.id] = [initState.value];
    else if (n.type === "CLOCK") nodeOutputs[n.id] = [clockValue];
    else if (n.type === "DFF") {
      const q = initState.q ? 1 : 0;
      nodeOutputs[n.id] = [q, q ? 0 : 1];
    } else {
      nodeOutputs[n.id] = new Array(spec.outputs).fill(0);
    }
  }

  let iterations = 0;
  let stable = false;

  for (let iter = 0; iter < maxIterations; iter++) {
    iterations = iter + 1;
    let changed = false;

    // Reset input buffers then propagate wires (OR-wired if multiple drivers hit one pin)
    for (const n of nodes) {
      const spec = GATE_SPECS[n.type] || { inputs: 0 };
      nodeInputs[n.id] = new Array(spec.inputs).fill(0);
    }
    for (const w of wires) {
      const srcOuts = nodeOutputs[w.from];
      if (!srcOuts) continue;
      const val = srcOuts[w.fromPort ?? 0] ? 1 : 0;
      if (nodeInputs[w.to] && (w.toPort ?? 0) < nodeInputs[w.to].length) {
        nodeInputs[w.to][w.toPort ?? 0] = nodeInputs[w.to][w.toPort ?? 0] | val;
      }
    }

    for (const n of nodes) {
      const res = evaluateGate(n.type, nodeInputs[n.id], nodeStates[n.id], clockValue);
      const prevOut = nodeOutputs[n.id] || [];
      if (res.outputs.length !== prevOut.length || res.outputs.some((v, i) => v !== prevOut[i])) {
        changed = true;
      }
      nodeOutputs[n.id] = res.outputs;
      nodeStates[n.id] = res.state;
    }

    if (!changed) {
      stable = true;
      break;
    }
  }

  const wireValues = {};
  for (const w of wires) {
    const srcOuts = nodeOutputs[w.from];
    wireValues[w.id] = srcOuts ? (srcOuts[w.fromPort ?? 0] ? 1 : 0) : 0;
  }

  // Compute binary & hex bus summaries for INPUT and OUTPUT nodes
  const inputNodes = nodes.filter((n) => n.type === "INPUT");
  const outputNodes = nodes.filter((n) => n.type === "OUTPUT");
  const inBits = inputNodes.map((n) => (nodeOutputs[n.id]?.[0] ? 1 : 0));
  const outBits = outputNodes.map((n) => (nodeStates[n.id]?.value ? 1 : 0));
  const bitsToInt = (bits) => bits.reduce((acc, bit) => (acc << 1) | bit, 0);
  const inVal = bitsToInt(inBits);
  const outVal = bitsToInt(outBits);

  return {
    stable,
    iterations,
    nodeInputs,
    nodeOutputs,
    nodeStates,
    wireValues,
    probes: {
      inputBinary: inBits.join("") || "0",
      inputDecimal: inVal,
      inputHex: "0x" + inVal.toString(16).toUpperCase(),
      outputBinary: outBits.join("") || "0",
      outputDecimal: outVal,
      outputHex: "0x" + outVal.toString(16).toUpperCase(),
    },
  };
}

/**
 * Generates a full truth table for up to 6 INPUT nodes (64 rows max).
 */
export function generateTruthTable(circuit) {
  const inputNodes = (circuit.nodes || []).filter((n) => n.type === "INPUT");
  const outputNodes = (circuit.nodes || []).filter((n) => n.type === "OUTPUT");
  const seg7Nodes = (circuit.nodes || []).filter((n) => n.type === "SEG7");

  if (inputNodes.length === 0) {
    return { inputs: [], outputs: [], rows: [], truncated: false };
  }
  const truncated = inputNodes.length > 6;
  const activeInputs = inputNodes.slice(0, 6);
  const totalRows = 1 << activeInputs.length;
  const rows = [];

  for (let mask = 0; mask < totalRows; mask++) {
    const cloned = {
      nodes: (circuit.nodes || []).map((n) => {
        const idx = activeInputs.findIndex((inp) => inp.id === n.id);
        if (idx === -1) return Object.assign({}, n);
        const bit = (mask >> (activeInputs.length - 1 - idx)) & 1;
        return Object.assign({}, n, { value: bit });
      }),
      wires: circuit.wires || [],
    };
    const sim = simulateCircuit(cloned);
    const inVals = activeInputs.map((n) => (sim.nodeOutputs[n.id]?.[0] ? 1 : 0));
    const outVals = [
      ...outputNodes.map((n) => (sim.nodeStates[n.id]?.value ? 1 : 0)),
      ...seg7Nodes.map((n) => sim.nodeStates[n.id]?.hex ?? "0"),
    ];
    rows.push({ inputs: inVals, outputs: outVals });
  }

  return {
    inputs: activeInputs.map((n) => n.label || n.id),
    outputs: [
      ...outputNodes.map((n) => n.label || n.id),
      ...seg7Nodes.map((n) => (n.label || n.id) + " (HEX)"),
    ],
    rows,
    truncated,
  };
}

export function truthTableToCSV(table) {
  const header = [...table.inputs, ...table.outputs].join(",");
  const lines = table.rows.map((r) => [...r.inputs, ...r.outputs].join(","));
  return [header, ...lines].join("\n");
}

export function packageCustomIC(circuit, name = "CustomIC") {
  const table = generateTruthTable(circuit);
  return {
    schema: "circuitforge-ic-v1",
    name: String(name || "CustomIC").trim().slice(0, 32),
    createdAt: new Date().toISOString(),
    pins: {
      inputs: table.inputs,
      outputs: table.outputs,
    },
    gateCount: (circuit.nodes || []).length,
    wireCount: (circuit.wires || []).length,
    truthTable: table.rows,
    circuit: {
      nodes: circuit.nodes || [],
      wires: circuit.wires || [],
    },
  };
}
