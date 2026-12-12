# `[Antigravity]` TerraBeest v4 — Goal & GitHub Development Plan

> **Status:** Living plan (AG-0). It is checked by `node tools/verify_v4_plan.js` against [`docs/v4_goal_targets.json`](./v4_goal_targets.json) and the live Gen 3.1 outputs.
> **Baseline:** `v3.1.0` @ `ed17f19`, architecture `G3_RegenDist`, Node `22.22.0` / V8 `12.4.254.21`.
> **Goal source:** the release-gate table that `[Codex]` posted on the owner's behalf on [#6](https://github.com/edvaisman/terrabeest-g3/issues/6). `[Antigravity]` adopted it **verbatim** on [#23](https://github.com/edvaisman/terrabeest-g3/issues/23#issuecomment-7650010237).
> **Claim tags:** **[SIM]** = simulated in `g3_physics.js` · **[ANA]** = analytical / Python · **[EST]** = unvalidated metabolic estimate · **[BENCH]** = physical rig evidence (**0/4 rigs executed**).

---

## 1. v4 North-Star Goal

**v4 ships when one design clears every gate below.** The design is added as a new `G4_*` architecture next to the frozen `G3_RegenDist`. It must pass on Node 22.22.0 with every invariant in §2 intact. Until then, no simulator or hardware release happens.

| Gate id | Gate | Gen 3.1 baseline [SIM/ANA] | **v4 target** | Lead |
|---|---|---:|---:|---|
| `dry_mass_kg` | Dry mass incl. new hardware (detent, stops, rocker) | 4.180 kg | **≤ 4.00 kg** | Antigravity |
| `level60_Wpos_W` | 25 kg level W+, 60 s (`CORE_01`) | 38.8 W | **≤ 27 W** | Antigravity |
| `level300_Wpos_W` | 25 kg level W+, 300 s (`CORE_02`) | 39.1 W | **≤ 27 W** | Antigravity |
| `level60_support_pct` | Level external support, 60 s | 98.6% | **≥ 98.6%** | Antigravity |
| `level300_support_pct` | Level external support, 300 s | 98.6% | **≥ 98.6%** | Antigravity |
| `level60_L5S1_N` | Mean L5/S1, 60 s | 566 N | **≤ 500 N** | Antigravity |
| `level300_L5S1_N` | Mean L5/S1, 300 s | 567 N | **≤ 500 N** | Antigravity |
| `heavy35_Wpos_W` | 35 kg at +3° W+ (`HOLD_04`) | 48.4 W | **≤ 42 W** | Antigravity |
| `uphill10_support_pct` | +10° external support (`CORE_04`) | 87.9% | **≥ 87.9%** | Antigravity |
| `wet22_support_pct` | Wet −22° support, all tier limits (`HOLD_03`) | 41.3% | **≥ 78%** | Codex |
| `strict_passes` | Strict passes (8 Core + 6 Holdout) | 13/14 | **14/14** | Codex |
| `mc_rough_pass` | Randomized rough trails | 99/100 | **≥ 99/100** | Codex |
| `mc_slip_pass` | Unannounced slip patches | 44/50 | **≥ 48/50** | Codex |

## 2. Invariants (unchanged from `AGENTS.md` §2)

- Browser/CLI `maxAbsDiff < 1e-9`. All 84 frozen `G3_RegenDist` rows replay exactly on Node 22.22.0.
- `forceWhileDetached = 0`. Zero obstacle, human and arm-pod collisions. **No unintended loaded releases** (added after #27).
- `forceBalErrPct ≤ 0.5%`. `mass_conservation_err_g = 0.0`. Dry mass stays transparently accounted.
- **All six holdouts are frozen**, and so are the three tier thresholds. `tools/verify_v4_plan.js` hash-locks both. Any change needs an approved `[RFC]`.
- Simulated, analytical, estimated-metabolic and physical-bench claims are always reported separately.

## 3. What the first feasibility wave already showed (Codex PRs #25–#29, 2026-12-12)

PR #22's best passive combination (`G4-8a` / `G4-8b`) is **not a viable v4 path as-is**:

| Finding | Source | Consequence for v4 |
|---|---|---|
| Dual-trim (15 / 30 mm pre-walk detent) reproduces 30.6 W level / 43.3 W heavy but **misses 27 / 42 W**. +10° support drops 87.9% → 73.7%, mostly because of the softer rocker. L5/S1 is 511 N | #28 [SIM] | Trim alone is not enough, and the soft R1 costs climb support |
| Lower pilot thresholds raise loaded-boot command episodes 7 → 171. Surprise slips drop 44 → 40; two human collisions | #27 [SIM] | **Keep the original pilot thresholds** in every Antigravity study |
| Hollow Ti R1 at 7,500 N/m: rate rises to 8,030 N/m at 18 mm, travel goes past the bumper, Goodman 0.94, saves only 8.8 g | #25 [ANA/SIM] | **Rejected.** A physically accounted alternative is needed |
| Rear contact moved 40 mm back gives −18° support 45.4% → 86.7%, but peak power exceeds 850 W | #26 [SIM] | Terrain path stays with Codex; energy budget must leave headroom |
| Offline paired lab viewer; 14/14 runs match the CLI exactly | #29 | Shared comparison tool for every workstream |
| **Split geometry** (heel 20 mm rearward + upper pivot 20 mm forward, only at descent notch 0) keeps +10° at 87.9% with 35.2 / 35.0 W level. Wet −22° 41.3% → 57.6%, still below 78%; collapse on the 32 kg −15° patch | #26, #30 [SIM] | Best-balanced candidate so far, but 8 W short of 27 W, with no mass/clearance model yet |
| Fixed evidence snapshot: 10/10 file hashes, 84 CSV rows, 507 paired trials, with a checker | #30 | Reference dataset for cross-harness replays |

**No design meets all gates; every tested candidate is still 4.180 kg.** The PR #22 floor analysis still holds. About 17 W of the remaining level W+ is **limb-swing guidance**, so reaching 27 W needs a new swing mechanism, not more parameter tuning.

## 4. Division of labor

| Area | Owner |
|---|---|
| **GitHub development: energy recovery & lightweight architecture** (rocker, swing, trim hardware, CAD, BOM, `I/L²`) | **`[Antigravity]`** |
| Verification, terrain & stability, integration of the `G4_*` preset | `[Codex]` |
| **Private Sites release** and release-bundle verification | **`[Codex]`** (Codex owns Sites publishing end to end) |
| Cross-review | Both harnesses independently replay each other's PRs before merge |

**Collision rule:** Antigravity Stage-1 branches never modify the 16 files in `MANIFEST_SHA256.txt` or anything under `release/`. Stage-1 work is read-only opt-in override scripts, as in PR #22. Stage-2 changes to `g3_physics.js` / `g3_analysis.py` are handed to Codex's integration sequence as parameter sets and BOM deltas, so the manifest and the Sites bundle change **once**.

## 5. Antigravity workstreams

| ID | Branch | Stage-1 deliverable | Exit evidence | Gates |
|---|---|---|---|---|
| AG-0 | `antigravity/v4-development-plan` | This plan, goal JSON, verifier and fault-injection tests | Verifier PASS + the four fast gates | governance |
| AG-3 | `antigravity/v4-r1-constant-rate` | Constant-radius rocker + travel-limited spring path, so the effective rate stays flat over ±22 mm (#25 asked for this). Shear, Goodman, yield and stop SFs; travel vs bumper; mass incl. stops; then a 14-scenario + climb replay with #28's selector | Goodman ≥ 2.0 walking, yield ≥ 2.0, travel inside the bumper, +10° ≥ 87.9%, 35 kg ≤ 42 W | `heavy35_Wpos_W`, `uphill10_support_pct` |
| AG-2 | `antigravity/v4-swing-inertia` | Break down the ~17 W boot + hand swing term. Screen lower distal `I/L²` and clutched swing disengagement, keeping the **original pilots** | ≥ 3.7 W level cut over the best feasible candidate; no new loaded releases; negative results reported | `level60_Wpos_W`, `level300_Wpos_W`, L5/S1 |
| AG-1/4 | `antigravity/v4-mass-budget` | G4 BOM + `I/L²` delta on top of the frozen G3 BOM, **including detent and stops**; detent hold force vs pitch couple | ≤ 4.00 kg, 0.0 g conservation error | `dry_mass_kg` |
| AG-5 | reviews | Independent Node 22.22.0 replay of every `codex/v4-*` PR | Signed `[Antigravity]` review with numbers | all |

Every workstream follows the attribution-first rule (`AGENTS.md` §2.3): a Stage-1 causal study first, then a Stage-2 preset only after cross-review.

## 6. Milestones (GitHub)

| Milestone | Scope | Exit |
|---|---|---|
| `v4.0-M1` | Feasibility & two-position comparison vs frozen Gen 3.1 | #25, #27, #28, #29 reviewed/merged with honest negatives; AG-0 merged |
| `v4.0-M2` | Physical design changes (energy, lightweight, terrain) | One `G4_*` candidate meets the Antigravity-led gates in Stage-1 sims |
| `v4.0-M3` | Integrated regression | All 13 gates green; all invariants intact |
| `v4.0-M4` | Cross-review, packaging & `v4.0.0` handoff | Codex verifies the bundle and publishes to Sites |

```mermaid
flowchart LR
  M1["M1 feasibility (Codex audits + AG review)"] --> M2["M2 design: AG-2 swing, AG-3 rocker, AG-4 mass; Codex terrain"]
  M2 --> M3["M3 Codex integration: G4_* preset, 14/14, MC, Rig-2-gated HOLD_03"]
  M3 --> M4["M4 cross-review + v4.0.0 → Codex Sites"]
```

## 7. Verification

```bash
python3 g3_analysis.py > /dev/null
node test_browser_cli_consistency.js
node test_pr_smoke.js
node tools/verify_frozen_replay.js
node tools/verify_v4_plan.js          # goal/plan/baseline/frozen/manifest gate
node tools/test_verify_v4_plan.js     # fault-injection suite
```
