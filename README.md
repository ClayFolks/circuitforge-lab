# CircuitForge Lab

Interactive browser-native **drag-and-drop logic-gate and digital-circuit simulator** with live animated signal flow, instant truth-table generation, binary/hex bus probes, clock oscillator, 7-segment hex decoding, and custom IC JSON export.

**Live App:** [https://clayfolks.github.io/circuitforge-lab/](https://clayfolks.github.io/circuitforge-lab/)

![CircuitForge Lab Desktop Workbench](docs/screenshots/desktop.png)

## Key Features

- **Interactive SVG Workbench:** Drag components on a PCB dot-grid, click output-to-input pins to draw smooth Bezier wires, and watch live HIGH (`1`) signals pulse in real time.
- **Combinational & Sequential Solver:** Handles basic gates, universal gates, multiplexers, cross-coupled SR NOR latches (iterative signal relaxation), rising-edge D Flip-Flops, clock oscillators, and 4-bit hexadecimal 7-segment displays.
- **Instant Truth Tables:** Auto-generates binary truth tables from active `INPUT` and `OUTPUT` / `SEG7` nodes with live highlighting of the active input row.
- **Binary & Hex Bus Probes:** Live `IN` and `OUT` binary + hex readouts in the workbench bar.
- **Full Stack:** Zero-build offline-ready Web PWA (`web/`), zero-dependency Node.js REST API (`api/server.js`), canonical JSON catalog (`data/circuits.json`), and React Native (Expo) mobile companion (`mobile/`).

## Mobile View

<p align="center">
  <img src="docs/screenshots/mobile.png" alt="CircuitForge Lab Mobile View" width="320" />
</p>

## Free vs. Pro

| Capability | Free | Pro ([CircuitForge Lab Pro — $4.99](https://payhip.com/b/BnpXb)) |
| --- | --- | --- |
| Basic Gates (`INPUT`, `OUTPUT`, `AND`, `OR`, `NOT`, `XOR`) | Included | Included |
| Starter Presets (Half Adder, Smart Alarm Gate) | Included | Included |
| Live Animated Signal Flow & Bus Probes | Included | Included |
| Advanced & Sequential Gates (`NAND`, `NOR`, `XNOR`, `MUX`, `DFF`, `CLOCK`, `SEG7`) | — | Included |
| All 7 Built-In Presets (Full Adder, SR Latch, 2-to-1 MUX, 4-Bit Hex, 2-Bit Comparator) | — | Included |
| Full Truth Table + CSV Export | First 4 rows | Unlimited + CSV |
| Custom IC Packager + Circuit JSON / PNG Export | — | Included |

Unlock Pro with the **[$4.99 CircuitForge Lab Pro License](https://payhip.com/b/BnpXb)**. You can also get [ClayFolks Bundle 2 (10 New Apps, $24.99)](https://payhip.com/b/SZ2GI) or the **[ClayFolks All-Access Pass ($29.99)](https://payhip.com/b/DQT94)**, whose one key unlocks every ClayFolks app offline.

## Architecture

```text
circuitforge-lab/
├── api/server.js          # Zero-dependency Node HTTP REST API + static server
├── data/circuits.json     # Canonical gate catalog & 7 circuit presets
├── web/                   # Zero-build offline PWA (HTML, CSS, ESM JS, sw.js)
├── mobile/                # React Native (Expo) companion app
├── scripts/sync-data.mjs  # Syncs canonical data & engine to web/ and mobile/
└── tests/                 # Node built-in test suite (npm test)
```

## Quick Start & REST API

```bash
npm start   # Runs REST API + static PWA at http://127.0.0.1:3081
npm test    # Runs all unit tests
```

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/health` | `GET` | Service health & gate/preset counts |
| `/api/catalog` | `GET` | Full gate & preset JSON catalog |
| `/api/presets/:id` | `GET` | Single preset definition |
| `/api/simulate` | `POST` | Simulate a circuit JSON payload |
| `/api/truth-table` | `POST` | Generate full truth table for a circuit |
| `/api/package-ic` | `POST` | Package circuit + truth table as a custom IC JSON |

## License

MIT — Copyright (c) 2026 ClayFolks.
