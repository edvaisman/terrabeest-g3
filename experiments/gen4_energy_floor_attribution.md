# Generation 4 Research — Causal Energy-Floor Attribution & Passive Concept Screen

This read-only study ([`experiments/gen4_energy_floor_attribution.js`](./gen4_energy_floor_attribution.js)) decomposes **Gen 3.1** (`G3_RegenDist`, `4.180 kg`, `main` @ `7e36479`) positive and negative human work on `CORE_01_Level60s` (`38.3 W` / 20 s) and `HOLD_04_Heavy35kg` (`48.4 W`) by interface, gait phase, and Cartesian axis, then screens isolated and combined passive Generation 4 levers across Core and Holdout scenarios.

> **Scope Boundary:** Strictly read-only against `g3_physics.js`, `g3_scenarios.json`, and `MANIFEST_SHA256.txt`. All concept sweeps below are **simulated design probes** intended to anchor a cross-harness Generation 4 `[RFC]` before modifying canonical hardware parameters; hardware feasibility of lower pilot thresholds (`4 N` / `1.5 N`) and lower touchdown damping (`c_gnd = 15`) requires bench verification under Track D ([#5](https://github.com/edvaisman/terrabeest-g3/issues/5)).

---

## 1. Where Gen 3.1's Remaining `38.3 W` Actually Goes

| Scenario (20 s, `dt = 0.5 ms`) | $W^+$ (W) | $W^-$ (W) | Net (W) | Irreversible Sinks (W) | Top Interface Sources ($W^+$ / $W^-$) |
| :--- | ---: | ---: | ---: | ---: | :--- |
| **`CORE_01_Level60s` (25 kg, 0°)** | `38.29` | `24.79` | `13.49` | `13.16` (`imp=6.01, damp=3.82, slip=2.84`) | `torsoTrans (+14.82 / -11.50)`, `boot (+13.37 / -2.57)`, `hand (+8.80 / -5.89)`, `torsoRot (+1.29 / -4.83)` |
| **`HOLD_04_Heavy35kg` (35 kg, +3°)** | `48.42` | `21.21` | `27.20` | `10.64` (`imp=4.93, damp=3.03, cam=1.19, slip=0.86`) | `torsoTrans (+31.83 / -9.91)`, `boot (+10.60 / -1.68)`, `hand (+4.93 / -3.20)`, `torsoRot (+1.05 / -6.43)` |

### Three Causal Mechanisms Revealed by Phase & Axis Decomposition
1. **Static Pitch-Couple Surge Work (`chest_x = +21.29 W` vs. `hip_x = -20.36 W` on `CORE_01`):**
   - Because Gen 3.1's payload CoM sits `3.0 cm` aft (`pack_com_aft_offset = 0.030 m`) and `13.5 cm` above the hip, gravity exerts a constant `8.4 N·m` backward pitch torque reacted by an opposing `+20 N` forward chest force and `-20 N` aft hip force. While net translational work cancels at constant velocity, stride-to-stride torso pitch/surge modulation converts that static couple into **`14.82 W` positive / `11.50 W` negative torso work**.
2. **Stance-Phase Pilot Unlock Drag (`bootStance = +3.57 W` on `CORE_01`, `+2.93 W` on `HOLD_04`):**
   - `26.7%` of Gen 3.1's boot positive work occurs **before** swing begins, as the hiker lifts against the `7.0 N` (`boot_lift_thresh`) Bowden pilot-release threshold while the strut is still locked. (Pole stance work is already `0.01 W` thanks to the free-pivoting stance grip.)
3. **Recirculating Oscillation Dominates Irreversible Dissipation (`24.79 W` vs. `13.16 W`):**
   - Nearly **two-thirds** of `CORE_01`'s `38.29 W` positive work is not lost to friction or damping (`13.16 W`) — it replaces `24.79 W` of negative braking work absorbed half a stride earlier (`torsoTrans -11.50 W`, `handSwing -5.89 W`, `torsoRot -4.83 W`, `bootSwing -2.55 W`).

---

## 2. Controlled Single-Factor & Combined Passive Concept Screen (6-Scenario Cross-Audit)

Every concept was tested across `CORE_01` (20 s), `HOLD_04` (35 kg), `HOLD_05` (12 kg brisk), `CORE_04` (+10°), `CORE_05` (-20°), and `CORE_07` (45 cm log). Negative results are reported candidly alongside positive levers.

| Concept | Lvl $W^+$ / $W^-$ (Net) | Lvl Ext% | Lvl L5 | Lvl Met Gap\* | `HOLD_04` $W^+$ (Met Gap\*) | `HOLD_05` $W^+$ | 6-Scenario Gate |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **0. Gen 3.1 Baseline (`4.18 kg`)** | `38.3 / 24.8 (13.5)` | `98.5%` | `568 N` | `+84.0 W` | `48.4 (+49.0 W)` | `38.6 W` | **PASS** |
| `G4-1a` Softer Heel Pad (`k=12k, c=25`) | `36.7 / 25.8 (10.8)` | `96.9%` | `539 N` | `+78.0 W` | `49.4 (+52.8 W)` | `37.6 W` | **FAIL** (`DN`, `UP` `LOW_EXT_GND`) |
| **`G4-1b` Low-Loss Heel Pad (`c_gnd=15`)** | `36.9 / 24.0 (12.9)` | `98.5%` | `561 N` | `+77.7 W` | `48.0 (+48.6 W)` | `37.8 W` | **PASS** |
| **`G4-2a` Softer R1 Rocker (`k=7.5k, c=3`)** | `37.8 / 27.4 (10.3)` | `97.7%` | `567 N` | `+84.2 W` | **`44.5 (+30.1 W)`** | `37.5 W` | **PASS** |
| `G4-2b` Stiffer R1 Rocker (`k=15k, c=3`) | `38.2 / 23.5 (14.7)` | `98.8%` | `569 N` | `+82.6 W` | `55.5 (+82.9 W)` | `38.5 W` | **PASS** (hurts 35 kg) |
| `G4-3` Wider Torso Glide (`free_x=0.08, k=80`) | `39.7 / 26.2 (13.5)` | `98.1%` | `529 N` | `+90.2 W` | `46.6 (+39.4 W)` | `40.1 W` | **FAIL** (`UP:COLLAPSE`) |
| `G4-4a` Softer Swing Guidance (`k=420/320`) | `43.8 / 27.9 (15.9)` | `99.1%` | `579 N` | `+108.8 W` | `47.3 (+44.3 W)` | `53.1 W` | **FAIL** (`H5:HIGH_W+`) |
| **`G4-4b` Lower Pilot Thresholds (`4 / 1.5 N`)** | **`36.3 / 23.8 (12.4)`** | `99.0%` | `554 N` | `+75.0 W` | `47.3 (+45.2 W)` | **`36.1 W`** | **PASS** |
| `G4-5` Low-Loss Cartridge (`c_ser=8, h=1.2%`) | `38.7 / 24.9 (13.8)` | `98.2%` | `568 N` | `+85.7 W` | `46.8 (+42.0 W)` | `38.9 W` | **PASS** (marginal) |
| `G4-6` Zero-Aft CoM (`aft=0.00 m`) | `35.0 / 18.7 (16.3)` | `98.7%` | `490 N` | `+64.6 W` | `59.0 (+102.6 W)` | `34.8 W` | **FAIL** (`LOG:OBS_COLL(6)`) |
| `G4-7` Pole Hairspring (`k=1.8, c=0.12`) | `38.3 / 22.9 (15.4)` | `98.3%` | `558 N` | `+82.3 W` | `47.1 (+42.5 W)` | `37.5 W` | **PASS** (marginal) |
| **`G4-8a` Winning Combo (`1b + 2a + 4b`)** | **`34.3 / 25.9 (8.4)`** | `98.9%` | `558 N` | **`+68.8 W`** | **`43.3 (+26.8 W)`** | **`34.0 W`** | **PASS** |
| **`G4-8b` Winning Combo + Mild CoM (`0.015 m`)** | **`30.7 / 19.5 (11.2)`** | **`99.4%`** | **`510 N`** | **`+48.4 W`** | `51.0 (+64.6 W)` | **`32.1 W`** | **PASS (`13/14` full)** |

*\*Estimated whole-body metabolic gap vs. conventional backpack via [`tools/metabolic_estimator.js`](../tools/metabolic_estimator.js) (unvalidated physiological model).*

---

## 3. Full 14-Scenario & Multi-Timestep Verification of `G4-8b` (`30.6 W` Level)

- **14-Scenario Scorecard (`dt = 0.5 ms`):** **`13/14 PASS`** (`0/0/0` collisions across all 14 scenarios, including 300 s 5-min endurance `CORE_02_Level5min`: **`W+ = 30.2 W`, `ext = 99.4%`, `L5 = 511 N`, `E_err = 0.66%`**; `CORE_03_VarSpeed`: `26.2 W`; `HOLD_01_RoughBend30s`: `24.9 W`; `HOLD_05_Light12kgBrisk`: `32.1 W`; only `HOLD_03_WetMudDesc22` remains open per Track A).
- **Multi-Timestep Stability (`0.500 → 0.250 → 0.125 ms`, `0/0/0` collisions across all 12 runs):**
  - `CORE_01_Level60s` (15 s): `W+ = 30.7 → 31.0 → 31.6 W`, `ext = 99.5 → 99.3 → 99.3%`, `E_err = 0.39% → 0.12% → 0.13%` (PASS)
  - `CORE_05_Downhill20`: `W+ = 75.1 → 73.1 → 75.8 W`, `ext = 90.4 → 85.7 → 91.5%`, `E_err = 1.51% → 0.96% → 0.65%` (PASS)
  - `HOLD_04_Heavy35kg`: `W+ = 51.0 → 51.6 → 52.0 W`, `ext = 87.5 → 86.9 → 86.6%`, `E_err = 0.42% → 0.49% → 0.56%` (PASS)
  - `HOLD_05_Light12kgBrisk`: `W+ = 32.1 → 32.7 → 32.6 W`, `ext = 101.0 → 101.2 → 101.3%`, `E_err = 1.69% → 1.04% → 0.62%` (PASS)

---

## 4. Candid Trade-Offs & Physical Feasibility Caveats for Generation 4 RFC

1. **CoM Trade-Off (`G4-8a` vs. `G4-8b`):** `G4-8a` (`pack_com_aft = 0.030 m`) achieves TerraBeest's best heavy-load performance (`HOLD_04` 35 kg: `W+ = 43.3 W`, estimated metabolic gap just `+26.8 W`, within `~5%` of conventional 35 kg pack parity!), whereas `G4-8b` (`0.015 m`) cuts 25 kg level walking to `30.6 W` (`L5 = 511 N`) at the cost of narrowing `CORE_04` climb support (`87.9% → 73.7%`) and raising `HOLD_04` (`43.3 → 51.0 W`). A **grade/load-indexed mechanical trim rail** captures both regimes without compromising either.
2. **Physical Feasibility Checks Required Before Adoption:**
   - **`ground_c = 15 N·s/m`:** Lower touchdown damping represents a higher-resilience elastic outsole/carbide mount on rigid rock, NOT soft soil (where Bekker–Wong plastic compaction dominates). Must not be treated as a free assumption on natural dirt trails.
   - **`boot_lift_thresh = 4.0 N` / `pole_lift_thresh = 1.5 N`:** Lower pilot release thresholds save `2.0–2.5 W` cleanly in nominal walking, but must be stress-tested against false-unlocking on rough trails (Campaign A/B Monte Carlo) and on Rig 2's assembled capstan release bench test (`docs/wet_contact_bench_plan.md`).
   - **Fundamental Passive Floor:** Even combining all valid passive levers (`30.6 W` level, `~8–11 W` net dissipation), remaining limb-swing guidance (`~17 W` boot+hand swing) and torso coupling still leave `~+48 W` estimated metabolic overhead on level 25 kg walking (`~+27 W` on heavy 35 kg). Crossing **true metabolic parity on 25 kg level ground (`W+ <= 17.1 W`)** likely requires either fundamentally lower-inertia linkages / clutched swing disengagement or empirical indirect calorimetry (Rig 4) showing higher human gait economy than the conservative Margaria–Cavagna estimate.
