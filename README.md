# TerraBeest Generation 3 (v3) — Complete Engines, Benchmarks & Engineering Package

Complete standalone source repository for **TerraBeest Generation 3 (`G3_RegenDist`, `4.48 kg` dry mass)** — including the full verbatim source code for every simulation, analytical, and verification engine, canonical scenario definitions, frozen verification data, interactive 3D browser simulator, 4-panel technical schematic, and complete 10-section engineering dossier.

## Quick Download / Reproduction

```bash
git clone https://github.com/edvaisman/terrabeest-g3.git
cd terrabeest-g3

# 1. Verify cryptographic integrity of all 16 core package files
sha256sum -c MANIFEST_SHA256.txt

# 2. Verify bit-for-bit consistency between browser HTML simulator and CLI engine (asserts < 1e-9, verified 0.00e+0)
node test_browser_cli_consistency.js

# 3. Full one-command reproduction (Python analysis + 6-arch x 14-scenario + 5-min endurance + waterfall + tables + archives)
python3 build_g3_package.py
```

Node.js `22.22.0` reproduced the frozen benchmark values on Linux x64. The builder records run timing in its generated outputs.

Or open `terrabeest_g3_sim.html` directly in any desktop browser (Chrome, Firefox, Safari, Edge) — zero server or build step required.

## Complete Engine & File Inventory

| File | Category | Description |
| :--- | :--- | :--- |
| `g3_physics.js` | **Core Engine** | 3D Multibody Newton–Euler + coupled 75 kg dynamic human + consistent 92 mm Ti L-yoke + R1 cross-coupled rocker differential + full 3D collision solver (UMD: identical in Node.js & Browser) |
| `g3_analysis.py` | **Analytical Engine** | Independent Python first-principles structural stress (Ti L-yoke + reinforced Ø17×1.4 mm CFRP), L5/S1 spinal model, 2-strut R0/R1/R2 regenerative ODE, `I/L²` inertia derivation & 4.48 kg BOM |
| `g3_scenarios.json` | **Core Engine** | Canonical machine-readable 8 Core Strict Benchmarks (incl. 300 s 5-minute endurance), 6 frozen blind Holdouts & 3-tier ergonomic thresholds |
| `g3_runner.js` | **Verification Engine** | Automated 6-architecture × 14-scenario benchmark, 4-level timestep convergence (`1.0 → 0.125 ms`) & 8-case parameter sensitivity runner |
| `g3_waterfall.js` | **Verification Engine** | Reproducible 6-step cumulative level-walking energy-reduction waterfall (`106.5 W → 40.8 W`) |
| `test_browser_cli_consistency.js` | **Verification Engine** | Extracts `<script id="g3PhysicsEngine">` & `<script id="g3ScenariosData">` from `terrabeest_g3_sim.html`, runs in Node `vm` sandbox, and verifies `maxAbsDiff = 0.00e+0` |
| `build_g3_package.py` | **Build Pipeline** | One-command deterministic builder: runs engines, syncs HTML embeds, verifies consistency, regenerates `g3_tables.md`, writes `MANIFEST_SHA256.txt`, and builds ZIP & TAR.GZ archives |
| `terrabeest_g3_sim.html` | **Interactive App** | Standalone 3D interactive biomechanical simulator with side-by-side baseline comparison, live Sankey bar, fault injection & JSON/CSV export |
| `terrabeest_g3_schematic.svg` | **Deliverable** | 4-panel technical blueprint (elevation + 92 mm Ti L-yoke, R1 rocker differential, energy waterfall & 6-architecture L5/S1 chart) |
| `terrabeest_g3_dossier.md` | **Deliverable** | Complete 10-section Generation 3 Engineering Dossier & candid 8-question engineering verdict |
| `g3_tables.md` | **Frozen Data** | Deterministically regenerated Markdown verification tables |
| `g3_analytical.json` | **Frozen Data** | Independent Python analytical, structural stress, ODE & BOM outputs |
| `g3_results_summary.json` | **Frozen Data** | Complete canonical 6-architecture × 14-scenario, convergence & sensitivity dataset |
| `g3_results_raw.json` | **Frozen Data** | Frozen 5 Hz time-series telemetry traces across scenarios |
| `g3_waterfall.json` | **Frozen Data** | Frozen 6-step cumulative energy-reduction waterfall outputs |
| `MANIFEST_SHA256.txt` | **Verification** | SHA-256 cryptographic checksums for `sha256sum -c` |
| `terrabeest_g3_v3_complete.zip` | **Archive** | Pre-built standalone cross-platform ZIP archive of all 17 package files |
| `terrabeest_g3_package.tar.gz` | **Archive** | Pre-built standalone TAR.GZ archive of all 17 package files |

## Verify a frozen benchmark replay

Use Node.js `22.22.0`, pinned in `.nvmrc`. It reproduced the frozen numerical results on Linux x64.

```bash
nvm use
node tools/verify_frozen_replay.js
node tools/verify_frozen_replay.js --full
```

The default check compares three full-duration benchmark rows, including their verdicts and failure reasons. Full replay runs the benchmark and waterfall in a temporary directory, then compares all 84 rows, convergence, sensitivity, 5 Hz traces, and waterfall values. It ignores the root `generatedAt` and `runtimeSec` fields in the benchmark summary and `generatedAt` in the raw traces. Use `sha256sum -c MANIFEST_SHA256.txt` to check the shipped files themselves.

Add `--diagnostic-runtime` to inspect differences on a different Node version. Node `24.22.3` changed 41 frozen rows and flipped the pneumatic downhill verdict despite passing browser/CLI parity within that runtime. Use the pinned runtime for baseline comparisons and the repository's benchmark validation protocol for physics changes.

## Headline Verification Metrics (`G3_RegenDist`, `4.48 kg` Dry)
- **Physical Validity:** `0.0%` reach violation · `0.0/0.0 cm` hand/boot gaps · `forceWhileDetached = 0` · `0/0/0` collisions · `0.00%` vertical momentum balance residual · `O(dt)` energy convergence (`4.44% → 0.62%`).
- **Level Efficiency & Spinal Offloading (60 s / 5-Min):** `99.1–99.3%` external ground support (zero 5-minute drift, `T_max = 31.7°C`) · `40.8 W` incremental positive work (`−61.7%` vs. Gen 2) · `13.4 W` net dissipation (`−73.1%`) · `584 N` mean internal L5/S1 compression (`−52.4%` vs. conventional 25 kg pack).
- **Strict Benchmarks:** **8/8 Core PASS** · **4/6 Blind Frozen Holdouts PASS** (`12/14` total; candid failure diagnostics on `HOLD_03_WetMudDesc22` and `HOLD_05_Light12kgBrisk`).

## Engineering follow-up

- **Track A (`HOLD_03_WetMudDesc22`):** The [wet descent attribution report](experiments/wet_descent_attribution.md) found that the valve stays closed in the frozen failure and that a capstan friction change alone fails to restore support; the [wet descent clearance audit](experiments/wet_descent_clearance.md) and [wet-contact bench plan](docs/wet_contact_bench_plan.md) bound the boot-tube/thigh clearance trade-off and specify matched-contamination hardware tests.
- **Track B (`HOLD_05_Light12kgBrisk`):** The [light-load swing-work attribution report](experiments/light_load_swing_attribution.md) isolates the `+8.4 W` brisk light-load excess to pole-swing lateral tracking and sternum-gimbal lever reaction `(1 − f_g) / f_g ≈ 2.87×`, verified across a 5-rung timestep ladder (`1.0 → 0.0625 ms`).

The shipped dossier and verification tables record the original G3 release.
