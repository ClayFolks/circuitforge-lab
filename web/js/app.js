// Made by Farbod Yekta.
import {
  FREE_GATES,
  FREE_PRESETS,
  GATE_SPECS,
  simulateCircuit,
  generateTruthTable,
  truthTableToCSV,
  packageCustomIC,
} from "./engine.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const NODE_W = 108;
const NODE_H_BASE = 56;

let catalog = null;
let pro = null;
let circuit = { id: "half-adder", name: "Half Adder", nodes: [], wires: [] };
let simResult = null;
let prevStates = {};
let clockValue = 0;
let clockTimer = null;
let historyStack = [];
let selected = null; // { kind: "node"|"wire", id }
let wiringFrom = null; // { nodeId, portIndex, x, y }
let dragging = null; // { nodeId, offsetX, offsetY }

const $ = (id) => document.getElementById(id);

function isProUnlocked() {
  return Boolean(pro && pro.isUnlocked());
}

function gateMeta(type) {
  return (catalog?.gates || []).find((g) => g.type === type) || { type, label: type, short: type, inputs: 2, outputs: 1, color: "#818cf8" };
}

function nodeHeight(type) {
  if (type === "SEG7") return 112;
  const spec = GATE_SPECS[type] || { inputs: 2, outputs: 1 };
  return Math.max(NODE_H_BASE, Math.max(spec.inputs, spec.outputs) * 24 + 16);
}

function pinCoords(node, side, index) {
  const spec = GATE_SPECS[node.type] || { inputs: 0, outputs: 0 };
  const h = nodeHeight(node.type);
  const count = side === "in" ? spec.inputs : spec.outputs;
  const spacing = h / (count + 1);
  return {
    x: side === "in" ? node.x : node.x + NODE_W,
    y: node.y + spacing * (index + 1),
  };
}

function pushHistory() {
  historyStack.push(JSON.stringify({ name: circuit.name, nodes: circuit.nodes, wires: circuit.wires }));
  if (historyStack.length > 30) historyStack.shift();
}

function loadPreset(presetId) {
  const p = catalog.presets.find((item) => item.id === presetId);
  if (!p) return;
  if (!FREE_PRESETS.has(p.id) && !isProUnlocked()) {
    pro?.requirePro(p.name + " preset");
    return;
  }
  pushHistory();
  circuit = {
    id: p.id,
    name: p.name,
    nodes: p.nodes.map((n) => Object.assign({}, n)),
    wires: p.wires.map((w) => Object.assign({}, w)),
  };
  prevStates = {};
  selected = null;
  wiringFrom = null;
  $("icNameInput").value = p.name.replace(/[^A-Za-z0-9]/g, "") + "_IC";
  runSimulation();
  renderAll();
}

function runSimulation() {
  simResult = simulateCircuit(circuit, { clockValue, prevStates });
  prevStates = simResult.nodeStates;
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function renderPalette() {
  const freeHost = $("paletteFree");
  const proHost = $("palettePro");
  freeHost.innerHTML = "";
  proHost.innerHTML = "";

  for (const g of catalog.gates) {
    const locked = !FREE_GATES.has(g.type) && !isProUnlocked();
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gate-btn" + (locked ? " locked" : "");
    btn.title = g.desc;
    btn.innerHTML =
      '<span class="g-short" style="color:' + g.color + '">' + g.short + (locked ? ' <span class="cf-lock-pill">🔒 Pro</span>' : "") + "</span>" +
      '<span class="g-label">' + g.label + "</span>";
    btn.addEventListener("click", () => addNode(g.type));
    (g.tier === "free" ? freeHost : proHost).appendChild(btn);
  }
}

function addNode(type) {
  if (!FREE_GATES.has(type) && !isProUnlocked()) {
    pro?.requirePro(gateMeta(type).label);
    return;
  }
  pushHistory();
  const id = type.toLowerCase() + "_" + Math.random().toString(36).slice(2, 6);
  const count = circuit.nodes.filter((n) => n.type === type).length + 1;
  const x = 140 + ((circuit.nodes.length * 44) % 440);
  const y = 90 + ((circuit.nodes.length * 36) % 260);
  const node = {
    id,
    type,
    label: type === "INPUT" ? "IN" + count : type === "OUTPUT" ? "OUT" + count : gateMeta(type).short,
    x: Math.round(x / 12) * 12,
    y: Math.round(y / 12) * 12,
  };
  if (type === "INPUT") node.value = 0;
  circuit.nodes.push(node);
  selected = { kind: "node", id };
  runSimulation();
  renderAll();
}

function renderPresets() {
  const host = $("presetList");
  host.innerHTML = "";
  for (const p of catalog.presets) {
    const locked = !FREE_PRESETS.has(p.id) && !isProUnlocked();
    const card = document.createElement("button");
    card.type = "button";
    card.className = "preset-card" + (circuit.id === p.id ? " active" : "") + (locked ? " cf-locked-item" : "");
    card.innerHTML =
      '<div class="pc-top"><span class="pc-name">' + p.name + (locked ? ' <span class="cf-lock-pill">🔒 Pro</span>' : "") +
      '</span><span class="pc-cat">' + p.category + "</span></div>" +
      "<p>" + p.description + "</p>";
    card.addEventListener("click", () => loadPreset(p.id));
    host.appendChild(card);
  }
}

function renderSvg() {
  const wiresLayer = $("wiresLayer");
  const nodesLayer = $("nodesLayer");
  wiresLayer.innerHTML = "";
  nodesLayer.innerHTML = "";

  const nodeMap = new Map(circuit.nodes.map((n) => [n.id, n]));

  // Draw wires
  for (const w of circuit.wires) {
    const src = nodeMap.get(w.from);
    const dst = nodeMap.get(w.to);
    if (!src || !dst) continue;
    const p1 = pinCoords(src, "out", w.fromPort ?? 0);
    const p2 = pinCoords(dst, "in", w.toPort ?? 0);
    const dx = Math.max(40, Math.abs(p2.x - p1.x) * 0.55);
    const d = `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
    const isHigh = Boolean(simResult?.wireValues[w.id]);
    const isSel = selected && selected.kind === "wire" && selected.id === w.id;

    const path = svgEl("path", {
      d,
      class: "wire-path" + (isHigh ? " high" : "") + (isSel ? " selected" : ""),
      "data-wire-id": w.id,
    });
    path.addEventListener("click", (ev) => {
      ev.stopPropagation();
      selected = { kind: "wire", id: w.id };
      renderSvg();
      updateMeta();
    });
    wiresLayer.appendChild(path);

    if (isHigh) {
      wiresLayer.appendChild(svgEl("path", { d, class: "wire-pulse" }));
    }
  }

  // Draw nodes
  for (const n of circuit.nodes) {
    const spec = GATE_SPECS[n.type];
    const meta = gateMeta(n.type);
    const h = nodeHeight(n.type);
    const outs = simResult?.nodeOutputs[n.id] || [];
    const st = simResult?.nodeStates[n.id] || {};
    const isHighNode = n.type === "OUTPUT" ? Boolean(st.value) : Boolean(outs[0]);
    const isSel = selected && selected.kind === "node" && selected.id === n.id;

    const g = svgEl("g", {
      class: "node-group" + (isSel ? " selected" : "") + (isHighNode ? " high-node" : ""),
      transform: `translate(${n.x}, ${n.y})`,
      "data-node-id": n.id,
    });

    g.appendChild(svgEl("rect", { class: "node-box", width: NODE_W, height: h, rx: 10 }));
    // Accent bar
    g.appendChild(svgEl("rect", { x: 0, y: 0, width: NODE_W, height: 4, rx: 2, fill: meta.color, opacity: 0.9 }));

    if (n.type === "SEG7") {
      renderSeg7Inside(g, st.segments || [1,1,1,1,1,1,0], st.hex || "0", n.label);
    } else if (n.type === "INPUT") {
      const val = st.value ? 1 : 0;
      const title = svgEl("text", { class: "node-title", x: 14, y: 24 });
      title.textContent = n.label || "IN";
      g.appendChild(title);

      const pill = svgEl("rect", {
        class: "switch-pill",
        x: 14,
        y: 31,
        width: 58,
        height: 18,
        rx: 9,
        fill: val ? "#10b981" : "#1e293b",
        stroke: val ? "#a7f3d0" : "#475569",
      });
      const txt = svgEl("text", {
        x: 43,
        y: 43.5,
        "text-anchor": "middle",
        fill: val ? "#042015" : "#94a3b8",
        "font-size": 10.5,
        "font-weight": 800,
        "font-family": "monospace",
        style: "pointer-events:none",
      });
      txt.textContent = val ? "HIGH 1" : "LOW 0";
      pill.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      pill.addEventListener("click", (ev) => {
        ev.stopPropagation();
        n.value = n.value ? 0 : 1;
        runSimulation();
        renderAll();
      });
      g.appendChild(pill);
      g.appendChild(txt);
    } else if (n.type === "OUTPUT") {
      const val = st.value ? 1 : 0;
      const bulb = svgEl("circle", {
        class: "led-bulb",
        cx: 76,
        cy: h / 2,
        r: 13,
        fill: val ? "#10b981" : "#1e293b",
        stroke: val ? "#a7f3d0" : "#475569",
        "stroke-width": 2.5,
        filter: val ? "url(#glowHigh)" : "",
      });
      g.appendChild(bulb);
      const t = svgEl("text", { class: "node-title", x: 16, y: h / 2 - 2 });
      t.textContent = n.label || "LED";
      const s = svgEl("text", { class: "node-sub", x: 16, y: h / 2 + 12 });
      s.textContent = val ? "ON (1)" : "OFF (0)";
      g.appendChild(t);
      g.appendChild(s);
    } else {
      const t = svgEl("text", { class: "node-title", x: NODE_W / 2, y: h / 2 - 2, "text-anchor": "middle" });
      t.textContent = meta.short;
      const s = svgEl("text", { class: "node-sub", x: NODE_W / 2, y: h / 2 + 13, "text-anchor": "middle" });
      s.textContent = n.label && n.label !== meta.short ? n.label : (n.type === "CLOCK" ? (clockValue ? "CLK 1" : "CLK 0") : "OUT " + (outs[0] ? 1 : 0));
      g.appendChild(t);
      g.appendChild(s);
    }

    // Input pins
    for (let i = 0; i < spec.inputs; i++) {
      const p = pinCoords({ ...n, x: 0, y: 0 }, "in", i);
      const inVal = simResult?.nodeInputs[n.id]?.[i] ? 1 : 0;
      const pin = svgEl("circle", { class: "pin" + (inVal ? " high" : ""), cx: p.x, cy: p.y, r: 6.5 });
      pin.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      pin.addEventListener("click", (ev) => {
        ev.stopPropagation();
        completeWire(n.id, i);
      });
      g.appendChild(pin);
      if (meta.inputLabels?.[i]) {
        const pl = svgEl("text", { class: "pin-label", x: 11, y: p.y + 3 });
        pl.textContent = meta.inputLabels[i];
        g.appendChild(pl);
      }
    }

    // Output pins
    for (let i = 0; i < spec.outputs; i++) {
      const p = pinCoords({ ...n, x: 0, y: 0 }, "out", i);
      const outVal = outs[i] ? 1 : 0;
      const isSrc = wiringFrom && wiringFrom.nodeId === n.id && wiringFrom.portIndex === i;
      const pin = svgEl("circle", { class: "pin" + (outVal ? " high" : "") + (isSrc ? " active-source" : ""), cx: p.x, cy: p.y, r: 6.5 });
      pin.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      pin.addEventListener("click", (ev) => {
        ev.stopPropagation();
        startWire(n.id, i);
      });
      g.appendChild(pin);
      if (meta.outputLabels?.[i]) {
        const pl = svgEl("text", { class: "pin-label", x: NODE_W - 22, y: p.y + 3 });
        pl.textContent = meta.outputLabels[i];
        g.appendChild(pl);
      }
    }

    // Drag start
    g.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      selected = { kind: "node", id: n.id };
      const pt = clientToSvg(ev.clientX, ev.clientY);
      dragging = { nodeId: n.id, offsetX: pt.x - n.x, offsetY: pt.y - n.y };
      renderSvg();
      updateMeta();
    });

    nodesLayer.appendChild(g);
  }
}

function renderSeg7Inside(g, segs, hex, label) {
  const ox = 44, oy = 18;
  const coords = [
    [ox + 6, oy, ox + 30, oy],               // a
    [ox + 34, oy + 4, ox + 34, oy + 28],     // b
    [ox + 34, oy + 36, ox + 34, oy + 60],    // c
    [ox + 6, oy + 64, ox + 30, oy + 64],     // d
    [ox + 2, oy + 36, ox + 2, oy + 60],      // e
    [ox + 2, oy + 4, ox + 2, oy + 28],       // f
    [ox + 6, oy + 32, ox + 30, oy + 32],     // g
  ];
  coords.forEach(([x1, y1, x2, y2], idx) => {
    g.appendChild(svgEl("line", {
      x1, y1, x2, y2,
      stroke: segs[idx] ? "#10b981" : "#1e293b",
      "stroke-width": 5,
      "stroke-linecap": "round",
      filter: segs[idx] ? "url(#glowHigh)" : "",
    }));
  });
  const txt = svgEl("text", { class: "node-sub", x: 62, y: 102, "text-anchor": "middle" });
  txt.textContent = (label || "HEX") + ": 0x" + hex;
  g.appendChild(txt);
}

function clientToSvg(cx, cy) {
  const svg = $("circuitSvg");
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  return {
    x: ((cx - rect.left) / rect.width) * vb.width,
    y: ((cy - rect.top) / rect.height) * vb.height,
  };
}

function startWire(nodeId, portIndex) {
  const node = circuit.nodes.find((n) => n.id === nodeId);
  if (!node) return;
  const p = pinCoords(node, "out", portIndex);
  wiringFrom = { nodeId, portIndex, x: p.x, y: p.y };
  $("wireModeHint").hidden = false;
  renderSvg();
}

function completeWire(toNodeId, toPort) {
  if (!wiringFrom) return;
  if (wiringFrom.nodeId === toNodeId) { cancelWire(); return; }
  const exists = circuit.wires.some(
    (w) => w.from === wiringFrom.nodeId && w.fromPort === wiringFrom.portIndex && w.to === toNodeId && w.toPort === toPort
  );
  if (!exists) {
    pushHistory();
    circuit.wires.push({
      id: "w_" + Math.random().toString(36).slice(2, 7),
      from: wiringFrom.nodeId,
      fromPort: wiringFrom.portIndex,
      to: toNodeId,
      toPort,
    });
  }
  cancelWire();
  runSimulation();
  renderAll();
}

function cancelWire() {
  wiringFrom = null;
  $("wireModeHint").hidden = true;
  $("draftWireLayer").innerHTML = "";
}

function renderTruthTable() {
  const host = $("truthTableHost");
  const table = generateTruthTable(circuit);
  if (table.inputs.length === 0) {
    host.innerHTML = '<p class="panel-note">Add at least one INPUT switch and OUTPUT LED to generate a truth table.</p>';
    return;
  }
  const unlocked = isProUnlocked();
  const visibleRows = unlocked ? table.rows : table.rows.slice(0, 4);
  const currentIn = simResult?.probes.inputBinary || "";

  let html = '<table class="truth-table"><thead><tr>';
  for (const h of table.inputs) html += "<th>" + h + "</th>";
  for (const h of table.outputs) html += '<th class="out-col">' + h + "</th>";
  html += "</tr></thead><tbody>";
  for (const row of visibleRows) {
    const isCur = row.inputs.join("") === currentIn;
    html += '<tr class="' + (isCur ? "current-row" : "") + '">';
    for (const v of row.inputs) html += '<td class="bit-' + v + '">' + v + "</td>";
    for (const v of row.outputs) html += '<td class="bit-' + (v === 1 ? "1" : "0") + '">' + v + "</td>";
    html += "</tr>";
  }
  html += "</tbody></table>";
  if (!unlocked && table.rows.length > 4) {
    html += window.ClayFolksGate.panel(
      "Full Truth Table (" + table.rows.length + " rows) & CSV Export",
      "Unlock Pro to view all " + table.rows.length + " combinations and export CSV tables."
    );
  }
  host.innerHTML = html;
  host.querySelectorAll("[data-cf-locked]").forEach((el) => {
    el.addEventListener("click", () => pro?.open());
  });
}

function updateMeta() {
  $("circuitTitle").textContent = circuit.name || "Untitled Circuit";
  const pill = $("simStatus");
  pill.textContent = simResult?.stable ? "● Stable" : "● Oscillating";
  pill.className = "status-pill" + (simResult?.stable ? " ok" : " warn");

  $("probeInBin").textContent = simResult?.probes.inputBinary ?? "0";
  $("probeInHex").textContent = simResult?.probes.inputHex ?? "0x0";
  $("probeOutBin").textContent = simResult?.probes.outputBinary ?? "0";
  $("probeOutHex").textContent = simResult?.probes.outputHex ?? "0x0";

  $("statsBar").textContent = `${circuit.nodes.length} nodes · ${circuit.wires.length} wires · ${simResult?.iterations ?? 1} iter`;
  $("btnDeleteSelected").disabled = !selected;

  const clk = $("clockLed");
  clk.textContent = "CLK " + clockValue;
  clk.classList.toggle("high", clockValue === 1);
}

function renderAll() {
  renderPalette();
  renderPresets();
  renderSvg();
  renderTruthTable();
  updateMeta();
  const icWrap = $("icProWrap");
  if (!isProUnlocked()) {
    window.ClayFolksGate?.overlay(icWrap, "Custom IC Packager & Import", "Package your circuit + truth table into a reusable JSON IC module with Pro.");
    icWrap.querySelectorAll("[data-cf-locked]").forEach((el) => el.addEventListener("click", () => pro?.open()));
  } else {
    window.ClayFolksGate?.removeOverlay(icWrap);
  }
}

function deleteSelected() {
  if (!selected) return;
  pushHistory();
  if (selected.kind === "wire") {
    circuit.wires = circuit.wires.filter((w) => w.id !== selected.id);
  } else {
    circuit.nodes = circuit.nodes.filter((n) => n.id !== selected.id);
    circuit.wires = circuit.wires.filter((w) => w.from !== selected.id && w.to !== selected.id);
  }
  selected = null;
  runSimulation();
  renderAll();
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportPng() {
  if (!isProUnlocked()) { pro?.requirePro("PNG Circuit Export"); return; }
  const svg = $("circuitSvg");
  const xml = new XMLSerializer().serializeToString(svg);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas");
    c.width = 1640; c.height = 960;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#090e1a";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (circuit.id || "circuit") + ".png";
      a.click();
    });
  };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
}

function bindEvents() {
  const svg = $("circuitSvg");
  svg.addEventListener("pointermove", (ev) => {
    const pt = clientToSvg(ev.clientX, ev.clientY);
    if (dragging) {
      const node = circuit.nodes.find((n) => n.id === dragging.nodeId);
      if (node) {
        node.x = Math.max(12, Math.min(700, Math.round((pt.x - dragging.offsetX) / 12) * 12));
        node.y = Math.max(12, Math.min(410, Math.round((pt.y - dragging.offsetY) / 12) * 12));
        renderSvg();
      }
    } else if (wiringFrom) {
      const dx = Math.max(40, Math.abs(pt.x - wiringFrom.x) * 0.5);
      const d = `M ${wiringFrom.x} ${wiringFrom.y} C ${wiringFrom.x + dx} ${wiringFrom.y}, ${pt.x - dx} ${pt.y}, ${pt.x} ${pt.y}`;
      $("draftWireLayer").innerHTML = '<path class="draft-wire" d="' + d + '"/>';
    }
  });

  window.addEventListener("pointerup", () => { dragging = null; });
  svg.addEventListener("click", () => {
    selected = null;
    cancelWire();
    renderSvg();
    updateMeta();
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") { cancelWire(); renderSvg(); }
    if ((ev.key === "Delete" || ev.key === "Backspace") && selected && document.activeElement.tagName !== "INPUT") {
      deleteSelected();
    }
  });

  $("btnDeleteSelected").addEventListener("click", deleteSelected);
  $("btnUndo").addEventListener("click", () => {
    const snap = historyStack.pop();
    if (!snap) return;
    const parsed = JSON.parse(snap);
    circuit.name = parsed.name;
    circuit.nodes = parsed.nodes;
    circuit.wires = parsed.wires;
    selected = null;
    runSimulation();
    renderAll();
  });

  $("btnClear").addEventListener("click", () => {
    pushHistory();
    circuit = { id: "custom", name: "Custom Circuit", nodes: [], wires: [] };
    prevStates = {};
    selected = null;
    runSimulation();
    renderAll();
  });

  $("btnStepTick").addEventListener("click", () => {
    clockValue = clockValue ? 0 : 1;
    runSimulation();
    renderAll();
  });

  $("btnClockToggle").addEventListener("click", () => {
    if (clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
      $("btnClockToggle").textContent = "▶ Clock";
    } else {
      clockTimer = setInterval(() => {
        clockValue = clockValue ? 0 : 1;
        runSimulation();
        renderAll();
      }, 650);
      $("btnClockToggle").textContent = "⏸ Clock";
    }
  });

  $("btnAutoLayout").addEventListener("click", () => {
    if (circuit.id && catalog.presets.some((p) => p.id === circuit.id)) loadPreset(circuit.id);
  });

  $("btnExportJson").addEventListener("click", () => {
    if (!isProUnlocked()) { pro?.requirePro("Circuit JSON Export"); return; }
    downloadFile((circuit.id || "circuit") + ".json", JSON.stringify(circuit, null, 2), "application/json");
  });
  $("btnExportPng").addEventListener("click", exportPng);

  $("btnExportCsv").addEventListener("click", () => {
    if (!isProUnlocked()) { pro?.requirePro("Truth Table CSV Export"); return; }
    const csv = truthTableToCSV(generateTruthTable(circuit));
    downloadFile((circuit.id || "truth-table") + ".csv", csv, "text/csv");
  });

  $("btnPackageIc").addEventListener("click", () => {
    if (!isProUnlocked()) { pro?.requirePro("Custom IC Packaging"); return; }
    const ic = packageCustomIC(circuit, $("icNameInput").value);
    $("icPreview").textContent = JSON.stringify(ic, null, 2);
    downloadFile((ic.name || "custom-ic") + ".ic.json", JSON.stringify(ic, null, 2), "application/json");
  });

  $("btnImportJson").addEventListener("click", () => {
    if (!isProUnlocked()) { pro?.requirePro("Circuit JSON Import"); return; }
    $("importFileInput").click();
  });

  $("importFileInput").addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const src = data.circuit || data;
      if (!Array.isArray(src.nodes) || !Array.isArray(src.wires)) throw new Error("Invalid circuit JSON");
      pushHistory();
      circuit = { id: "imported", name: data.name || "Imported Circuit", nodes: src.nodes, wires: src.wires };
      runSimulation();
      renderAll();
    } catch (e) {
      $("icPreview").textContent = "Import error: " + e.message;
    }
    ev.target.value = "";
  });

  // Tabs
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => { b.classList.remove("active"); b.setAttribute("aria-selected", "false"); });
      document.querySelectorAll(".tab-panel").forEach((p) => { p.classList.remove("active"); p.hidden = true; });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      const target = $("tab-" + btn.dataset.tab);
      if (target) { target.classList.add("active"); target.hidden = false; }
    });
  });
}

async function init() {
  const res = await fetch("data/circuits.json");
  catalog = await res.json();

  if (window.ClayFolksPro && window.ClayFolksProConfig) {
    const cfg = window.ClayFolksProConfig;
    pro = window.ClayFolksPro.init({
      app: cfg.slug,
      buyAppUrl: cfg.buyAppUrl,
      buyAllUrl: cfg.buyAllUrl,
      appLicenseListed: cfg.appLicenseListed,
      mount: "#proBadgeSlot",
      freeLabel: "Free Mode",
      onChange: () => renderAll(),
    });
  }

  bindEvents();
  loadPreset("half-adder");

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

init();
