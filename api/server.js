// Made by Farbod Yekta.
/**
 * CircuitForge Lab REST API (Node built-in http, zero dependencies).
 * Endpoints:
 *   GET  /api/health
 *   GET  /api/catalog
 *   GET  /api/presets
 *   GET  /api/presets/:id
 *   POST /api/simulate
 *   POST /api/truth-table
 *   POST /api/package-ic
 */
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { simulateCircuit, generateTruthTable, validateCircuit, packageCustomIC } from "../web/js/engine.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

export function loadCatalog(dir) {
  return JSON.parse(readFileSync(path.join(dir || path.join(root, "data"), "circuits.json"), "utf8"));
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function sendJSON(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
}

function readBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let len = 0;
    req.on("data", (c) => {
      len += c.length;
      if (len > maxBytes) { req.destroy(); reject(new Error("Payload too large")); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch { reject(new Error("Invalid JSON body")); }
    });
    req.on("error", reject);
  });
}

export function createServer(options = {}) {
  const catalog = options.catalog || loadCatalog(options.dataDir);
  const webDir = options.webDir || path.join(root, "web");

  return http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type",
      });
      res.end();
      return;
    }

    const url = new URL(req.url || "/", "http://localhost");
    const pathname = url.pathname;

    try {
      if (req.method === "GET" && pathname === "/api/health") {
        return sendJSON(res, 200, { ok: true, service: "circuitforge-lab", version: catalog.version, gates: catalog.gates.length, presets: catalog.presets.length });
      }
      if (req.method === "GET" && pathname === "/api/catalog") {
        return sendJSON(res, 200, catalog);
      }
      if (req.method === "GET" && pathname === "/api/presets") {
        return sendJSON(res, 200, { presets: catalog.presets });
      }
      if (req.method === "GET" && pathname.startsWith("/api/presets/")) {
        const id = decodeURIComponent(pathname.slice("/api/presets/".length));
        const preset = catalog.presets.find((p) => p.id === id);
        if (!preset) return sendJSON(res, 404, { error: "Preset not found" });
        return sendJSON(res, 200, preset);
      }
      if (req.method === "POST" && pathname === "/api/simulate") {
        const body = await readBody(req);
        const check = validateCircuit(body);
        if (!check.valid) return sendJSON(res, 400, { error: "Invalid circuit", details: check.errors });
        const result = simulateCircuit(body, { clockValue: body.clockValue ? 1 : 0, prevStates: body.prevStates });
        return sendJSON(res, 200, result);
      }
      if (req.method === "POST" && pathname === "/api/truth-table") {
        const body = await readBody(req);
        const check = validateCircuit(body);
        if (!check.valid) return sendJSON(res, 400, { error: "Invalid circuit", details: check.errors });
        return sendJSON(res, 200, generateTruthTable(body));
      }
      if (req.method === "POST" && pathname === "/api/package-ic") {
        const body = await readBody(req);
        const check = validateCircuit(body.circuit || body);
        if (!check.valid) return sendJSON(res, 400, { error: "Invalid circuit", details: check.errors });
        return sendJSON(res, 200, packageCustomIC(body.circuit || body, body.name || "CustomIC"));
      }
      if (pathname.startsWith("/api/")) {
        return sendJSON(res, 404, { error: "API route not found" });
      }

      // Static web PWA files
      let rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      const safePath = path.resolve(webDir, rel);
      if (!safePath.startsWith(path.resolve(webDir))) {
        res.writeHead(403); res.end("Forbidden"); return;
      }
      if (existsSync(safePath) && statSync(safePath).isFile()) {
        const ext = path.extname(safePath).toLowerCase();
        res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream" });
        res.end(readFileSync(safePath));
        return;
      }
      res.writeHead(404); res.end("Not Found");
    } catch (err) {
      return sendJSON(res, 400, { error: err.message || "Bad Request" });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3081);
  createServer().listen(port, "127.0.0.1", () => {
    console.log("CircuitForge Lab running on http://127.0.0.1:" + port);
  });
}
