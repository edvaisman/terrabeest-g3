# TerraBeest Generation 3 — Deterministically Generated Verification Tables

## Table 1: 6-Architecture Summary Scorecard (All 14 Scenarios)
| Architecture | Dry Mass | Core Pass | Hold Pass | Lvl60 Ext Gnd % | Lvl60 $W^+$ | Lvl60 $W^-$ | Lvl60 Mean L5/S1 | Total Coll | Max $E_{\text{err}}$ | Max FBal |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `G2_Audit` | `4.41 kg` | `1/8` | `2/6` | `99.9%` | `63.8 W` | `22.3 W` | `828 N` | `17600` | `6.96%` | `0%` |
| `G3_P1_Rear` | `4.20 kg` | `2/8` | `2/6` | `99.2%` | `68.2 W` | `46.8 W` | `1051 N` | `3072` | `5.17%` | `0%` |
| `G3_P2_Float` | `4.38 kg` | `2/8` | `3/6` | `99.5%` | `69.9 W` | `45.7 W` | `991 N` | `5563` | `5.15%` | `0%` |
| `G3_P3_Dist` | `4.34 kg` | `4/8` | `4/6` | `101.5%` | `56 W` | `28.4 W` | `651 N` | `9` | `4.97%` | `0%` |
| `G3_RegenDist` | `4.48 kg` | `8/8` | `4/6` | `99.1%` | `40.8 W` | `27.4 W` | `584 N` | `0` | `4.95%` | `0%` |
| `G3_P5_Pneu` | `4.60 kg` | `3/8` | `3/6` | `98.5%` | `41.6 W` | `27 W` | `590 N` | `0` | `4.96%` | `0%` |

## Table 2: Selected Gen 3 (`G3_RegenDist`) Complete 14-Scenario Telemetry
| Scenario | Split | Tier | Ext Gnd % | Int Strut % | Inv $W^+$ / $W^-$ (Net) | Mean L5/S1 | Pk HipZ | Pk Lumbar | Reach Viol | Max Gap (H/B) | Coll (O/L/P) | Max T | $E_{\text{err}}$ | FBal | Verdict |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `CORE_01_Level60s` | core | normal | `99.1%` | `102.1%` | `40.8 / 27.4 (13.4) W` | `584 N` | `63.3 N` | `32.5 N·m` | `0%` | `0/0 cm` | `0/0/0` | `24.8°C` | `2.26%` | `0%` | **PASS** |
| `CORE_02_Level5min` | core | normal | `99.3%` | `102.1%` | `40.9 / 27.5 (13.5) W` | `589 N` | `63.3 N` | `32.5 N·m` | `0%` | `0/0 cm` | `0/0/0` | `31.7°C` | `2.35%` | `0%` | **PASS** |
| `CORE_03_VarSpeed` | core | normal | `98.6%` | `100.8%` | `40.9 / 26.9 (14.1) W` | `585 N` | `11.8 N` | `42.3 N·m` | `0%` | `0/0 cm` | `0/0/0` | `21.8°C` | `1.98%` | `0%` | **PASS** |
| `CORE_04_Uphill10` | core | strenuous | `87.3%` | `92.9%` | `80 / 30.2 (49.8) W` | `1219 N` | `173.3 N` | `75.6 N·m` | `0%` | `0/0 cm` | `0/0/0` | `20.9°C` | `1.37%` | `0%` | **PASS** |
| `CORE_05_Downhill20` | core | strenuous | `96.2%` | `99.9%` | `73 / 68.7 (4.2) W` | `711 N` | `203.4 N` | `61.4 N·m` | `0%` | `0/0 cm` | `0/0/0` | `35.4°C` | `2.94%` | `0%` | **PASS** |
| `CORE_06_CrossSlope20` | core | strenuous | `98.5%` | `101.7%` | `35 / 22.2 (12.8) W` | `576 N` | `40.9 N` | `48.6 N·m` | `0%` | `0/0 cm` | `0/0/0` | `22.2°C` | `1.49%` | `0%` | **PASS** |
| `CORE_07_Log45cm` | core | strenuous | `84.5%` | `87.5%` | `41.9 / 19 (22.9) W` | `640 N` | `218.1 N` | `75.6 N·m` | `0%` | `0/0 cm` | `0/0/0` | `21.2°C` | `2.89%` | `0%` | **PASS** |
| `CORE_08_Rock45cm` | core | strenuous | `90%` | `91.8%` | `53.1 / 22.7 (30.4) W` | `663 N` | `350.2 N` | `75.6 N·m` | `0%` | `0/0 cm` | `0/0/0` | `22.8°C` | `2.78%` | `0%` | **PASS** |
| `HOLD_01_RoughBend30s` | holdout | normal | `99%` | `102%` | `34.2 / 21.9 (12.3) W` | `576 N` | `87.6 N` | `40.7 N·m` | `0%` | `0/0 cm` | `0/0/0` | `22.5°C` | `1.88%` | `0%` | **PASS** |
| `HOLD_02_ComboUp8Cross15` | holdout | strenuous | `92%` | `97.4%` | `74.2 / 34 (40.2) W` | `1251 N` | `134.6 N` | `75.6 N·m` | `0%` | `0/0 cm` | `0/0/0` | `20.8°C` | `1.01%` | `0%` | **PASS** |
| `HOLD_03_WetMudDesc22` | holdout | strenuous | `42.5%` | `48.9%` | `52.9 / 72.1 (-19.2) W` | `653 N` | `369.6 N` | `46.5 N·m` | `0%` | `0/0 cm` | `0/0/0` | `30.7°C` | `4.95%` | `0%` | **FAIL** (LOW_EXT_GND(42.5%<78%), E_ERR(4.95%)) |
| `HOLD_04_Heavy35kg` | holdout | strenuous | `95.6%` | `98.1%` | `50.6 / 23.4 (27.2) W` | `634 N` | `111.4 N` | `59.6 N·m` | `0%` | `0/0 cm` | `0/0/0` | `20.9°C` | `0.89%` | `0%` | **PASS** |
| `HOLD_05_Light12kgBrisk` | holdout | normal | `101.1%` | `106.4%` | `49.2 / 34.2 (15) W` | `507 N` | `76.7 N` | `30.4 N·m` | `0%` | `0/0 cm` | `0/0/0` | `21.6°C` | `2.49%` | `0%` | **FAIL** (HIGH_W+(49.2W>48W)) |
| `HOLD_06_JamEject` | holdout | emergency | `94.3%` | `99.5%` | `39.7 / 19.3 (20.4) W` | `531 N` | `71.5 N` | `39.2 N·m` | `0%` | `0/0 cm` | `0/0/0` | `20.2°C` | `2.5%` | `0%` | **PASS** |

## Table 3: 4-Level Timestep Convergence (`G3_RegenDist`)
| `dt` (ms) | Level Ext Gnd | Level $W^+$ | Level $E_{\text{err}}$ | Level FBal | Up+10° Ext Gnd | Up+10° $W^+$ | Up+10° $E_{\text{err}}$ |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `1` | `98.5%` | `40.7 W` | `4.44%` | `0%` | `87.2%` | `77.2 W` | `3.2%` |
| `0.5` | `98.6%` | `40.7 W` | `1.72%` | `0%` | `85.7%` | `78 W` | `1.31%` |
| `0.25` | `98.5%` | `39.7 W` | `1%` | `0%` | `85.7%` | `78.8 W` | `0.64%` |
| `0.125` | `98.7%` | `40.1 W` | `0.62%` | `0%` | `85.2%` | `79 W` | `0.28%` |

## Table 4: Parameter Sensitivity Sweep (`G3_RegenDist`, 15 s Level)
| Perturbation Case | Ext Gnd % | Inv $W^+$ | Inv $W^-$ | Mean L5/S1 | Pk Lumbar | Reach Viol | Collisions | $E_{\text{err}}$ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Nominal (25 kg, dry mu=0.16) | `99.1%` | `41.5 W` | `27.2 W` | `556 N` | `32.5 N·m` | `0%` | `0` | `1.87%` |
| Payload 15 kg (-40%) | `99.8%` | `37.9 W` | `22.6 W` | `514 N` | `23.1 N·m` | `0%` | `0` | `2.19%` |
| Payload 35 kg (+40%) | `97.8%` | `48.8 W` | `37.1 W` | `578 N` | `54.6 N·m` | `0%` | `0` | `0.96%` |
| Wet Capstan (mu_s=0.115) | `99.4%` | `39.8 W` | `25.6 W` | `571 N` | `29.5 N·m` | `0%` | `0` | `3.29%` |
| High Stiffness (+20%) | `98.9%` | `44.2 W` | `29 W` | `593 N` | `31.3 N·m` | `0%` | `0` | `1.8%` |
| Low Stiffness (-20%) | `99.4%` | `41 W` | `27.1 W` | `551 N` | `31.4 N·m` | `0%` | `0` | `1.93%` |
| High Sheave Hyst (5%) | `99.1%` | `40.3 W` | `26.8 W` | `584 N` | `30 N·m` | `0%` | `0` | `2.31%` |
| CoM Shift +3 cm Aft (0.06 m) | `98.7%` | `47.7 W` | `35.9 W` | `658 N` | `43.8 N·m` | `0%` | `0` | `1.41%` |

## Table 5: Gen 3 Bill of Materials (`g3_analytical.json`)
| Subsystem | Part Specification | Qty | Mass (kg) | Proto Cost (USD) |
| :--- | :--- | :---: | :---: | :---: |
| Central Chassis & Pods | 7075-T6 CNC contoured spine + integrated pelvic-saddle cargo cradle rails (16+9 kg split) | 1 | `0.890` | `$175` |
| Regenerative Diff (R1) | Dual L/R 7075-T6 rocker balance beams + Ø10 mm Ti-6Al-4V central torsion accumulators | 2 | `0.140` | `$95` |
| Capstan-Sprag Hub (x4) | Finned 7075-T6 60-deg V-groove drums + INA HF2016 sprags + 4 mm Ti backup pawls | 4 | `0.540` | `$210` |
| Capstan-Sprag Hub (x4) | Silicone rotary vane dampers (0.011 N*m*s/rad) + centrifugal overspeed governor rings | 4 | `0.155` | `$75` |
| Capstan-Sprag Hub (x4) | Preloaded (165 N) urethane series-elastic cartridges + ceramic hybrid micro-sheaves | 4 | `0.235` | `$68` |
| Hip-Swing Cam-Jack | Dual hip cam sectors, 115 N*m slip clutches, Notch-1 self-gate linkage & 4-notch selector | 2 | `0.230` | `$125` |
| Smart Interface & Pilots | Variable-compliance Delrin lateral/yaw glide track, progressive PU snubbers, descent valve & Bowden | 1 | `0.360` | `$110` |
| Upper Gimbals | Ergonomic forward sternum pole gimbals (x2) & hip-aligned universal boot gimbals (x2) | 4 | `0.330` | `$120` |
| Ergonomic Harness | Zero-shoulder-load padded hip belt + progressive chest strap + single-pull QR buckle | 1 | `0.490` | `$85` |
| Stays & Tendons | Dyneema park stays, Ti-6Al-4V hardware & 1.8 mm braided Technora tendons | 1 | `0.210` | `$64` |
| Boot Struts (Distal) | 3-stage T800S CFRP tubes (22/19.5/17x1.4 mm reinforced lower cuff) + internal sheaves | 2 | `0.250` | `$138` |
| Boot Struts (Distal) | Forged Ti-6Al-4V 92 mm under-heel L-yokes (42 g ea) + carbide pads + DIN 150 N breakaway | 2 | `0.140` | `$110` |
| Trekking Poles (Distal) | 3-stage T800S CFRP trekking poles + free-pivoting cork grips w/ 10 mm pilot triggers | 2 | `0.510` | `$170` |
| **TOTAL** | Central `3.58 kg` · Boots `0.39 kg` · Poles `0.51 kg` | — | **`4.480 kg`** | **`$1545`** (Vol est. `$587`) |
