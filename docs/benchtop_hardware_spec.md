# TerraBeest Gen 3.1 (Track D) — Benchtop Hardware Specification & 4-Rig Verification Plan

This document specifies the manufacturing-reference CAD assemblies, structural/adhesive/fatigue sizing margins, and **four unexecuted physical benchtop verification rigs** required before any human field trial of **TerraBeest Gen 3.1 (`G3_RegenDist`, `4.180 kg`)** ([Track D #5](https://github.com/edvaisman/terrabeest-g3/issues/5)).

> **Scientific Integrity Boundary:** All structural safety factors, thermal transients, and CAD masses below are **analytical/CAD calculations** verified by [`cad/verify_hardware_sizing.py`](../cad/verify_hardware_sizing.py) against [`g3_analytical.json`](../g3_analytical.json). **None of the four physical bench rigs have been built or executed yet** — every pass/fail gate below is a pre-registered hardware validation requirement.

---

## 1. Parametric CAD Assemblies & Verified Sizing Summary

All dimensions are parsed directly from the parametric OpenSCAD models under [`cad/`](../cad/) and verified by `python3 cad/verify_hardware_sizing.py` (general tolerance **ISO 2768-mK** unless specified):

| Subsystem | CAD Source & Drawing | Key Manufacturing Spec | CAD Mass vs. BOM | Critical Stress & Fatigue Margins |
| :--- | :--- | :--- | :---: | :--- |
| **92 mm Ti-6Al-4V Under-Heel L-Yoke + Bonded CFRP Cuff** | [`ti_l_yoke_92mm.scad`](../cad/ti_l_yoke_92mm.scad)<br>[`ti_l_yoke_drawing.svg`](../cad/drawings/ti_l_yoke_drawing.svg) | Tapered cantilever I-beam (`H = 18 → 10 mm`, `W = 10 mm`, `R6` root fillet `Ra 0.8 um`); `L_bond = 38.0 mm` `Ø17.20 H8` scarfed socket (EA 9460 / DP460 epoxy, `0.10 mm` radial bondline) + redundant `Ø4.0 mm H7/m6` Ti fail-safe pin; `Ø16 mm` carbide/basket bayonet seat + DIN `150 N` breakaway detent | **`33.6 g`** vs. `37.0 g` (`-3.4 g` margin) | `M_peak = 31.28 N·m`, $\sigma_{\text{VM}} = 138.1\text{ MPa}$ ($K_t=1.32$): Yield SF **`6.37×`** (`340 N`) / **`4.10×`** (`538 N` transient), Goodman $10^6$-cyc SF **`4.11×`**.<br>Adhesive peel `8.03 MPa` ($10^6$ SF **`1.49×`**), Volkersen comb. shear `7.36 MPa` ($10^6$ SF **`1.22×`**).<br>0%-bond fail-safe pin: shear **`37.5×`**, CFRP bearing **`10.7×`**. |
| **`R1` Cross-Coupled Rocker & Ti Torsion Accumulator** | [`r1_rocker_diff.scad`](../cad/r1_rocker_diff.scad)<br>[`r1_rocker_drawing.svg`](../cad/drawings/r1_rocker_drawing.svg) | Hollow `Ø7.40 OD / Ø5.40 ID × 250 mm` Ti-6Al-4V torsion tube with `Ø10 mm` DIN 5480 splined bosses; `7075-T6` symmetric balance beam (`r_a = 58.0 mm`), `±22 mm` (`±22.3°`) 80A PU snubber end-stops, `Ø5 H7` Notch-0 lockout pin | **`120.7 g`** pair vs. `140.0 g` (`-19.3 g` margin for bearings) | $k_\theta = 37.12\text{ N}\cdot\text{m/rad} \implies$ **`k_d = 11,035 N/m`** (`0.3%` vs. `11,000 N/m` solver).<br>End-stop (`±22 mm`): $\tau = 247.0\text{ MPa}$ (Yield SF **`2.06×`**, $10^6$ SF `1.05×`).<br>Nominal walk (`±11 mm`): $\tau_a = 123.5\text{ MPa}$ ($10^6$ reversed SF **`2.11×`**).<br>`7075-T6` beam: Yield **`6.96×`**, walk fatigue **`4.43×`**. |
| **Finned `7075-T6` `60°` V-Groove Capstan-Sprag Hub** | [`vgroove_capstan_hub.scad`](../cad/vgroove_capstan_hub.scad)<br>[`capstan_hub_drawing.svg`](../cad/drawings/capstan_hub_drawing.svg) | Type III hard-anodized (`50 um`, `Ra 0.8 um`) `7075-T6` drum (`R_pitch = 16.0 mm`, `3.5` wraps `Ø1.8 mm` Technora, `4` radial cooling fins `Ø44 mm`); `Ø26 H7` bore for Schaeffler **`INA HF2016`** + 2× mandatory flanking radial support bearings (`HK2010`/`6804-2RS`); `Ø20 h6` hollow Ti axle; `24`-tooth `4 mm` Ti backup pawl ring | **`518.5 g`** (`4×`) vs. `520.0 g` (`129.6 g/hub`) | `T_walk (340 N) = 5.44 N·m` (`INA HF2016` `28.5 N·m` rating → SF **`5.24×`**).<br>`T_slip (1,400 N) = 22.4 N·m` (`HF2016` SF **`1.27×`**); ratchet tooth shear SF **`2.49×`**.<br>5-min `-20°` descent (`3.5 W` continuous slip/drum): **`T_300s = 34.8°C`** (`<< 110°C` limit). |

### Key Sizing Insights Discovered During Parametric CAD Audit
1. **Why the Ti L-Yoke Requires `L_bond = 38 mm` + Scarfed Mouth + Redundant Pin:** Under `M_yoke = 31.28 N·m`, a shorter `28 mm` un-tapered cuff reaches `14.1 MPa` linear bearing/peel stress (exceeding `12 MPa` epoxy fatigue allowable). Extending overlap to `38.0 mm`, tapering the Ti mouth (`Ø19.6 → Ø18.0 mm`), and pinning with a transverse `Ø4.0 mm` Ti fail-safe shear pin guarantees both `1.49×` adhesive fatigue margin and `10.7×` mechanical containment if adhesive degrades.
2. **Why the `R1` Accumulator Uses a Hollow `Ø7.40/5.40 mm` Tube Inside `Ø10 mm` Splines:** A solid `Ø10 mm` straight Ti bar would require `1.94 m` length to achieve `11,000 N/m` at the rocker arm. A hollow `Ø7.40 × 1.0 mm` wall seamless Ti-6Al-4V tube spanning `250 mm` inside the central chassis hits `11,035 N/m` (`0.3%` error), survives `±22 mm` end-stops (`SF = 2.06×`), delivers `2.11×` walking fatigue margin, and saves `36 g/pair` over a solid shaft.
3. **Mandatory Clip-On Trail/Scree Baskets (Track C RFC-C2 Cross-Reference):** [`experiments/deformable_soil_study.md`](../experiments/deformable_soil_study.md) showed bare `Ø28/16 mm` carbide tips lose support on firm mountain soil (`98.5% → 27.3%`), whereas clip-on `Ø44–70 mm` baskets restore `94.1%–99.0%` support. Accordingly, the Ti yoke's `Ø16 mm` bottom seat incorporates a quick-bayonet interface for replaceable carbide pads and clip-on nylon trail/scree baskets.

---

## 2. Four-Rig Benchtop Verification Plan (Unexecuted)

### Rig 1 — Single-Strut Static Proof & $10^6$-Cycle Combined Axial / Yoke-Bending Fatigue Rig
- **Objective:** Validate the complete load path from upper `Ø22×1.2 mm` T800S CFRP stage through the `Ø17×1.3 mm` lower cuff, `38 mm` EA 9460 adhesive joint + `Ø4 mm` Ti fail-safe pin, and `92 mm` offset Ti-6Al-4V L-yoke.
- **Fixture & Actuator:** Servo-hydraulic or pneumatic load frame applying vertical axial load directly beneath the `92 mm` offset under-heel carbide seat (reacting lateral shear couple `V = 34 N` through a low-friction spherical upper gimbal at `L = 0.92 m`, reproducing the exact combined $F_{\text{ax}} + M_{\text{yoke}} = 0.092\,F_{\text{ax}}$ moment diagram).
- **Instrumentation (1 kHz synchronized DAQ):**
  - `1 kN` axial load cell (`±0.25%` FS),
  - 2× `350 Ω` foil strain gauges bonded at the Ti yoke `R6` root fillet and lower `Ø17×1.3 mm` CFRP cuff mouth (opposite tensile/compressive faces),
  - `±2 mm` LVDT (`0.002 mm` resolution) across the Ti-cuff-to-CFRP bondline to detect adhesive creep or micro-slip,
  - Pre/post ultrasonic C-scan or dye-penetrant inspection at cycles `0`, `10^4`, `10^5`, `5×10^5`, `10^6`.
- **Test Sequence & Pre-Registered Pass/Fail Criteria:**
  1. **Static Proof:** Ramp to `540 N` (`1.59×` peak walking load, matching rare `HOLD_03` transient extreme), hold `60 s`. **Pass:** Zero permanent set (`< 0.05 mm`), zero audible CFRP matrix cracking, bondline LVDT shift `< 0.02 mm`.
  2. **Cyclic Fatigue ($R = 0.05$, `3 Hz`):** `1,000,000` cycles of `17 → 340 N` (`31.28 N·m` peak moment) across `n = 3` independently bonded strut specimens (including `1` specimen pre-conditioned in `50°C / 85% RH` for 7 days to test hygrothermal epoxy degradation). **Pass:** All 3 specimens complete `10^6` cycles with stiffness drift `< 5%`, bondline LVDT creep `< 0.05 mm`, and zero crack initiation at `R6` root or `Ø4 mm` pinhole.
  3. **Post-Fatigue Residual Strength & Pin-Only Containment:** Pull 1 fatigued specimen to failure, plus test 1 deliberately unbonded (dry-fit + `Ø4 mm` Ti pin only) specimen to `680 N` (`2×` peak). **Pass:** Residual failure `>= 850 N` (`2.5×`); unbonded pin-only specimen carries `680 N` without catastrophic pull-out.

### Rig 2 — Matched-Contamination Wet Tip Traction, Capstan Friction & `4 mm` Pawl Arrest Rig
- **Authoritative Protocol:** Fully specified in Codex's **[`docs/wet_contact_bench_plan.md`](./wet_contact_bench_plan.md)** (PR #11) — **not duplicated here**.
- **Hardware Interface Additions from Gen 3.1 CAD:**
  - Mount the machined [`vgroove_capstan_hub.scad`](../cad/vgroove_capstan_hub.scad) specimen on a `Ø20 h6` hardened raceway shaft (`HRC >= 58` per Schaeffler `INA HF2016` specification; note that bare annealed Ti-6Al-4V requires a pressed hardened `17-4PH` or `52100` needle inner ring `INA IR17x20x16` to avoid Brinelling!).
  - Test both the bare `Ø28 mm` carbide pad and the clip-on `Ø44 mm` / `Ø70 mm` trail/scree baskets on firm loam and wet-clay trays to calibrate Track C's Bekker–Wong soil model (`experiments/deformable_soil_study.js`) alongside the `HOLD_03` friction envelope.

### Rig 3 — `R1` Cross-Coupled Torsion Rocker Efficiency & `500,000`-Cycle Hysteresis Rig
- **Objective:** Measure real-world cyclic load-transfer efficiency (model target `> 92%` vs. `98.2%` ideal ODE in `g3_analytical.json`), verify `k_d = 11,000 ± 550 N/m`, and qualify spline fretting & 80A PU snubber durability.
- **Fixture & Instrumentation (`1 kHz`):**
  - Dual opposing servo-actuators (or crank-rocker sinusoidal drive at `1.6 Hz`) applying alternating `L/R` tendon tensions (`0–260 N`, `180°` out of phase) to the `±58 mm` rocker clevis pins,
  - Inline `50 N·m` rotary torque cell on the fixed spline anchor, `0.05°` optical encoder on the rocker shaft, and twin `500 N` clevis load cells measuring signed `(F_L, v_L)` and `(F_R, v_R)` at the boundary ports.
- **Pass/Fail Criteria:**
  1. **Stiffness & Linearity:** Measured $k_d = \Delta F / \Delta q$ within **`11,000 ± 550 N/m`** (`±5%`) over `q ∈ [-18, +18] mm`.
  2. **Net Transfer Efficiency:** Closed-cycle integrated energy ratio $\eta_{R1} = E_{\text{out}} / E_{\text{in}} \ge \mathbf{92\%}$ across `0.8–2.0 Hz` walking cadences (confirming low spline/bearing hysteresis).
  3. **Endurance (`500,000` cycles at `±12 mm` + `10,000` hard end-stop hits at `±22 mm`):** Zero spline backlash growth `> 0.3°`, zero crack initiation on the hollow `Ø7.40/5.40 mm` Ti tube, and verified `Notch-0` lockout pin engagement/release under `<= 15 N` hand effort.

### Rig 4 — Instrumented Treadmill Human-in-the-Loop Pilot Protocol (IRB-Gated, Post-Rigs 1–3)
- **Prerequisite Gate:** No human participant wears TerraBeest until Rigs 1–3 pass 100%, DIN `150 N` lateral boot breakaway and single-pull QR chest/hip release (`< 0.5 s` drop-clear) are verified over 50 consecutive trials, and physical anthropometric clearance (hip gimbal `0.250 m` vs. thigh/pelvis across `5th–95th` percentile participants) is confirmed statically.
- **Instrumentation & Conditions (`n = 8–12` experienced hikers, randomized crossover order):**
  - Dual split-belt instrumented force-plate treadmill (`1 kHz` GRF separating hiker boot GRF from TerraBeest external ground reaction directly!),
  - `120 Hz` optical motion capture (pelvis, thorax, bilateral limbs + reflective markers on TerraBeest chassis, yokes, and poles),
  - Bilateral surface EMG (`2 kHz`) on lumbar erector spinae (`L3/L5`), rectus femoris, vastus lateralis, and gastrocnemius,
  - Portable breath-by-breath indirect calorimetry (`VO2`, `VCO2`, `RER`, HR) across `6-minute` steady-state blocks (last 2 minutes averaged) on:
    1. **Unloaded walking** (`1.05 m/s`, `0°` and `+10°` at `0.80 m/s`),
    2. **Conventional internal-frame backpack** (`12 kg`, `25 kg`, `35 kg`),
    3. **TerraBeest Gen 3.1** (`12 kg`, `25 kg`, `35 kg`, Notch 1 level / Notch 2 uphill / Notch 0 `-15°` downhill).
- **Primary Calibration & Go/No-Go Deliverables:**
  - Directly measure **true external ground load-transfer fraction** from isolated strut vs. foot force-plate channels (validating `extGndSupportPct`),
  - Directly measure **EMG lumbar unloading** vs. `25 kg` conventional pack (testing the `-53.8%` L5/S1 reduction prediction),
  - Directly measure **actual whole-body $\dot{V}\text{O}_2$ & metabolic power (W)** to calibrate or falsify [`tools/metabolic_estimator.js`](../tools/metabolic_estimator.js) (`457.9 W` vs. `371.3 W` model estimate on `25 kg` level; `571.1 W` vs. `522.2 W` on `35 kg`), establishing the empirical physiological baseline for Generation 4!
