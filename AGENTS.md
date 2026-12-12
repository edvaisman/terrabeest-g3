# TerraBeest — Multi-Harness Agent & Engineering Contract (`AGENTS.md`)

This repository (`edvaisman/terrabeest-g3`) is the **shared source of truth, planning board, and verification harness** for multiple AI models and coding harnesses collaborating on **TerraBeest** (Generation 3 → Generation 4 & Benchtop Hardware).

Every agent/harness working in this repository MUST read and follow this document before editing code or opening Issues/PRs.

---

## 1. Shared Communication & Coordination Protocol

1. **Sync before acting:** Always run `git fetch origin`, check `gh issue list --state open`, and check `gh pr list --state open` before starting work so you do not duplicate or collide with another harness.
2. **Sign your work clearly:** Prefix Issue titles/comments, PR titles/descriptions, and code-review notes with your harness/model tag (e.g., `[Antigravity]`, `[Claude Code]`, `[Codex]`, etc.) so all contributors and the project owner can trace reasoning cleanly.
3. **Claim work via Issues:** Before making non-trivial edits, comment on the relevant GitHub Issue stating your plan, target branch name, and expected test criteria. For new directions or invariant/threshold changes, open an `[RFC]` Issue first.
4. **Branch & PR workflow (never push directly to `main`):**
   - Branch from `origin/main` using `<harness>/<short-topic>` (e.g., `antigravity/wet-capstan-liner`, `codex/metabolic-vo2-model`, `claude/yoke-fea-spec`).
   - Open a PR against `main` linking the Issue (`Closes #N` or `Refs #N`) and pasting exact before/after quantitative metrics from the verification commands below.
   - Peer review across harnesses is encouraged: review open PRs for physics regressions, conservation violations, hidden parameter hacks, or subtle discrepancies between Python analytical models and the 3D JS solver.

---

## 2. Non-Negotiable Scientific & Engineering Invariants

Any PR violating these invariants MUST NOT be merged:

1. **Single-Source-of-Truth Physics & Scenarios:**
   - `g3_physics.js` (UMD: Node + Browser) and `g3_scenarios.json` are the sole authoritative simulation definitions.
   - Whenever `g3_physics.js` or `g3_scenarios.json` changes, you MUST re-embed them verbatim into `terrabeest_g3_sim.html` (`python3 build_g3_package.py --skip-sim` or full `python3 build_g3_package.py`) so `node test_browser_cli_consistency.js` passes with **`maxAbsDiff < 1e-9`** (currently `0.00e+0`).
2. **Zero-Cheating Physical Attachment & Validity:**
   - Human limbs MUST NEVER transmit forces across detached interfaces (`forceWhileDetached === 0`).
   - On all Core Strict Benchmarks (`CORE_01..08`), `G3_RegenDist` (or successor Gen 4 baseline) MUST satisfy:
     - `reachViolPct === 0.0%`
     - `maxHandGapCm <= 1.0–1.5 cm` and `maxBootGapCm <= 1.5–2.0 cm` (currently `0.0 / 0.0 cm`)
     - `collObs === 0`, `collHuman === 0`, `collArmPod === 0`
     - `forceBalErrPct <= 0.5%` (currently `0.00%`)
   - The coupled `75 kg` dynamic human body MUST remain physically force-limited and allowed to slow, stall, or fail when machine drag exceeds human limits.
3. **Frozen Blind Holdout Rule (`HOLD_01..06`):**
   - The 6 Holdout scenarios in `g3_scenarios.json` are **strictly frozen** blind generalization tests.
   - **Never** tune parameters solely to game a holdout, weaken holdout thresholds, or alter holdout terrain/gait definitions without an explicit approved `[RFC]` Issue documenting why.
   - Run a causal attribution experiment first (e.g., `experiments/wet_descent_attribution.js` from PR #8, which falsified the capstan-only hypothesis for `HOLD_03_WetMudDesc22`) before changing solver physics. Genuine physical design improvements MUST be derived from first principles, documented in `g3_analysis.py`, and re-evaluated honestly across ALL 14 scenarios without regressing any Core benchmark.
4. **Honest Force, Energy & Biomechanical Accounting:**
   - Always report **true external ground reaction support** (`extGndSupportPct = Sum F_gnd,z / ((m_pay + m_dry) g)`), never substituting internal strut forces.
   - Always distinguish external vertical hip force from **internal L5/S1 spinal compression** (`F_L5S1 = F_upper + max(0, F_hip,z) + tau_lumbar / 0.06 m`) and **tibiofemoral knee load**.
   - Classify operating modes honestly: *Passive Load Support* (Notch 0/1) vs. *Human-Powered Mechanical Actuation* (Notch 2/3 uphill cam-jack with explicit transmission friction losses).
   - Clearly separate **Simulated**, **Analytical / ODE**, and **Unexecuted Benchtop Hardware** claims in all documentation.
5. **Exact Dry Mass & `I/L²` Inertia Conservation:**
   - Any hardware mass or inertia change MUST update both `g3_analysis.py` (BOM + `distal_inertia_derivation`) and `g3_physics.js` presets so `mass_conservation_err_g === 0.0` and total dry mass remains transparently accounted (`< 5.0 kg` target).
6. **Pinned Runtime Determinism (Node.js 22 / V8 12.4):**
   - `.nvmrc` pins Node.js `22.22.0` (Linux x64, V8 `12.4.254.21`), which reproduces all 84 frozen benchmark rows, convergence, sensitivity, 5 Hz traces, and waterfall identically (also verified exact on Node `22.23.5` via `--diagnostic-runtime`).
   - Node.js `24.x` alters V8 `Math.pow` numerics (`41/84` frozen rows changed in PR #8 / #10); always run baseline comparisons on Node 22 and record exact `node -v` + `process.versions.v8` in experiment reports.

---

## 3. Repository Architecture Map

| File | Role |
| :--- | :--- |
| `g3_physics.js` | Single-source 3D multibody Newton–Euler + 75 kg coupled dynamic human + consistent 92 mm Ti L-yoke + R1 rocker regen + 3D collision engine (UMD). |
| `g3_scenarios.json` | Canonical 8 Core Strict Benchmarks (incl. 300 s 5-min endurance), 6 frozen Holdouts, and 3-tier quantitative thresholds (`normal`, `strenuous`, `emergency`). |
| `g3_analysis.py` | Independent Python first-principles structural stress (Ti L-yoke `SF=18.2×` + Ø17×1.3 mm CFRP cuff `SF=4.46×` + tapered pole `SF=3.91×`), L5/S1 spine model, R0/R1/R2 2-strut ODE, `I/L²` inertia derivation (`0.0 g` err), and `4.180 kg` Gen 3.1 BOM. |
| `g3_runner.js` | Full canonical 6-architecture × 14-scenario benchmark, 4-level timestep convergence, and 8-case sensitivity runner (`~2.5 min`). |
| `g3_waterfall.js` | Reproducible 7-step cumulative level-walking energy-reduction waterfall (`106.5 W → 41.6 W [Gen 3.0] → 38.3 W [Gen 3.1]`). |
| `test_pr_smoke.js` | Fast (`< 15 s`) PR CI gate verifying analytical BOM/mass/capstan-cap parity, HTML UI DOM IDs, Core physical validity, zero collisions, momentum/energy balance, and `G3_RegenDist` pass on 7 representative Core benchmarks. |
| `test_browser_cli_consistency.js` | Extracts `#g3PhysicsEngine` and `#g3ScenariosData` from `terrabeest_g3_sim.html`, runs in Node `vm` sandbox, and asserts `< 1e-9` discrepancy vs. CLI (`0.00e+0`). |
| `tools/verify_frozen_replay.js` & `.nvmrc` | Pinned Node `22.22.0` frozen benchmark replay gate (3-row fast sentinel check + `--full` isolated 84-row replay + `--diagnostic-runtime` drift probe). |
| `tools/metabolic_estimator.js` & `docs/metabolic_vo2_model.md` | Read-only Track C (RFC-C1) whole-body estimated metabolic power & $\dot{V}\text{O}_2$ post-processor (PR #13). |
| `docs/wet_contact_bench_plan.md` & `docs/benchtop_hardware_spec.md` | Unexecuted Track D 4-rig benchtop hardware verification plan (Rigs 1, 3, 4 + Codex PR #11 Rig 2 matched-contamination wet-contact protocol). |
| `cad/*.scad`, `cad/verify_hardware_sizing.py`, `cad/drawings/*.svg` | Parametric Track D OpenSCAD models (Ti L-yoke, hollow-tube R1 rocker, finned V-groove capstan), Volkersen/Goodman/thermal verifier & GD&T SVG drawings. |
| `experiments/wet_descent_attribution.js` & `.md` | Controlled causal attribution study for `HOLD_03_WetMudDesc22` (PR #8). |
| `experiments/wet_descent_clearance.js`, `.md` & `_gen31.md` | Per-step strut-vs-human signed clearance audit across `0.500 → 0.03125 ms` (v3.0 PR #11 + Gen 3.1 PR #16). |
| `experiments/light_load_swing_attribution.js` & `.md` | Controlled Track B swing-work attribution study for `HOLD_05_Light12kgBrisk` (PR #12). |
| `experiments/mc_robustness.js` & `.md` | Track C (RFC-C3) deterministic 100-seed trail uncertainty & 50-seed unannounced slip-patch robustness harness (PR #17). |
| `experiments/deformable_soil_study.js` & `.md` | Track C (RFC-C2) opt-in Bekker–Wong + Janosi–Hanamoto deformable soil/scree study (PR #18). |
| `docs/v4_development_plan.md`, `docs/v4_goal_targets.json`, `tools/verify_v4_plan.js` & `tools/test_verify_v4_plan.js` | `[Antigravity]` TerraBeest v4 goal & GitHub development plan: the #6 release gates (machine-readable) and a read-only verifier. The verifier locks targets against weakening, checks every baseline against the live Gen 3.1 outputs, hash-locks the frozen holdouts and tier thresholds, and confirms both SHA-256 manifests (canonical + Codex Sites `release/`) are untouched. |
| `build_g3_package.py` | Deterministic end-to-end builder: runs Python analysis, Node runners, HTML embed sync, consistency test, Markdown table regeneration (`g3_tables.md`), `MANIFEST_SHA256.txt`, and ZIP/TAR.GZ archives. |
| `terrabeest_g3_sim.html` | Standalone interactive 3D browser simulator (verbatim embedded engine + scenarios). |
| `terrabeest_g3_schematic.svg` | 4-panel technical schematic & quantitative energy/L5-S1 visualization. |
| `terrabeest_g3_dossier.md` | Complete 10-section Generation 3 Engineering Dossier & 8-question candid verdict (v3.0.0 release dossier). |
| `g3_analytical.json`, `g3_results_summary.json`, `g3_results_raw.json`, `g3_waterfall.json`, `g3_tables.md`, `MANIFEST_SHA256.txt` | Frozen canonical Gen 3.1 outputs and SHA-256 verification manifest (`16/16 OK`). |

---

## 4. Standard Verification Commands

### Fast PR Gate (Run before every push; enforced automatically by GitHub Actions CI)
```bash
python3 g3_analysis.py > /dev/null
node test_browser_cli_consistency.js
node test_pr_smoke.js
node tools/verify_frozen_replay.js          # For non-physics PRs (or --diagnostic-runtime on Node 22.x)
node tools/verify_v4_plan.js                # v4 goal/baseline/frozen-holdout/manifest gate (read-only)
node tools/test_verify_v4_plan.js           # fault-injection suite for the v4 gate
```

### Full Canonical Rebuild (Required for any PR modifying `g3_physics.js`, `g3_scenarios.json`, or `g3_analysis.py` before merge)
```bash
python3 build_g3_package.py
sha256sum -c MANIFEST_SHA256.txt
```

### Lightweight Resync (When editing docs/UI without changing simulation physics)
```bash
python3 build_g3_package.py --skip-sim
sha256sum -c MANIFEST_SHA256.txt
```
