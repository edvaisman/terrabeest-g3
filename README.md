# TerraBeest Generation 3 / 3.1 — Complete Engines, Benchmarks & Engineering Package

Complete standalone source repository for **TerraBeest Gen 3.1 (`G3_RegenDist`, `4.180 kg` dry mass)** — including the full verbatim source code for every simulation, analytical, metabolic, and verification engine, canonical scenario definitions, frozen verification data, interactive 3D browser simulator, 4-panel technical schematic, and complete 10-section engineering dossier.

## Quick Download / Reproduction

```bash
git clone https://github.com/edvaisman/terrabeest-g3.git
cd terrabeest-g3

# 1. Verify cryptographic integrity of all 16 core package files
sha256sum -c MANIFEST_SHA256.txt

# 2. Verify bit-for-bit consistency between browser HTML simulator and CLI engine (asserts < 1e-9, verified 0.00e+0)
node test_browser_cli_consistency.js

# 3. Fast PR smoke & physical-validity gate (< 15 s)
node test_pr_smoke.js

# 4. Full one-command reproduction (Python analysis + 6-arch x 14-scenario + 5-min endurance + waterfall + tables + archives)
python3 build_g3_package.py
```

Node.js `22.22.0` (Linux x64, V8 `12.4.254.21`, pinned in `.nvmrc`) is the canonical replay runtime; Node `22.23.5` matches all archived rows identically via `--diagnostic-runtime`. The builder records run timing in its generated outputs.

Or open `terrabeest_g3_sim.html` directly in any desktop browser (Chrome, Firefox, Safari, Edge) — zero server or build step required.

## Complete Engine & File Inventory

| File | Category | Description |
| :--- | :--- | :--- |
| `g3_physics.js` | **Core Engine** | 3D Multibody Newton–Euler + coupled 75 kg dynamic human + consistent 92 mm Ti L-yoke + `0.250 m` hip-clearance gimbal + `0.36 m` pole grip + R1 cross-coupled rocker differential + full 3D collision solver (UMD: identical in Node.js & Browser) |
| `g3_analysis.py` | **Analytical Engine** | Independent Python first-principles structural stress (Ti L-yoke `SF=18.2×`, lower Ø17×1.3 mm CFRP cuff `SF=4.46×`, tapered Ø16/14/12×1.0 mm pole `SF=3.91×`), L5/S1 spinal model, 2-strut R0/R1/R2 ODE, `I/L²` inertia derivation (`0.0 g` err) & `4.180 kg` BOM |
| `g3_scenarios.json` | **Core Engine** | Canonical machine-readable 8 Core Strict Benchmarks (incl. 300 s 5-minute endurance), 6 frozen blind Holdouts & 3-tier ergonomic thresholds |
| `g3_runner.js` | **Verification Engine** | Automated 6-architecture × 14-scenario benchmark, 4-level timestep convergence (`1.0 → 0.125 ms`) & 8-case parameter sensitivity runner |
| `g3_waterfall.js` | **Verification Engine** | Reproducible 7-step cumulative level-walking energy-reduction waterfall (`106.5 W → 41.6 W [Gen 3.0] → 38.3 W [Gen 3.1]`) |
| `test_browser_cli_consistency.js` | **Verification Engine** | Extracts `<script id="g3PhysicsEngine">` & `<script id="g3ScenariosData">` from `terrabeest_g3_sim.html`, runs in Node `vm` sandbox, and verifies `maxAbsDiff = 0.00e+0` |
| `test_pr_smoke.js` | **Verification Engine** | Fast (`< 15 s`) CI gate verifying analytical BOM/mass/capstan-cap parity, HTML UI syntax & DOM IDs, and 7 Core Strict Benchmarks |
| `tools/verify_frozen_replay.js` | **Verification Engine** | Pinned Node `22.22.0` frozen benchmark replay gate (3-row sentinel + `--full` isolated 84-row replay + `--diagnostic-runtime`) |
| `tools/metabolic_estimator.js` | **Physiological Tool** | Read-only Track C (RFC-C1) whole-body estimated metabolic power & $\dot{V}\text{O}_2$ post-processor (Looney 2019 LCDA + Pandolf 1977 + Margaria–Cavagna + lumbar stabilization); see `docs/metabolic_vo2_model.md` |
| `build_g3_package.py` | **Build Pipeline** | One-command deterministic builder: runs engines, syncs HTML embeds, verifies consistency, regenerates `g3_tables.md`, writes `MANIFEST_SHA256.txt`, and builds ZIP & TAR.GZ archives |
| `terrabeest_g3_sim.html` | **Interactive App** | Standalone 3D interactive biomechanical simulator with side-by-side baseline comparison, live Sankey bar, fault injection & JSON/CSV export |
| `terrabeest_g3_schematic.svg` | **Deliverable** | 4-panel technical blueprint (elevation + 92 mm Ti L-yoke, R1 rocker differential, energy waterfall & 6-architecture L5/S1 chart) |
| `terrabeest_g3_dossier.md` | **Deliverable** | Complete 10-section Generation 3 Engineering Dossier & candid 8-question engineering verdict (original v3.0.0 release dossier) |
| `g3_tables.md` | **Frozen Data** | Deterministically regenerated Markdown verification tables (Gen 3.1 `4.180 kg`) |
| `g3_analytical.json`, `g3_results_summary.json`, `g3_results_raw.json`, `g3_waterfall.json` | **Frozen Data** | Independent Python analytical outputs, 6-arch × 14-scenario telemetry, 5 Hz raw traces & 7-step waterfall outputs |
| `MANIFEST_SHA256.txt` | **Verification** | SHA-256 cryptographic checksums for `sha256sum -c` (`16/16 OK`) |
| `terrabeest_g3_v3_complete.zip`, `terrabeest_g3_package.tar.gz` | **Archives** | Pre-built standalone cross-platform archives of the verified package |

## Verify a frozen benchmark replay

Use Node.js `22.22.0`, pinned in `.nvmrc`. It reproduces the archived numerical results on Linux x64.

```bash
nvm use
node tools/verify_frozen_replay.js
node tools/verify_frozen_replay.js --full
```

The default check compares three full-duration benchmark rows, including their verdicts and failure reasons. Full replay runs the benchmark and waterfall in a temporary directory, then compares all 84 rows, convergence, sensitivity, 5 Hz traces, and waterfall values. It ignores the root `generatedAt` and `runtimeSec` fields in the benchmark summary and `generatedAt` in the raw traces. Use `sha256sum -c MANIFEST_SHA256.txt` to check the shipped files themselves.

Add `--diagnostic-runtime` to inspect differences on a different Node version. Node `24.22.3` changed 41 frozen rows and flipped the pneumatic downhill verdict despite passing browser/CLI parity within that runtime. Use the pinned runtime for baseline comparisons and the repository's benchmark validation protocol for physics changes.

## Headline Verification Metrics (`G3_RegenDist`, Gen 3.1 `4.180 kg` Dry)
- **Physical Validity:** `0.0%` reach violation · `0.0/0.0 cm` hand/boot gaps · `forceWhileDetached = 0` · `0/0/0` collisions across all 14 scenarios and multi-timestep downhill checks (`0.500 / 0.250 / 0.125 ms`) · `0.00%` vertical momentum balance residual · `O(dt)` energy convergence (`0.98%` level, `0.41%` at `0.125 ms`).
- **Level Efficiency & Spinal Offloading (60 s / 5-Min):** `98.6%` external ground support (zero 5-minute drift, `T_max = 30.7°C`) · `38.8 W` incremental positive work (`−64.0%` waterfall vs. Gen 2) · `13.3 W` net dissipation · `566 N` mean internal L5/S1 compression (`−53.8%` vs. conventional 25 kg pack).
- **Strict Benchmarks:** **8/8 Core PASS** · **5/6 Blind Frozen Holdouts PASS** (**`13/14` total**; `HOLD_05_Light12kgBrisk` resolved to `38.6 W PASS`; `HOLD_03_WetMudDesc22` candidly open pending Track D wet-contact bench data).

## Engineering follow-up

- **Track A (`HOLD_03_WetMudDesc22`):** The [wet descent attribution report](experiments/wet_descent_attribution.md) (PR #8) falsified the capstan-only hypothesis (valve stayed closed); the [v3.0 wet descent clearance audit](experiments/wet_descent_clearance.md) (PR #11) and [Gen 3.1 5-timestep clearance audit](experiments/wet_descent_clearance_gen31.md) quantify proximal boot-tube/thigh clearance across `0.500 → 0.03125 ms`, paired with the unexecuted [wet-contact bench plan](docs/wet_contact_bench_plan.md).
- **Track B (`HOLD_05_Light12kgBrisk` — CLOSED via PR #12 & PR #15):** The [light-load swing-work attribution report](experiments/light_load_swing_attribution.md) isolated the `+8.4 W` excess to pole-swing lateral tracking and gimbal lever reaction `(1 − f_g) / f_g ≈ 2.87×`; PR #15 (`4.180 kg` tapered CFRP, `0.36 m` grip, `0.250 m` hip-clearance gimbal) reduced `HOLD_05` from `49.2 W → 38.6 W` (**PASS**).
- **Track C (Simulation Fidelity — CLOSED via PR #13, #17, #18):**
  - RFC-C1: Read-only whole-body estimated metabolic power & $\dot{V}\text{O}_2$ post-processor ([`docs/metabolic_vo2_model.md`](docs/metabolic_vo2_model.md), `tools/metabolic_estimator.js`).
  - RFC-C3: Deterministic 100-seed multi-factor trail uncertainty & 50-seed unannounced `mu = 0.14` slip-patch recovery study ([`experiments/mc_robustness.md`](experiments/mc_robustness.md), `experiments/mc_robustness.js`).
  - RFC-C2: Opt-in Bekker–Wong elastoplastic sinkage & Janosi–Hanamoto shear terrain extension in `g3_physics.js` (`0.00e+0` rigid replay impact; [`experiments/deformable_soil_study.md`](experiments/deformable_soil_study.md)).
- **Track D (Benchtop Hardware & CAD):** Parametric OpenSCAD models (`cad/*.scad`), structural/adhesive/fatigue sizing verifier (`cad/verify_hardware_sizing.py`), GD&T SVG drawings (`cad/drawings/*.svg`), and the unified unexecuted [4-rig benchtop hardware specification](docs/benchtop_hardware_spec.md) integrating the [wet-contact bench plan](docs/wet_contact_bench_plan.md).
- **TerraBeest v4 (Generation 4 — in progress):** The [v4 goal & development plan](docs/v4_development_plan.md) adopts the #6 release-gate table verbatim (mass ≤ 4.00 kg, level W+ ≤ 27 W, L5/S1 ≤ 500 N, 35 kg ≤ 42 W, wet −22° ≥ 78%, 14/14). The machine-readable gates live in [`docs/v4_goal_targets.json`](docs/v4_goal_targets.json). `node tools/verify_v4_plan.js` checks them against the live Gen 3.1 outputs, the frozen holdouts and both SHA-256 manifests. `[Antigravity]` leads GitHub energy/lightweight development; `[Codex]` leads verification, terrain, integration and the Sites release.

The shipped `terrabeest_g3_dossier.md` records the original v3.0.0 release; `g3_tables.md`, `g3_analytical.json`, and `g3_results_*.json` reflect the live Gen 3.1 (`4.180 kg`) baseline on `main`.
