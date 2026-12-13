# `[Antigravity]` TerraBeest v4 (AG-2) — Lower-Inertia Swing, Take-Up Reel Falsification & Safe-Parameter Floor Study

> **Status:** Stage-1 read-only causal & falsification study (`antigravity/v4-swing-inertia`). **Simulated only; 0/4 physical bench rigs executed; no solver promotion.**
> **Refs:** [#6](https://github.com/edvaisman/terrabeest-g3/issues/6), [#23](https://github.com/edvaisman/terrabeest-g3/issues/23), [#25](https://github.com/edvaisman/terrabeest-g3/pull/25), [#26](https://github.com/edvaisman/terrabeest-g3/pull/26), [#27](https://github.com/edvaisman/terrabeest-g3/pull/27), [#28](https://github.com/edvaisman/terrabeest-g3/pull/28), [#32](https://github.com/edvaisman/terrabeest-g3/pull/32), [#33](https://github.com/edvaisman/terrabeest-g3/pull/33).
> **Baseline & Runtime:** `ed17f19` (`v3.1.0`), Linux x64, Node `v22.22.0`, V8 `12.4.254.21-node.33`.

---

## Executive Summary

**Decision: Keep experimental / no parameter-only promotion — this study bounds the true safe parameter floor of frozen `g3_physics.js` (`33.8 / 33.4 W` at 11k R1; `31.7 / 31.0 W` at 9kN1 R1) and falsifies lowering `takeup_reel_force <= 1.0 N`, proving that clearing `#6`'s `≤ 27.0 W` (60 s & 300 s) and `≤ 42.0 W` (35 kg) safely requires a Stage-2 passive mechanism RFC rather than parameter tuning.**

### Self-Audit Corrections & Causal Findings
1. **Pilot observer fixed to exact Codex `#27` parity (`PilotWatch`):** An earlier draft read undefined telemetry keys and missed `!cmd.inSwing[i]`. The corrected synchronous observer matches Codex PR #27 byte-for-byte: on `MC_A_088` `dual` it catches the exact `14` loaded boot slips (`firstLoss` at `2.423 → 2.425 s`, `gFn = 318.58 N`, `4,189` human collisions), and on the full 150-trial rigid MC baseline (`seed 0x54423331`) it reproduces `99/100` rough (`bLoss = 7`) and `44/50` slip (`bLoss = 0`).
2. **Falsified negative finding — `takeup_reel_force <= 1.0 N` rejected:** Lowering `takeup_reel_force` from stock `2.0 N` to `0.5 N` causes a catastrophic **`179.7°` rollover (`4,841` human collisions, `207` arm-pod collisions, `18` loaded boot slips)** on `MC_A_088` and fails `CORE_05_Downhill20` (`PK_PWR 878 W`); `1.0 N` also fails `MC_A_088` (`COLLAPSE`, `30.4°` roll, `3` loaded boot slips). Stock `2.0 N` reels are mandatory.
3. **Pole distal inertia climb-chatter finding (`60 g → 75 g`):** Reducing `distal_pole_mass` from `85 → 60 g` doubled `+10°` pole `FREE/SLIP` chatter, dropping `CORE_04_Uphill10` support from `87.9% → 82.1%`. Retaining conservative **`distal_pole_mass = 0.075 kg`** (still strictly `≥ 48.36 g` exact M40J `I/L²`, preserving exact `3.76241 kg` total via `frame_central_mass = 3.41641`, `distal_boot_mass = 0.098`, `0.000 g` error) restores **`CORE_04 = 87.9%`**.
4. **Steep-slope pre-departure detent rule (`|grade| ≥ 5° → 30 mm`):** Using `30 mm` aft trim on **steep descents as well as climbs** (`payload ≥ 30 kg || |grade| ≥ 5°`, else `10 mm`) prevents forward-pitch slip-patch instability on `-15°` downhill surprise slips, achieving **`150/150` zero-collision** across the entire 100-rough + 50-slip rigid MC suite (`0` loaded boot slips on `CORE_05_Downhill20` and `98.2%` ext support).
5. **True safe parameter floor of frozen `g3_physics.js` (`G4_SafeBaseline_11k`, `3.762 kg`):** Preserves stock `7.0 / 3.0 N` pilots, stock `2.0 N` reels, stock `ground_c = 45`, and stock human gait gains. Passes **`13/14`** frozen routes standalone (`0/0/0` collisions on all 14 routes), clears level `≥ 98.6%` (`99.1 / 99.0%`), level `L5/S1 ≤ 500 N` (`493 / 492 N`), and `+10° ≥ 87.9%` (`87.9%`), and achieves **`99/100` rough (`100/100` zero-coll)** and **`43/50` slip (`50/50` zero-coll)**, but stops at **`33.8 / 33.4 W`** level (`6.8 W` short of `27.0 W`) and **`47.4 W`** on 35 kg (`5.4 W` short of `42.0 W`).

---

## 1. Single-Factor Causal Attribution (`dt = 0.5 ms`, Full Duration) [SIM]

| Mode | `CORE_01` 60 s W+ / ext / L5 | `CORE_01` Sinks (`slip / imp / KE`) | `HOLD_04` 35 kg W+ / ext | `CORE_04` +10° ext | `CORE_05` −20° | `CORE_07` Log | `HOLD_05` Brisk |
|---|---:|---:|---:|---:|---|---|---:|
| `G3_baseline` (`4.180 kg`) | `38.8 W / 98.6% / 566 N` | `3.29 / 5.98 / 16.35 W` | `48.4 W / 94.8%` | `87.9%` | `PASS (840.5 W)` | `PASS` | `38.6 W` |
| `AG2_mass_60g` (`3.762 kg`, `98/60 g`) | `36.3 W / 98.3% / 556 N` | `3.23 / 5.96 / 14.60 W` | `45.4 W / 95.5%` | `82.1%` *(chatter)* | `PASS (784.0 W)` | `PASS` | `34.2 W` |
| `AG2_mass_75g` (`3.762 kg`, `98/75 g`) | `37.0 W / 98.3% / 563 N` | `3.66 / 6.05 / 15.64 W` | `47.4 W / 95.5%` | **`87.9%`** | `PASS (755.1 W)` | `PASS` | `35.8 W` |
| `AG2_reel_05N_REJECTED` (`0.5 N` reel) | `35.3 W / 98.1% / 570 N` | `3.88 / 3.09 / 12.47 W` | `47.8 W / 96.2%` | `88.3%` | `FAIL (878.4 W)` | `PASS` | `36.8 W` |
| `AG2_reel_15N` (`1.5 N` reel) | `39.1 W / 98.2% / 575 N` | `3.35 / 5.37 / 15.43 W` | `51.5 W / 95.1%` | `87.4%` | `PASS (770.5 W)` | `PASS` | `37.9 W` |
| `AG2_trim_10_30` (`10 / 30 mm` detent) | `33.9 W / 99.1% / 494 N` | `5.20 / 6.08 / 16.18 W` | `48.4 W / 94.8%` | `87.9%` | `PASS (840.5 W)` | `PASS` | `34.8 W` |
| **`G4_SafeBaseline_11k` (`3.762 kg`)** | **`33.8 W / 99.1% / 493 N`** | `5.58 / 6.20 / 15.54 W` | `47.4 W / 95.5%` | **`87.9%`** | **`PASS (755.1 W)`** | `PASS` | **`31.6 W`** |
| **`G4_Safe_9kN1` (`3.762 kg`)** | **`31.7 W / 98.6% / 494 N`** | `4.44 / 5.71 / 15.25 W` | `46.3 W / 93.8%` | **`87.9%`** | **`PASS (755.1 W)`** | `PASS` | `32.9 W` |

---

## 2. Take-Up Reel Falsification Audit on `MC_A_088` (`34.07 kg`, `+7.23°`, `seed 0x54423331`) [SIM]

| Mode | Verdict | Collisions (`obs / hum / pod`) | Peak Roll | Loaded Boot Releases (`bLoss`) |
|---|---|---:|---:|---:|
| `G3_baseline` (`2.0 N` reel) | `PASS` | `0 / 0 / 0` | `17.8°` | `0` |
| **`AG2_reel_05N_REJECTED` (`0.5 N` reel)** | **`FAIL` (`COLLAPSE, HUMAN_COLL, ARM_POD_COLL, PK_HIPZ, HIGH_W+, PK_PWR`)** | **`0 / 4841 / 207`** | **`179.7°`** | **`18`** |
| **`AG2_reel_10N_REJECTED` (`1.0 N` reel)** | **`FAIL` (`COLLAPSE`)** | `0 / 0 / 0` | **`30.4°`** | **`3`** |
| `AG2_reel_15N` (`1.5 N` reel) | `PASS` | `0 / 0 / 0` | `18.7°` | `0` |
| **`G4_SafeBaseline_11k` (`2.0 N` reel)** | **`PASS`** | **`0 / 0 / 0`** | **`17.7°`** | **`0`** |
| **`G4_Safe_9kN1` (`2.0 N` reel)** | **`PASS`** | **`0 / 0 / 0`** | **`17.7°`** | **`0`** |

---

## 3. Full 14-Scenario Scorecard (`3.762 kg`, `98/75 g`, Stock `2.0 N` Reels, `0/0/0` Collisions) [SIM]

| Scenario | Gen 3.1 (`4.18 kg`) | `G4_SafeBaseline_11k` (`bLoss`) | `G4_Safe_9kN1` (`bLoss`) | #6 Gate |
|---|---:|---:|---:|---:|
| `CORE_01_Level60s` W+ / ext / L5 | `38.8 W / 98.6% / 566 N` | `33.8 W / 99.1% / 493 N` (`0`) | `31.7 W / 98.6% / 494 N` (`0`) | `≤ 27 W / ≥ 98.6% / ≤ 500 N` |
| `CORE_02_Level5min` W+ / ext / L5 | `39.1 W / 98.6% / 567 N` | `33.4 W / 99.0% / 492 N` (`0`) | `31.0 W / 98.7% / 492 N` (`0`) | `≤ 27 W / ≥ 98.6% / ≤ 500 N` |
| `CORE_03_VarSpeed` W+ / ext | `31.4 W / 98.1%` | `27.3 W / 98.9%` (`0`) | `29.1 W / 98.5%` (`0`) | PASS |
| `CORE_04_Uphill10` W+ / ext | `78.8 W / 87.9%` | `76.6 W / 87.9%` (`0`) | `76.6 W / 87.9%` (`0`) | `≥ 87.9%` |
| `CORE_05_Downhill20` W+ / ext | `77.4 W / 95.2%` | `78.4 W / 98.2%` (`0`) | `78.4 W / 98.2%` (`0`) | PASS |
| `CORE_06_CrossSlope20` W+ / ext | `31.4 W / 98.2%` | `31.6 W / 97.7%` (`0`) | `30.8 W / 97.3%` (`0`) | PASS |
| `CORE_07_Log45cm` W+ / ext | `41.0 W / 83.5%` | `38.9 W / 81.5%` (`0`) | `38.5 W / 80.8%` (`0`) | PASS (`0/0/0`) |
| `CORE_08_Rock45cm` W+ / ext | `53.2 W / 90.2%` | `52.4 W / 89.4%` (`2`) | `52.4 W / 89.4%` (`2`) | PASS (`0/0/0`) |
| `HOLD_01_RoughBend30s` W+ / ext | `31.5 W / 98.5%` | `26.4 W / 98.7%` (`0`) | `25.1 W / 98.2%` (`0`) | PASS |
| `HOLD_02_ComboUp8Cross15` W+ / ext | `71.2 W / 90.1%` | `70.8 W / 91.3%` (`11`) | `70.8 W / 91.3%` (`11`) | PASS |
| `HOLD_03_WetMudDesc22` ext | `41.3%` *(FAIL)* | `41.2%` *(FAIL; `26`)* | `41.2%` *(FAIL; `26`)* | `≥ 78%` |
| `HOLD_04_Heavy35kg` W+ / ext | `48.4 W / 94.8%` | `47.4 W / 95.5%` (`0`) | `46.3 W / 93.8%` (`0`) | `≤ 42 W` |
| `HOLD_05_Light12kgBrisk` W+ / ext | `38.6 W / 99.2%` | `31.6 W / 99.8%` (`0`) | `32.9 W / 100.4%` (`0`) | PASS |
| `HOLD_06_JamEject` W+ / ext | `34.1 W / 94.4%` | `27.2 W / 93.6%` (`0`) | `31.4 W / 94.1%` (`0`) | PASS |
| **Strict passes (standalone)** | `13/14` | **`13/14`** | **`13/14`** | `14/14` |

- **Estimated metabolic gap [EST, unvalidated `tools/metabolic_estimator.js`]:** `CORE_01` estimated gap drops from `+86.6 W → +59.0 W` (`G4_SafeBaseline_11k`) / `+50.4 W` (`G4_Safe_9kN1`).

---

## 4. Timestep Convergence (`G4_SafeBaseline_11k`, `0.500 / 0.250 / 0.125 ms`, `0/0/0` Collisions) [SIM]

| Route | `W+` (W) | `extGnd` (%) | `maxEerr` (%) |
|---|---:|---:|---:|
| `CORE_01` (15 s) | `33.7 / 32.6 / 31.3` | `98.8 / 98.9 / 99.2` | `1.22 / 0.95 / 0.66` |
| `CORE_04` (+10°) | `76.6 / 77.4 / 77.7` | `87.9 / 87.2 / 86.7` | `1.27 / 0.72 / 0.42` |
| `CORE_05` (−20°) | `78.4 / 77.5 / 78.5` | `98.2 / 97.9 / 95.4` | `1.97 / 1.22 / 0.78` |
| `HOLD_04` (35 kg) | `47.4 / 47.2 / 47.4` | `95.5 / 95.3 / 95.0` | `0.44 / 0.40 / 0.28` |

---

## 5. Full 150-Trial Rigid Monte Carlo & `PilotWatch` Audit (`seed 0x54423331`, 100 Rough + 50 Surprise Slip) [SIM]

| Mode | Rough (`n=100`) Pass / 0-Coll / `bLoss` | Slip (`n=50`) Pass / 0-Coll / `bLoss` | Breakdown & Remaining Misses |
|---|---:|---:|---|
| `G3_baseline` | `99/100` / `100/100` / `7` (`6` trials) | `44/50` / `50/50` / `0` (`0` trials) | Rough: `MC_A_076` (`LUMBAR, HIGH_W+`). Slip: `20/20` lvl, `14/15` up, `10/15` dn. |
| **`G4_SafeBaseline_11k`** | **`99/100`** / **`100/100`** / `10` (`7` trials) | `43/50` / **`50/50`** / `7` (`5` trials) | Rough: fixes `MC_A_076`; `MC_A_036` `E_ERR(2.67%)` (omitted R1 bumper damp). Slip: `20/20` lvl, `13/15` up (`+1 PK_PWR 885 W`), `10/15` dn (`1` collapse vs `3` baseline). |
| `G4_Safe_9kN1` | `98/100` / **`100/100`** / `7` (`6` trials) | `43/50` / **`50/50`** / `2` (`2` trials) | Rough: `MC_A_036/037` `E_ERR(2.66–2.69%)`. Slip: `20/20` lvl, `13/15` up, `10/15` dn. |

---

## 6. Reproduce

```sh
node experiments/test_v4_swing_inertia.js
node experiments/v4_swing_inertia_study.js --mc-full --json /tmp/ag2_safe_full.json
```
