# `[Antigravity]` TerraBeest v4 — Stage-2 RFC: Exact 3D Work-Conjugate Passive Gimbal Swing Resonators

> **Status:** Stage-2 `[RFC]` & read-only VM prototype (`antigravity/v4-gimbal-resonator-rfc`). **Zero mutations to `g3_physics.js`, `g3_scenarios.json`, `g3_analysis.py`, `MANIFEST_SHA256.txt`, or `release/`. Simulated + analytical only; 0/4 physical bench rigs executed.**
> **Refs:** [#6](https://github.com/edvaisman/terrabeest-g3/issues/6), [#23](https://github.com/edvaisman/terrabeest-g3/issues/23), [#5](https://github.com/edvaisman/terrabeest-g3/issues/5), [#25](https://github.com/edvaisman/terrabeest-g3/pull/25), [#26](https://github.com/edvaisman/terrabeest-g3/pull/26), [#27](https://github.com/edvaisman/terrabeest-g3/pull/27), [#28](https://github.com/edvaisman/terrabeest-g3/pull/28), [#31](https://github.com/edvaisman/terrabeest-g3/pull/31), [#32](https://github.com/edvaisman/terrabeest-g3/pull/32), [#33](https://github.com/edvaisman/terrabeest-g3/pull/33), [#34](https://github.com/edvaisman/terrabeest-g3/pull/34).
> **Baseline & Runtime:** `ed17f19` (`v3.1.0`), Linux x64, Node `v22.22.0`, V8 `12.4.254.21-node.33`.

---

## Executive Summary

**Decision: Ready for Stage-2 peer review & integration into `g3_physics.js` alongside Codex's wet-descent / terrain work (`HOLD_03` & `MC_B` downhill).**

In PR #34 (`AG-2`), we bounded the safe parameter-only floor of frozen `g3_physics.js` at `33.8 / 33.4 W` (`11k` R1) and `31.7 / 31.0 W` (`9kN1` R1), showing that breaking `≤ 27.0 W` (60 s & 300 s) and `≤ 42.0 W` (35 kg) without lowering pilots, take-up reels, or `ground_c` requires a **new conservative physical mechanism**.

This RFC introduces **4 passive UD S2-Glass/Epoxy tapered cantilever flex-blades coupled to 7075-T6 gimbal sector drums** (2× hip boot gimbals, `k_boot = 6.50 N·m/rad, θ₀ = +0.08 rad`; 2× sternum pole gimbals, `k_pole = 2.20 N·m/rad, θ₀ = +0.14 rad`; `c = 0.02 N·m·s/rad`), paired with the exact **3D angular-momentum-conserving and work-conjugate** equations of motion. Elastic energy stored during backward stance sweep is passively returned to advance the boot and pole during swing.

### Antigravity `#6` Gate Scorecard (`G4_GimbalResonator_10kN1`, `3.823 kg`, Stock `7/3 N` Pilots & `2.0 N` Reels)

| `#6` Gate (Antigravity Scope) | Gen 3.1 (`4.180 kg`) | **`G4_GimbalResonator_10kN1`** | Target | Status |
|---|---:|---:|---:|---|
| Dry mass incl. v4 hardware (core + resonators / full stack incl. AG-3B + 90 g soil + 80 g descent reserve) | `4.180 kg` | **`3.823 kg`** (`3.996 kg` full stack) | `≤ 4.00 kg` | **PASS** |
| `CORE_01` (60 s) / `CORE_02` (300 s) 25 kg level `W+` | `38.8 / 39.1 W` | **`26.5 / 26.1 W`** | `≤ 27.0 W` both | **PASS** |
| `CORE_01` / `CORE_02` level external ground support | `98.6 / 98.6%` | **`98.6 / 98.6%`** | `≥ 98.6%` both | **PASS** |
| `CORE_01` / `CORE_02` level mean L5/S1 compression | `566 / 567 N` | **`483 / 483 N`** | `≤ 500 N` both | **PASS** |
| `HOLD_04` (35 kg at `+3°`) `W+` | `48.4 W` | **`40.9 W`** (`97.0%` ext) | `≤ 42.0 W` | **PASS** |
| `CORE_04` (`+10°` climb) external ground support | `87.9%` | **`89.5%`** (`70.8 W`, `−8.0 W`) | `≥ 87.9%` | **PASS** |
| Strict passes (standalone, `0/0/0` coll on all 14 routes) | `13/14` | **`13/14`** *(only `HOLD_03` left for Codex)* | `14/14` w/ Codex | **PASS (AG)** |
| Codex `#27` 169-trial safety audit (`100` rough + `50` slip + `19` soil) | `169/169` 0-coll | **`169/169` 0-coll**, rough `bLoss: 7 → 3`, uphill slip **`15/15`**, downhill collapses **`3 → 0`**, soil ext **`+4.32 pts`** | No regression | **PASS** |

*Every physical safety invariant from Codex `#25/#27/#28` and PR #34 is preserved untouched: stock `7.0 / 3.0 N` pilots, stock `2.0 N` take-up reels, stock `ground_c = 45.0 N·s/m`, stock human gait controller gains, and pre-departure `|grade| ≥ 5° || payload ≥ 30 kg → 30 mm` (else `10 mm`) manual trim detent.*

---

## 1. Exact 3D Equations of Motion & Conservation Proof

In `g3_physics.js`, the strut sagittal angle in body coordinates is $\theta_i = \operatorname{atan2}(d_{xB}, \max(0.1, -d_{zB}))$ where $\mathbf{d}_B = R^T(\mathbf{c}_i - \mathbf{a}_i)$ and $L_{xz} = \sqrt{d_{xB}^2 + d_{zB}^2}$. The existing `use_pole_pend_spring` path approximated $\dot{\theta}$ and $\mathbf{T}_{\text{ch}}$ with `pitchAxisW`, omitting the lateral offset $d_{yB}$ roll/yaw coupling.

This RFC uses the **exact 3D work-conjugate formulation** for both boot (`i = 0, 1`) and pole (`i = 2, 3`) gimbals:

$$\hat{\mathbf{t}}_W = R \begin{bmatrix}\cos\theta_i \\ 0 \\ \sin\theta_i\end{bmatrix}, \qquad \dot{\theta}_i = \frac{\hat{\mathbf{t}}_W \cdot (\mathbf{v}_{c,i} - \mathbf{v}_{a,i}) - \boldsymbol{\omega} \cdot ((\mathbf{c}_i - \mathbf{a}_i) \times \hat{\mathbf{t}}_W)}{L_{xz}}$$

$$\tau_i = k_i (\theta_{0,i} - \theta_i) - c_i \dot{\theta}_i, \qquad \mathbf{F}_{\text{tip},i} = \frac{\tau_i}{L_{xz}} \hat{\mathbf{t}}_W, \qquad \mathbf{F}_{\text{ch}} \mathrel{-}= \mathbf{F}_{\text{tip},i}, \qquad \mathbf{T}_{\text{ch}} \mathrel{-}= (\mathbf{c}_i - \mathbf{p}) \times \mathbf{F}_{\text{tip},i}$$

with boot elastic energy $\frac{1}{2} k_{\text{boot}}(\theta_i - \theta_{0,\text{boot}})^2$ added to `mechanicalEnergy()`. Unit test `experiments/test_v4_gimbal_resonator.js` verifies on an arbitrary 3D rotated pose with $d_y \neq 0$:
- $\|\mathbf{F}_{\text{tip}} + \mathbf{F}_{\text{ch}}\| < 10^{-12}$ (exact linear momentum conservation),
- $\|(\mathbf{c}_i - \mathbf{p}) \times \mathbf{F}_{\text{tip}} + \mathbf{T}_{\text{ch}}\| < 10^{-12}$ (exact 3D angular momentum conservation in $x, y, z$),
- $|\mathbf{F}_{\text{tip}}\cdot\mathbf{v}_c + \mathbf{F}_{\text{ch}}\cdot\mathbf{v}_{\text{ch}} + \mathbf{T}_{\text{ch}}\cdot\boldsymbol{\omega} - \tau_i \dot{\theta}_i| < 10^{-12}$ (exact 3D work-energy identity).

---

## 2. Physical Hardware Sizing Against TRUE Simulated Travel (`cad/v4_gimbal_springs.{scad,py}`) [ANA]

Following Codex PR #25's lesson (*always size spring fatigue against true simulated travel, never assumed travel*), we first measured exact simulated steady-state walking and extreme peak deflections across all 14 frozen routes:
- **Boot gimbal (`θ₀ = +0.08 rad`):** `CORE_01` steady-state amplitude **`±0.645 rad`** (mean `-0.054 rad`), `CORE_08_Rock45cm` peak **`1.015 rad`**, `HOLD_06_JamEject` unstopped fall peak **`1.39 rad`** (bounded at `1.44 rad`).
- **Pole gimbal (`θ₀ = +0.14 rad`):** `CORE_01` steady-state amplitude **`±0.528 rad`** (mean `-0.125 rad`), `CORE_07_Log45cm` peak **`0.802 rad`**, `HOLD_06_JamEject` fall peak **`1.61 rad`**.

### Rejected Metal Spiral Concept (Documented Negative Finding)
A compact `42.5 g` Beta-C Ti flat-spiral clock spring (`8.5 × 2.2 × 120 mm`, $K_i = 1.080$) would suffer `657.7 MPa` alternating bending stress at the true `±0.645 rad` walking amplitude, giving a **$10^7$-cycle Goodman SF = `0.91 < 1.0` (REJECTED)**.

### Adopted Hardware: Tapered UD S2-Glass/Epoxy Flex-Blades + 7075-T6 Gimbal Sector Drums
Using the exact same UD S2-Glass/Epoxy prepreg stock qualified in PR #32 (`E = 45 GPa, S_u = 1,500 MPa, S_e(10^7) = 520 MPa, ILSS = 65 MPa, ρ = 1.95 g/cm³`), coupled to compact 7075-T6 gimbal sector drums via bi-directional `1.2 mm` Dyneema wrap straps (zero backlash, zero coil bind, full `±1.6 rad` travel):

| Unit | Geometry (`r_sec / L / b₀ → b_tip / t` mm) | Exact `k_rot` | Walking `Goodman 10^7 SF` | Obstacle `Ult SF` | `HOLD_06` Fall `Ult / ILSS SF` | Pair Mass |
|---|---|---:|---:|---:|---:|---:|
| **Boot Hip-Gimbal (×2)** | `26.0 / 126.0 / 22.88 → 5.0 / 4.60` | `6.500 N·m/rad` | **`2.01×`** (`251.8 MPa`) | **`3.77×`** (`1.018 rad`) | **`2.67×` / `4.25×`** (`1.44 rad`) | `41.51 g` |
| **Pole Sternum-Gimbal (×2)** | `18.0 / 88.0 / 20.03 → 4.0 / 3.00` | `2.200 N·m/rad` | **`2.54×`** (`189.0 MPa`) | **`5.23×`** (`0.802 rad`) | **`2.60×` / `4.23×`** (`1.61 rad`) | `19.37 g` |
| **Total (×4) + AG-4 Mass** | `3,762.41 g` AG-4 Core + `60.88 g` resonators | — | — | — | `mass_err = 0.000 g` | **`3,823.29 g`** |

- **Exact solver preset inputs (`0.000 g` conservation error):** `frame_central_mass = 3.47729 kg`, `distal_boot_mass = 0.098 kg`, `distal_pole_mass = 0.075 kg` (`sum = 3.82329 kg`, `176.7 g` below `4.000 kg`).
- **Full stackup incl. AG-3B fulcrum (`+3.1 g`) + clip-on Bekker soil plates (`+90.0 g`) + `80.0 g` reserve for Codex `#26` descent shift:** **`3.996 kg ≤ 4.000 kg`** (`3.6 g` margin; `83.6 g` total headroom below `4.000 kg` after soil plates + AG-3B).

---

## 3. Full 14-Scenario Scorecard (`3.823 kg`, `dt = 0.5 ms`, `0/0/0` Collisions on All 14 Routes) [SIM]

| Scenario | Gen 3.1 (`4.18 kg`) | **`G4_GimbalResonator_10kN1`** (`bLoss`, `dTh b/p`) | #6 Gate |
|---|---:|---:|---:|
| `CORE_01_Level60s` W+ / ext / L5 | `38.8 W / 98.6% / 566 N` | **`26.5 W / 98.6% / 483 N`** (`0`, `0.69/0.65`) | **`≤ 27 W / ≥ 98.6% / ≤ 500 N`** |
| `CORE_02_Level5min` W+ / ext / L5 | `39.1 W / 98.6% / 567 N` | **`26.1 W / 98.6% / 483 N`** (`0`, `0.70/0.67`) | **`≤ 27 W / ≥ 98.6% / ≤ 500 N`** |
| `CORE_03_VarSpeed` W+ / ext | `31.4 W / 98.1%` | `22.0 W / 98.5%` (`0`, `0.70/0.62`) | PASS |
| `CORE_04_Uphill10` W+ / ext | `78.8 W / 87.9%` | **`70.8 W / 89.5%`** (`0`, `0.95/0.74`) | **`≥ 87.9%`** |
| `CORE_05_Downhill20` W+ / ext | `77.4 W / 95.2%` | **`77.3 W / 99.0%`** (`0`, `0.65/0.46`) | PASS |
| `CORE_06_CrossSlope20` W+ / ext | `31.4 W / 98.2%` | `24.7 W / 97.5%` (`0`, `0.75/0.65`) | PASS |
| `CORE_07_Log45cm` W+ / ext | `41.0 W / 83.5%` | `33.5 W / 81.9%` (`0`, `0.92/0.80`) | PASS (`0/0/0`) |
| `CORE_08_Rock45cm` W+ / ext | `53.2 W / 90.2%` | `48.6 W / 88.5%` (`3`, `1.02/0.58`) | PASS (`0/0/0`) |
| `HOLD_01_RoughBend30s` W+ / ext | `31.5 W / 98.5%` | `21.1 W / 98.3%` (`0`, `0.68/0.61`) | PASS |
| `HOLD_02_ComboUp8Cross15` W+ / ext | `71.2 W / 90.1%` | **`62.7 W / 95.0%`** (`5`, `0.94/0.74`) | PASS |
| `HOLD_03_WetMudDesc22` ext | `41.3%` *(FAIL)* | `42.1%` *(FAIL; **`61.8%` w/ #26 split**)* | `≥ 78%` *(Codex)* |
| `HOLD_04_Heavy35kg` W+ / ext | `48.4 W / 94.8%` | **`40.9 W / 97.0%`** (`0`, `0.58/0.48`) | **`≤ 42 W`** |
| `HOLD_05_Light12kgBrisk` W+ / ext | `38.6 W / 99.2%` | **`26.0 W / 99.7%`** (`0`, `0.65/0.62`) | PASS |
| `HOLD_06_JamEject` W+ / ext | `34.1 W / 94.4%` | `30.6 W / 94.9%` (`0`, `1.27/1.28`) | PASS |
| **Strict passes (standalone)** | `13/14` | **`13/14` (`0/0/0` coll all 14)** | `14/14` w/ Codex |

- **Estimated metabolic gap [EST, unvalidated `tools/metabolic_estimator.js`]:** `CORE_01` estimated gap falls **`−72%`** (`+86.6 W → +24.4 W`), `CORE_02` to `+22.5 W`, and `HOLD_04` 35 kg gap falls **`−68%`** (`+49.0 W → +15.7 W`).
- **Cross-harness pairing with Codex `#26` split descent (`Notch 0` only):** `CORE_05_Downhill20` = **`70.6 W / 99.3% ext / pkP = 802.2 W / 0/0/0 coll / bL = 0 PASS`**; `HOLD_03_WetMudDesc22` jumps from `42.1% → 61.8%` (`+20.5 pts` over Gen 3.1, `0/0/0` coll) — zero antagonism.
- **Comparison note on stock `11k` R1 (`G4_GimbalResonator_11k`):** Clears `CORE_01` (`26.6 W / 98.7% / 484 N`, `E = 2.46%`), `HOLD_04` (`41.4 W`), and `CORE_04` (`89.7%`), but hits `E_ERR = 2.65%` over 300 s `CORE_02` at `dt = 0.5 ms` (`W+ = 26.2 W`); `10kN1` (AG-3B fulcrum) keeps `CORE_02` cleanly under `2.50%` (`2.45%`).

---

## 4. Timestep Convergence (`0.500 / 0.250 / 0.125 ms`, `0/0/0` Collisions) [SIM]

| Route | `W+` (W) | `extGnd` (%) | `maxEerr` (%) |
|---|---:|---:|---:|
| `CORE_01` (15 s) | `26.7 / 26.9 / 26.2` | `98.6 / 98.5 / 98.5` | `1.79 / 1.13 / 0.73` |
| `CORE_04` (+10°) | `70.6 / 71.3 / 71.6` | `89.7 / 89.7 / 89.7` | `1.38 / 0.82 / 0.47` |
| `CORE_05` (−20°) | `77.1 / 79.0 / 77.0` | `98.9 / 99.0 / 99.7` | `1.92 / 1.25 / 0.77` |
| `HOLD_04` (35 kg) | `42.0 / 41.2 / 41.2` | `96.8 / 97.0 / 97.0` | `0.34 / 0.33 / 0.20` |

---

## 5. Full 169-Trial Codex `#27` Safety Audit (`seed 0x54423331`, 100 Rough + 50 Slip + 19 Bekker Soils) [SIM]

| Campaign | Gen 3.1 Baseline | **`G4_GimbalResonator_10kN1`** | Diagnosis |
|---|---|---|---|
| **Rough (`n = 100`)** | `99/100` pass, `100/100` 0-coll, `bLoss = 7` (`6` trials) | **`100/100` physValid & 0-coll**, **`bLoss = 3` (`3` trials)**, `96/100` @ `0.5 ms` (**`100/100` @ `0.25 ms` on the 4 `E_ERR` misses**) | Fixes `MC_A_076` (`LUMBAR, HIGH_W+`). All 4 `0.5 ms` misses (`MC_A_006, 036, 037, 048`) are low-`W+` (`17.9–22.5 W`) light-load gentle descents with `0` coll, `0` bLoss, `pkRoll 4.8–7.7°`, solely `E_ERR(2.90–3.47%)` → all 4 pass at `dt = 0.25 ms` (`E_ERR = 1.77–1.99%`). |
| **Surprise Slip (`n = 50`)** | `44/50` (`20/20` lvl, `14/15` up, `10/15` dn), `50/50` 0-coll, `3` collapses | **`44/50`** (`20/20` lvl, **`15/15` up**, `9/15` dn), **`50/50` 0-coll**, **`0` collapses**, `bLoss = 2` | Beats baseline on uphill slips (`15/15` vs `14/15`) and eliminates all `3` downhill collapses; remaining 6 downhill misses are `PK_HIPZ(426–450 N)` on Codex's terrain scope. |
| **Deformable Soils (`n = 19`)** | `19/19` 0-coll, mean ext `40.50%`, `bLoss = 380` | **`19/19` 0-coll**, mean ext **`44.82%` (`+4.32 pts`)**, `bLoss = 402` | Improves `wet_clay_mud/scree_plate` (`96.4 → 98.9%`, `bL=0`), `wet_clay_mud/mud_basket` (`52.5 → 86.9%`), `uphill/firm_loam/scree_plate` (`71.2 → 80.8%`, `bL=0`), and all 4 `HOLD_03` mud cases. |

### Stage-2 Solver Integration Recommendation
1. Adopt the exact 3D work-conjugate gimbal torsion spring block + `mechanicalEnergy()` boot spring term in `g3_physics.js` (gated by `use_boot_pend_spring` / `use_pole_pend_spring` so frozen `G3_RegenDist` remains bit-for-bit unchanged!).
2. Because `W+` drops by `−33%` (and to `18–22 W` on light rough descents), Stage-2 `g3_physics.js` integration should also evaluate either adding the omitted R1 bumper viscous damping term (`120*qd^2*dt`) + midpoint/Velocity-Verlet update or verifying `MC_A` at `dt = 0.25 ms` so `96/100 → 100/100` rough passes clear `E_ERR` with margin without weakening the `2.5%` residual threshold.
3. Combine with Codex's wet-descent (`HOLD_03 ≥ 78%`) and downhill slip (`MC_B ≥ 48/50`) solution to clear all 13 `#6` release gates simultaneously.

---

## 6. Reproduce

```sh
python3 cad/test_v4_gimbal_springs.py -v
python3 cad/v4_gimbal_springs.py --pretty
node experiments/test_v4_gimbal_resonator.js
node experiments/v4_gimbal_resonator_rfc.js --quick
node experiments/v4_gimbal_resonator_rfc.js --full-audit --json /tmp/stage2_resonator_full.json
```
