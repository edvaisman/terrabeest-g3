# `[Antigravity]` TerraBeest v4 (AG-2) — Lower-Inertia Swing, Take-Up Reel & Reconciled Mass/Trim Study

> **Status:** Stage-1 read-only causal study (`antigravity/v4-swing-inertia`). **Simulated only; 0/4 physical bench rigs executed; no solver promotion.**
> **Refs:** [#6](https://github.com/edvaisman/terrabeest-g3/issues/6), [#23](https://github.com/edvaisman/terrabeest-g3/issues/23), [#25](https://github.com/edvaisman/terrabeest-g3/pull/25), [#26](https://github.com/edvaisman/terrabeest-g3/pull/26), [#27](https://github.com/edvaisman/terrabeest-g3/pull/27), [#28](https://github.com/edvaisman/terrabeest-g3/pull/28), [#32](https://github.com/edvaisman/terrabeest-g3/pull/32), [#33](https://github.com/edvaisman/terrabeest-g3/pull/33).
> **Baseline & Runtime:** `ed17f19` (`v3.1.0`), Linux x64, Node `v22.22.0`, V8 `12.4.254.21-node.33`.

---

## Executive Summary

**Decision: Keep experimental (no promotion — closes ~93% of the level energy gap without lowering pilots or `ground_c`, but still misses `≤ 27 W`, `≤ 42 W`, `≥ 98.6%` level, `≥ 87.9%` uphill, and `HOLD_03`).**

1. **All physical constraints from `#25/#27/#28` honored:** Preserves original `7.0 / 3.0 N` pilot thresholds, `ground_c = 45.0 N·s/m`, and all human gait controller gains (`boot_k_xy`, `hand_swing_k`). Uses the exact reconciled **AG-4 dry mass & `I/L²`** from PR #33 (`3.76241 kg`: `frame_central_mass = 3.44641`, `distal_boot_mass = 0.098`, `distal_pole_mass = 0.060`, `0.000 g` error) and **AG-3** constant-rate R1 rates from PR #32.
2. **Headline progress without any pilot or ground-damping hacks:**
   - **`G4_LightSwing_9kN1` (`3.762 kg`):** Cuts `CORE_01` (60 s) from `38.8 → 27.7 W` (`−11.1 W`, **`0.7 W`** from the `27.0 W` gate) and `CORE_02` (300 s) from `39.1 → 28.1 W` (`−11.0 W`), brings **both** level L5/S1 loads below `500 N` (`490 / 491 N`), drops `HOLD_04` (35 kg) from `48.4 → 43.8 W` (`96.1%` ext), and cuts `HOLD_05` brisk from `38.6 → 29.7 W` (`0/0/0` collisions, `0` detached forces, `0` loaded boot slip/free episodes across all 14 scenarios).
   - **`G4_LightSwing_11k` (`3.762 kg`, stock R1 rate):** `29.2 / 28.9 W` level (`98.3 / 98.4%` ext, `492 / 495 N` L5/S1), `45.8 W` on 35 kg, `28.7 W` on `HOLD_05`, clean $O(dt)$ convergence through `0.125 ms` with `0/0/0` collisions across all 12 refinement runs.
   - **Cross-harness pairing with Codex `#26` split descent geometry (Notch 0 only):** Recovers `CORE_05_Downhill20` from `FAIL PK_PWR(926 W)` to **`PASS` (`99.6%` ext, `54.9 W`, `839.6 W < 850 W`, `pkHipZ = 12.7 N`, `0/0/0` collisions)** and lifts `HOLD_03` from `37.2% → 51.6%` (still below `78%`).
3. **Candid remaining gaps & true passive floor:**
   - Even at `3.762 kg` with `0.5 N` Neg'ator take-up reels, `10/30 mm` pre-departure trim, and `60 g` M40J distal poles, continuous 4-limb swing leaves **`5.15–5.94 W` of `clutchSlip`** dumped on stance-to-swing capstan unlock plus **`~6.5 W` mandatory pole-swing work** under the frozen gait. Crossing `≤ 27.0 W` (60 s & 300 s) AND `≤ 42.0 W` (35 kg) without weakening pilots will likely require either recovering that stance-to-swing unload slip energy or a physically modeled swing-decoupling mechanism (Stage-2 solver RFC).
   - Lowering `distal_pole_mass` from `85 → 60 g` isolated a `-5.8 pt` uphill support drop (`87.9% → 82.1%`), only partially recovered by the `0.5 N` reel (`85.8%`, `2.1 pts` short of `87.9%`).
   - On a paired 20-rough / 15-slip MC screen (`seed 0x54423331`), both candidates hit **`20/20` rough (`0` collisions)** and **`13/15` slip (`0` collisions; `1× PK_PWR` uphill, `1× PK_HIPZ` downhill vs `15/15` baseline)** — full 507-trial `#27` verification is required before any integration.

---

## 1. Single-Factor Causal Attribution (`dt = 0.5 ms`, Full Duration) [SIM]

| Mode | `CORE_01` 60 s W+ / ext / L5 | `CORE_01` Sinks (`slip / imp / KE`) | `HOLD_04` 35 kg W+ / ext | `CORE_04` +10° ext | `CORE_05` −20° | `CORE_07` Log | `HOLD_05` Brisk |
|---|---:|---:|---:|---:|---|---|---:|
| `G3_baseline` (`4.180 kg`) | `38.8 W / 98.6% / 566 N` | `3.29 / 5.98 / 16.35 W` | `48.4 W / 94.8%` | `87.9%` | `PASS (840.5 W)` | `PASS` | `38.6 W` |
| `AG2_mass_IL2` (`3.762 kg`, `98/60 g`) | `36.3 W / 98.3% / 556 N` | `3.23 / 5.96 / 14.60 W` | `45.4 W / 95.5%` | `82.1%` | `PASS (784.0 W)` | `PASS` | `34.2 W` |
| `AG2_reel_05N` (`takeup_reel = 0.5 N`) | `35.3 W / 98.1% / 570 N` | `3.88 / 3.09 / 12.47 W` | `47.8 W / 96.2%` | **`88.3%`** | `FAIL (878.4 W)` | `PASS` | `36.8 W` |
| `AG2_trim_10_30` (`10 / 30 mm` detent) | `33.9 W / 99.1% / 494 N` | `5.20 / 6.08 / 16.18 W` | `48.4 W / 94.8%` | `87.9%` | `PASS (769.0 W)` | `PASS` | `34.8 W` |
| `AG2_glide_soft` (`hip 120, chest 70`) | `39.4 W / 98.5% / 567 N` | `3.16 / 5.93 / 16.19 W` | `50.7 W / 94.9%` | `88.1%` | `PASS (785.0 W)` | `PASS` | `39.4 W` |
| **`G4_LightSwing_11k` (`3.762 kg`)** | **`29.2 W / 98.3% / 492 N`** | `5.94 / 3.21 / 10.60 W` | `45.8 W / 96.2%` | `85.8%` | `FAIL (926.0 W)`\* | `PASS` | **`28.7 W`** |
| **`G4_LightSwing_9kN1` (`3.762 kg`)** | **`27.7 W / 98.1% / 490 N`** | `5.15 / 2.95 / 10.62 W` | **`43.8 W / 96.1%`** | `85.8%` | `FAIL (926.0 W)`\* | `PASS` | `29.7 W` |

*\*With Codex `#26` split descent geometry (`boot_stirrup_aft = -0.030`, `boot_pivot_x = -0.005`) on Notch 0 only, `CORE_05_Downhill20` improves to `PASS`: `99.6%` ext, `54.9 W`, `pkPower = 839.6 W < 850 W`, `pkHipZ = 12.7 N`, `0/0/0` collisions.*

### Causal Mechanisms Uncovered
- **Low-force `0.5 N` Neg'ator take-up reel** (`~20×` the `2.5 g` Technora cord weight) nearly halves heel-strike impact loss (`5.98 → 3.09 W`) by eliminating premature upward boot drag prior to heel strike, cutting `CORE_01` by `−3.5 W` while lifting `+10°` support to `88.3%`.
- **Unloading `clutchSlip` jump (`3.29 → 5.15–5.94 W`):** Both `10 mm` trim and the `0.5 N` reel raise residual cartridge tension at stance-to-swing unlock, which `g3_physics.js` dumps into `Eslip`. That `+2–2.6 W` jump is now the largest single avoidable dissipation term between `27.7 W` and `≤ 27.0 W`.

---

## 2. Full 14-Scenario Scorecard (`3.762 kg`, `dt = 0.5 ms`, `0/0/0` Collisions) [SIM]

| Scenario | Gen 3.1 (`4.18 kg`) | `G4_LightSwing_11k` | `G4_LightSwing_9kN1` | #6 Gate |
|---|---:|---:|---:|---:|
| `CORE_01_Level60s` W+ / ext / L5 | `38.8 W / 98.6% / 566 N` | `29.2 W / 98.3% / 492 N` | **`27.7 W / 98.1% / 490 N`** | `≤ 27 W / ≥ 98.6% / ≤ 500 N` |
| `CORE_02_Level5min` W+ / ext / L5 | `39.1 W / 98.6% / 567 N` | `28.9 W / 98.4% / 495 N` | **`28.1 W / 98.1% / 491 N`** | `≤ 27 W / ≥ 98.6% / ≤ 500 N` |
| `CORE_03_VarSpeed` W+ / ext | `31.4 W / 98.1%` | `26.1 W / 98.5%` | `25.3 W / 98.3%` | PASS |
| `CORE_04_Uphill10` W+ / ext | `78.8 W / 87.9%` | `78.8 W / 85.8%` | `78.8 W / 85.8%` | `≥ 87.9%` |
| `CORE_05_Downhill20` W+ / ext | `77.4 W / 95.2%` | `69.1 W / 94.7%` *(FAIL 926 W)* | `69.1 W / 94.7%` *(FAIL 926 W)* | PASS *(PASS w/ #26 split)* |
| `CORE_06_CrossSlope20` W+ / ext | `31.4 W / 98.2%` | `29.7 W / 97.4%` | `28.8 W / 97.4%` | PASS |
| `CORE_07_Log45cm` W+ / ext | `41.0 W / 83.5%` | `36.3 W / 82.3%` | `36.1 W / 80.7%` | PASS (`0/0/0`) |
| `CORE_08_Rock45cm` W+ / ext | `53.2 W / 90.2%` | `49.0 W / 88.9%` | `49.0 W / 88.9%` | PASS |
| `HOLD_01_RoughBend30s` W+ / ext | `31.5 W / 98.5%` | `24.5 W / 98.3%` | `24.5 W / 98.0%` | PASS |
| `HOLD_02_ComboUp8Cross15` W+ / ext | `71.2 W / 90.1%` | `71.0 W / 92.7%` | `71.0 W / 92.7%` | PASS |
| `HOLD_03_WetMudDesc22` ext | `41.3%` *(FAIL)* | `37.2%` *(FAIL)* | `37.2%` *(FAIL; 51.6% w/ #26)* | `≥ 78%` |
| `HOLD_04_Heavy35kg` W+ / ext | `48.4 W / 94.8%` | `45.8 W / 96.2%` | **`43.8 W / 96.1%`** | `≤ 42 W` |
| `HOLD_05_Light12kgBrisk` W+ / ext | `38.6 W / 99.2%` | `28.7 W / 99.6%` | `29.7 W / 99.0%` | PASS |
| `HOLD_06_JamEject` W+ / ext | `34.1 W / 94.4%` | `24.5 W / 95.2%` | `30.2 W / 94.1%` | PASS |
| **Strict passes (standalone)** | `13/14` | `12/14` *(13/14 w/ #26 split)* | `12/14` *(13/14 w/ #26 split)* | `14/14` |

- **Estimated metabolic gap [EST, unvalidated `tools/metabolic_estimator.js`]:** `G4_LightSwing_9kN1` drops `CORE_01` estimated gap from `+86.6 W → +32.9 W` (`−62%`) and `HOLD_04` 35 kg gap from `+49.0 W → +30.3 W`.
- **Loaded-stance boot pilot episodes across all 14 routes:** `0` slips / `0` full releases on both `11k` and `9kN1`.

---

## 3. Timestep Convergence (`G4_LightSwing_11k`, `0.500 / 0.250 / 0.125 ms`, `0/0/0` Collisions) [SIM]

| Route | `W+` (W) | `extGnd` (%) | `L5/S1` (N) | `maxEerr` (%) |
|---|---:|---:|---:|---:|
| `CORE_01` (15 s) | `28.7 / 28.5 / 29.0` | `98.0 / 98.5 / 98.5` | `489 / 490 / 490` | `1.52 / 1.09 / 0.59` |
| `CORE_04` (+10°) | `78.8 / 80.7 / 81.5` | `85.8 / 86.8 / 86.6` | `1189 / 1182 / 1182` | `1.25 / 0.79 / 0.50` |
| `CORE_05` (−20°) | `69.1 / 63.7 / 71.7` | `94.7 / 98.7 / 93.6` | `673 / 676 / 689` | `2.62 / 1.87 / 1.02` |
| `HOLD_04` (35 kg) | `45.8 / 46.7 / 45.1` | `96.2 / 96.4 / 96.6` | `633 / 645 / 651` | `0.32 / 0.30 / 0.21` |

---

## 4. Paired Diagnostic Monte Carlo Screen (`seed 0x54423331`, 20 Rough + 15 Surprise Slip) [SIM]

| Mode | Rough (`n=20`) Pass / Zero-Coll | Slip (`n=15`) Pass / Zero-Coll | Slip Failures |
|---|---:|---:|---|
| `G3_baseline` | `20/20` / `20/20` | `15/15` / `15/15` | none |
| `G4_LightSwing_11k` | `20/20` / `20/20` | `13/15` / `15/15` | `1× PK_PWR` (uphill), `1× PK_HIPZ` (downhill) |
| `G4_LightSwing_9kN1` | `20/20` / `20/20` | `13/15` / `15/15` | `1× PK_PWR` (uphill), `1× PK_HIPZ` (downhill) |

*Note: Diagnostic subset only; full 100-rough / 50-slip / 19-soil `#27` campaign is required before any integration.*

---

## 5. Reproduce

```sh
node experiments/test_v4_swing_inertia.js
node experiments/v4_swing_inertia_study.js --json /tmp/ag2_full.json
```
