# TerraBeest Generation 3 — Reproducible Verification Package

This package contains the complete single-source-of-truth simulation engine, machine-readable scenario definitions, automated benchmark/holdout/convergence/sensitivity runner, independent Python analytical verification scripts, browser-vs-CLI consistency verifier, interactive 3D HTML simulator, technical schematic, and engineering dossier for **TerraBeest Generation 3 (`G3_RegenDist`)**.

## Package Contents
- `g3_physics.js` — Exact 3D multibody Newton–Euler + physically responsive 75 kg dynamic human + consistent offset Ti L-yoke + regenerative rocker differential + full collision solver (UMD: identical in Node.js and Browser).
- `g3_scenarios.json` — Machine-readable definitions of all 8 Core Strict Benchmarks (including 60 s and 5-minute continuous level walking), 6 frozen independent Holdout scenarios, and 3-tier quantitative acceptance thresholds.
- `g3_runner.js` — Automated benchmark, holdout, 4-level timestep convergence, and parameter sensitivity runner. Writes `g3_results_summary.json` and `g3_results_raw.json`.
- `g3_waterfall.js` — Reproducible 6-step cumulative Energy Reduction Waterfall generator (`106.5 W -> 40.8 W`). Writes `g3_waterfall.json`.
- `g3_analysis.py` — Independent Python analytical verification of external force balance, L5/S1 spinal compression, regenerative load-transfer ODE (R0 vs. R1 vs. R2), 5-architecture payload packaging comparison, consistent 92 mm Ti L-yoke + CFRP stress, wet capstan hub, `I/L^2` inertia derivation, and 4.48 kg Gen 3 BOM. Writes `g3_analytical.json`.
- `test_browser_cli_consistency.js` — Extracts the embedded `<script>` physics engine and scenario JSON directly from `terrabeest_g3_sim.html`, executes them in an isolated Node VM browser-like sandbox, and asserts bit-for-bit floating-point agreement (`< 1e-9`, verified `0.00e+0`) against `g3_runner.js`.
- `build_g3_package.py` — Deterministic reproduction command: runs `g3_analysis.py`, `g3_runner.js`, and `g3_waterfall.js`, embeds verbatim `g3_physics.js` and `g3_scenarios.json` into `terrabeest_g3_sim.html`, executes `test_browser_cli_consistency.js`, regenerates all Markdown summary tables (`g3_tables.md`), writes `MANIFEST_SHA256.txt`, and builds both `terrabeest_g3_v3_complete.zip` and `terrabeest_g3_package.tar.gz`.
- `terrabeest_g3_sim.html` — Standalone self-contained interactive 3D browser simulator.
- `terrabeest_g3_schematic.svg` — 4-panel Generation 3 technical engineering schematic and energy-flow diagram.
- `terrabeest_g3_dossier.md` — Complete Generation 3 Engineering Dossier.
- `MANIFEST_SHA256.txt` — SHA-256 cryptographic checksums and exact byte counts for every file in the package.

## Deterministic One-Command Reproduction
Requires Node.js >= 18 and Python >= 3.10 (standard library only):

```bash
cd terrabeest_g3
python3 build_g3_package.py
```

### Individual Commands
```bash
# 1. Independent Python analytical & ODE verification
python3 g3_analysis.py

# 2. Full automated benchmark, 5-min endurance, holdout, convergence & sensitivity suite
node g3_runner.js

# 3. 6-Step Energy Reduction Waterfall
node g3_waterfall.js

# 4. Verify bit-for-bit consistency between browser HTML simulator and CLI runner
node test_browser_cli_consistency.js

# 5. Verify file integrity checksums
sha256sum -c MANIFEST_SHA256.txt
```
