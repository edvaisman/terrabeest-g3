# TerraBeest Generation 3 — Deterministically Generated Verification Tables

## Table 1: 6-Architecture Summary Scorecard (All 14 Scenarios)
| Architecture | Dry Mass | Core Pass | Hold Pass | Lvl60 Ext Gnd % | Lvl60 $W^+$ | Lvl60 $W^-$ | Lvl60 Mean L5/S1 | Total Coll | Max $E_{\text{err}}$ | Max FBal |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `G2_Audit` | `4.41 kg` | `2/8` | `3/6` | `99.9%` | `63.8 W` | `22.3 W` | `828 N` | `17600` | `2.42%` | `0%` |
| `G3_P1_Rear` | `4.20 kg` | `2/8` | `2/6` | `99.2%` | `68.2 W` | `46.8 W` | `1051 N` | `3072` | `3.63%` | `0%` |
| `G3_P2_Float` | `4.38 kg` | `2/8` | `3/6` | `99.5%` | `69.9 W` | `45.7 W` | `991 N` | `5563` | `3.59%` | `0%` |
| `G3_P3_Dist` | `4.34 kg` | `4/8` | `4/6` | `101.5%` | `56 W` | `28.4 W` | `651 N` | `9` | `3.47%` | `0%` |
| `G3_RegenDist` | `4.18 kg` | `8/8` | `5/6` | `98.6%` | `38.8 W` | `25.5 W` | `566 N` | `0` | `3.54%` | `0%` |
| `G3_P5_Pneu` | `4.60 kg` | `8/8` | `4/6` | `98.5%` | `41.6 W` | `27 W` | `590 N` | `0` | `3.46%` | `0%` |

## Table 2: Selected Gen 3 (`G3_RegenDist`) Complete 14-Scenario Telemetry
| Scenario | Split | Tier | Ext Gnd % | Int Strut % | Inv $W^+$ / $W^-$ (Net) | Mean L5/S1 | Pk HipZ | Pk Lumbar | Reach Viol | Max Gap (H/B) | Coll (O/L/P) | Max T | $E_{\text{err}}$ | FBal | Verdict |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `CORE_01_Level60s` | core | normal | `98.6%` | `101.3%` | `38.8 / 25.5 (13.3) W` | `566 N` | `28 N` | `41.9 N·m` | `0%` | `0/0 cm` | `0/0/0` | `24.5°C` | `0.98%` | `0%` | **PASS** |
| `CORE_02_Level5min` | core | normal | `98.6%` | `101.5%` | `39.1 / 25.9 (13.1) W` | `567 N` | `28 N` | `41.9 N·m` | `0%` | `0/0 cm` | `0/0/0` | `30.7°C` | `1.04%` | `0%` | **PASS** |
| `CORE_03_VarSpeed` | core | normal | `98.1%` | `101%` | `31.4 / 21 (10.4) W` | `563 N` | `11.2 N` | `41.4 N·m` | `0%` | `0/0 cm` | `0/0/0` | `21.1°C` | `0.68%` | `0%` | **PASS** |
| `CORE_04_Uphill10` | core | strenuous | `87.9%` | `93.3%` | `78.8 / 28.6 (50.2) W` | `1173 N` | `182.5 N` | `75.6 N·m` | `0%` | `0/0 cm` | `0/0/0` | `21°C` | `1.2%` | `0%` | **PASS** |
| `CORE_05_Downhill20` | core | strenuous | `95.2%` | `100%` | `77.4 / 76.7 (0.6) W` | `713 N` | `247.3 N` | `63.3 N·m` | `0%` | `0/0 cm` | `0/0/0` | `33.5°C` | `1.65%` | `0%` | **PASS** |
| `CORE_06_CrossSlope20` | core | strenuous | `98.2%` | `101.9%` | `31.4 / 17.1 (14.3) W` | `549 N` | `26.2 N` | `48 N·m` | `0%` | `0/0 cm` | `0/0/0` | `22.4°C` | `0.72%` | `0%` | **PASS** |
| `CORE_07_Log45cm` | core | strenuous | `83.5%` | `85.5%` | `41 / 18.9 (22.1) W` | `637 N` | `229 N` | `74.9 N·m` | `0%` | `0/0 cm` | `0/0/0` | `21.2°C` | `1.54%` | `0%` | **PASS** |
| `CORE_08_Rock45cm` | core | strenuous | `90.2%` | `90.3%` | `53.2 / 22.7 (30.6) W` | `669 N` | `354.9 N` | `75.6 N·m` | `0%` | `0/0 cm` | `0/0/0` | `22.8°C` | `2.03%` | `0%` | **PASS** |
| `HOLD_01_RoughBend30s` | holdout | normal | `98.5%` | `101.3%` | `31.5 / 18.6 (12.9) W` | `560 N` | `73.9 N` | `43.1 N·m` | `0%` | `0/0 cm` | `0/0/0` | `22.7°C` | `0.89%` | `0%` | **PASS** |
| `HOLD_02_ComboUp8Cross15` | holdout | strenuous | `90.1%` | `96.1%` | `71.2 / 30.6 (40.6) W` | `1224 N` | `143.8 N` | `75.6 N·m` | `0%` | `0/0 cm` | `0/0/0` | `20.9°C` | `0.94%` | `0%` | **PASS** |
| `HOLD_03_WetMudDesc22` | holdout | strenuous | `41.3%` | `47.7%` | `49.5 / 71.1 (-21.6) W` | `649 N` | `361.4 N` | `36 N·m` | `0%` | `0/0 cm` | `0/0/0` | `30.3°C` | `3.54%` | `0%` | **FAIL** (LOW_EXT_GND(41.3%<78%), E_ERR(3.54%)) |
| `HOLD_04_Heavy35kg` | holdout | strenuous | `94.8%` | `97.4%` | `48.4 / 21.2 (27.2) W` | `624 N` | `101.7 N` | `57.1 N·m` | `0%` | `0/0 cm` | `0/0/0` | `20.9°C` | `0.46%` | `0%` | **PASS** |
| `HOLD_05_Light12kgBrisk` | holdout | normal | `99.2%` | `104.5%` | `38.6 / 23.7 (15) W` | `485 N` | `69.7 N` | `24 N·m` | `0%` | `0/0 cm` | `0/0/0` | `21.8°C` | `1.34%` | `0%` | **PASS** |
| `HOLD_06_JamEject` | holdout | emergency | `94.4%` | `99.4%` | `34.1 / 17.3 (16.8) W` | `536 N` | `43.9 N` | `38.8 N·m` | `0%` | `0/0 cm` | `0/0/0` | `20.2°C` | `0.63%` | `0%` | **PASS** |

## Table 3: 4-Level Timestep Convergence (`G3_RegenDist`)
| `dt` (ms) | Level Ext Gnd | Level $W^+$ | Level $E_{\text{err}}$ | Level FBal | Up+10° Ext Gnd | Up+10° $W^+$ | Up+10° $E_{\text{err}}$ |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `1` | `98.4%` | `37.3 W` | `0.46%` | `0%` | `85.1%` | `74.3 W` | `2.09%` |
| `0.5` | `98.2%` | `38.2 W` | `0.69%` | `0%` | `84.8%` | `75.8 W` | `1.16%` |
| `0.25` | `98.5%` | `37.9 W` | `0.62%` | `0%` | `85.4%` | `77.1 W` | `0.65%` |
| `0.125` | `98.4%` | `38.1 W` | `0.41%` | `0%` | `84.9%` | `77.5 W` | `0.38%` |

## Table 4: Parameter Sensitivity Sweep (`G3_RegenDist`, 15 s Level)
| Perturbation Case | Ext Gnd % | Inv $W^+$ | Inv $W^-$ | Mean L5/S1 | Pk Lumbar | Reach Viol | Collisions | $E_{\text{err}}$ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Nominal (25 kg, dry mu=0.16) | `98.5%` | `38.3 W` | `25.5 W` | `561 N` | `40 N·m` | `0%` | `0` | `0.8%` |
| Payload 15 kg (-40%) | `100%` | `32.4 W` | `17.2 W` | `498 N` | `29.3 N·m` | `0%` | `0` | `1.48%` |
| Payload 35 kg (+40%) | `97.6%` | `45.5 W` | `36.3 W` | `603 N` | `60.7 N·m` | `0%` | `0` | `0.32%` |
| Wet Capstan (mu_s=0.115) | `98.8%` | `37.6 W` | `24.3 W` | `547 N` | `36.6 N·m` | `0%` | `0` | `1.45%` |
| High Stiffness (+20%) | `98.9%` | `38.2 W` | `23.1 W` | `576 N` | `31.1 N·m` | `0%` | `0` | `1.21%` |
| Low Stiffness (-20%) | `98.6%` | `38.3 W` | `25 W` | `570 N` | `36.3 N·m` | `0%` | `0` | `0.84%` |
| High Sheave Hyst (5%) | `98.5%` | `38.2 W` | `24.9 W` | `561 N` | `35.8 N·m` | `0%` | `0` | `0.81%` |
| CoM Shift +3 cm Aft (0.06 m) | `98.5%` | `46 W` | `33.7 W` | `663 N` | `48.8 N·m` | `0%` | `0` | `0.55%` |

## Table 5: Gen 3 Bill of Materials (`g3_analytical.json`)
| Subsystem | Part Specification | Qty | Mass (kg) | Proto Cost (USD) |
| :--- | :--- | :---: | :---: | :---: |
| Central Chassis & Pods | Topology-optimized pocketed 7075-T6 CNC spine + pelvic-saddle cargo cradle rails (16+9 kg split) | 1 | `0.800` | `$195` |
| Regenerative Diff (R1) | Dual L/R 7075-T6 rocker balance beams + Ø10 mm Ti-6Al-4V central torsion accumulators | 2 | `0.140` | `$95` |
| Capstan-Sprag Hub (x4) | Hollow-bored finned 7075-T6 60-deg V-groove drums + INA HF2016 sprags + 4 mm Ti backup pawls | 4 | `0.520` | `$220` |
| Capstan-Sprag Hub (x4) | Silicone rotary vane dampers (0.011 N*m*s/rad) + centrifugal overspeed governor rings | 4 | `0.155` | `$75` |
| Capstan-Sprag Hub (x4) | Preloaded (165 N) urethane series-elastic cartridges + ceramic hybrid micro-sheaves | 4 | `0.235` | `$68` |
| Hip-Swing Cam-Jack | Dual hip cam sectors, 115 N*m slip clutches, Notch-1 self-gate linkage & 4-notch selector | 2 | `0.230` | `$125` |
| Smart Interface & Pilots | Variable-compliance Delrin lateral/yaw glide track, progressive PU snubbers, descent valve & Bowden | 1 | `0.360` | `$110` |
| Upper Gimbals | Ergonomic forward sternum pole gimbals (x2) & 0.250 m hip-clearance universal boot gimbals (x2) | 4 | `0.330` | `$120` |
| Ergonomic Harness | Zero-shoulder-load ultralight Dyneema hip belt + progressive chest strap + single-pull QR buckle | 1 | `0.440` | `$95` |
| Stays & Tendons | Dyneema park stays, Ti-6Al-4V hardware & 1.8 mm braided Technora tendons | 1 | `0.210` | `$64` |
| Boot Struts (Distal) | Tapered 3-stage T800S CFRP tubes (22/19.5/17x1.3 mm reinforced lower cuff) + internal sheaves | 2 | `0.220` | `$152` |
| Boot Struts (Distal) | Skeletonized forged Ti-6Al-4V 92 mm under-heel L-yokes (37 g ea) + carbide pads + DIN 150 N breakaway | 2 | `0.130` | `$120` |
| Trekking Poles (Distal) | Tapered 3-stage T800S CFRP poles (16/14/12x1.0 mm) + 0.36 m molded EVA/cork grips w/ pilot triggers | 2 | `0.410` | `$185` |
| **TOTAL** | Central `3.42 kg` · Boots `0.35 kg` · Poles `0.41 kg` | — | **`4.180 kg`** | **`$1624`** (Vol est. `$617`) |
