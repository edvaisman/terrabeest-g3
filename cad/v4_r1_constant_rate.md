# `[Antigravity]` TerraBeest v4 (AG-3) — Constant-Rate R1 Alternative, Elastica Sizing & Bumper-Work Audit

> **Status:** Stage-1 read-only study (`antigravity/v4-r1-constant-rate`). **Analytical and simulated only; 0/4 bench rigs executed; no solver promotion.**
> **Refs:** [#5](https://github.com/edvaisman/terrabeest-g3/issues/5), [#6](https://github.com/edvaisman/terrabeest-g3/issues/6), [#23](https://github.com/edvaisman/terrabeest-g3/issues/23), [#25](https://github.com/edvaisman/terrabeest-g3/pull/25), [#28](https://github.com/edvaisman/terrabeest-g3/pull/28).
> **Baseline:** `ed17f19` (`v3.1.0`), Linux x64, Node `v22.22.0`, V8 `12.4.254.21-node.33`. Original `7.0 / 3.0 N` pilot thresholds, `ground_c = 45 N·s/m`, and `pack_com_aft_offset = 0.030 m` are preserved throughout.

---

## Executive Summary

1. **Why a physical R1 redesign is mandatory even at stock `11,000 N/m`:** Independent confirmation of `#25` shows that Gen 3.1's *own* `7.40/5.40 mm` hollow Ti-6Al-4V tube has `Goodman SF = 1.01` on `CORE_01` (`+23.11 mm`), `Yield SF = 0.98` on `HOLD_06` jam (`+41.38 mm`), and `+6.96%` Rig-3 secant stiffening at 18 mm (outside `±5%`). Metal helical coils meeting the full travel envelope require **`231.7 g/pair` (Beta-C Ti)** to **`426.0 g/pair` (Ti-6Al-4V)** for the coils alone before housings or stops.
2. **Proposed AG-3 hardware (`cad/v4_r1_constant_rate.scad` / `.py`):** A **direct-shuttle tapered UD S2-Glass/Epoxy uniform-stress cantilever leaf spring** (`L = 232 mm`, total `250 mm < 260 mm` spine) paired with **independent 80A PU chassis bumper stops** at `±22 mm` (bypassing stop loads directly into the 7075-T6 spine). Exact nonlinear Euler–Bernoulli elastica integration confirms:
   - **`+0.72%` Rig-3 secant deviation at 18 mm** (10× flatter than straight arm; well inside `±5%`),
   - **`Goodman 10^6-cycle SF = 1.86–1.92`** across the full simulated `CORE_01` walking envelope (`±23.1–25.9 mm`),
   - **`Jam Yield SF = 3.29–4.23`** at `37.6–41.4 mm` (`HOLD_06`), and **`ILSS SF ≥ 16.7`**,
   - **Honest pair mass: `186.4 g/pair`** (`+46.4 g` vs Gen 3.1's `140 g` BOM) at stock `11,000 N/m`, or **`189.5 g/pair`** (`+49.5 g`, incl. `12 g` Notch-2/3 fulcrum cam) for `9,000 N/m` Notch 1 → `11,006 N/m` Notch 2/3. Must be offset inside `antigravity/v4-mass-budget` to clear `≤ 4.00 kg`.
3. **Critical negative finding (travel-stop coupling):** Opening `regen_max_q` from `22 → 30/35 mm` at `7,500 / 6,000 / 5,000 N/m` *worsens* level effort (`37.6 → 42.1 W`) and triggers **`LUMBAR(56–57 N·m)`** / **`LOW_EXT_GND(70.5%)`** failures. The PR #22 `7,500 N/m` gain was not a pure soft linear spring—it relied on riding the `±22 mm` (`40,000 N/m + 120 N·s/m`) bumper stop for `26.8%` of `CORE_01` and `39.4%` of `HOLD_04`.
4. **Two solver-integration caveats for Stage 2:**
   - `g3_physics.js` lines 1429–1448 apply the bumper force (`40,000 N/m + 120 N·s/m`) without logging bumper damping into `EmechDamp` or bumper elastic energy into `elasticNow`. Below we measure that omitted bumper dissipation (`0.006 W` stock → `0.846 W` on `N1_k7500_q22 HOLD_04` → `0.993 W / 785 N / 7.52 J` on `HOLD_06`).
   - The leaf + direct shuttle has lower equivalent moving inertia (`m_regen_eq = 0.014 kg` vs solver `0.140 kg`). Lowering `regen_m` to `0.02 kg` in the current explicit Euler integrator causes `E_ERR = 4.08%` (`FAIL`) on `HOLD_04` (`C_BUMP * dt / m > 2`); Stage 2 must either sub-step / semi-implicitly integrate `qRegen` or keep `m_eff ≥ 0.05 kg`.

---

## 1. Architecture Comparison Against Full Simulated Travel Envelopes [ANA]

Material basis: Ti-6Al-4V (`G=44 GPa`, `Sy=508 MPa`, `Se=260 MPa`, identical to `#25`); Beta-C Ti (`G=39 GPa`, `Sy=680 MPa`, `Se=340 MPa`); UD S2-Glass/Epoxy (`E=50 GPa`, `Sy=1200 MPa`, `Se=360 MPa`, `ILSS=55 MPa`, `ρ=1.96 g/cm³`).

| Architecture | $k_0$ (N/m) | 18 mm Rig-3 dev | `CORE_01` Goodman SF | `HOLD_04` Goodman SF | `HOLD_06` Jam Yield SF | Pair mass (g) | Δ vs G3 `140 g` |
|---|---:|---:|---:|---:|---:|---:|---:|
| Gen 3.1 `7.40/5.40` Ti tube (straight arm) | 11,034.7 | `+6.96%` ✗ | `1.01` ✗ | `0.91` ✗ | `0.98` ✗ | 140.0 (BOM) | `0.0 g` |
| Rejected `#25` `6.80/5.10` Ti tube (straight arm) | 7,507.4 | `+6.96%` ✗ | `0.94` ✗ | `0.94` ✗ | `1.21` ✗ | 131.2 | `-8.8 g` |
| Optimal Ti-6Al-4V helical coils (Wahl) | 11,000 / 7,500 | `0.0%` | `1.91 / 1.82` | — | `2.02 / 2.45` | `426 / 336` *(coils only)* | `+286 / +196 g+` |
| Optimal Beta-C Ti helical coils (Wahl) | 11,000 / 7,500 | `0.0%` | `1.85 / 1.82` | — | `2.00 / 2.51` | `232 / 194` *(coils only)* | `+92 / +54 g+` |
| **AG-3A S2-Glass leaf + shuttle (`26.34×8.20`)** | **11,000.0** | **`+0.72%` ✓** | **`1.87` ✓** | `1.73` | **`3.29` ✓** | **`186.4`** | **`+46.4 g`** |
| **AG-3B S2-Glass leaf + Notch-2/3 fulcrum (`25.99×7.70`)** | **8,998.9 → 11,006.1** | **`+0.72%` ✓** | **`1.86` ✓** | **`1.80` ✓** | **`3.53` ✓** | **`189.5`** *(incl. 12 g cam)* | **`+49.5 g`** |
| **AG-3C S2-Glass leaf ref (`27.81×7.10`)** | **7,499.3** | **`+0.72%` ✓** | **`1.86` ✓** | **`1.85` ✓** | **`4.23` ✓** | **`177.0`** | **`+37.0 g`** |

- **AG-3A per-side breakdown (`93.20 g`):** UD S2-Glass leaf `66.05 g` (`232 mm` active + `18 mm` clamp = `250 mm`), pocketed 7075-T6 linear shuttle + ceramic roller `7.67 g`, twin 7075-T6 clamp plates `12.16 g`, 80A PU chassis bypass stops `1.32 g`, 2× M4 Ti bolts + Notch-0 lockout pin `6.00 g`.
- **AG-3B Notch-2/3 fulcrum:** Shifting the root support forward `19.6 mm` on Notch 2/3 (`L_climb = 212.4 mm`) restores `k = 11,006.1 N/m` with `climb_peak_flex = 195.0 MPa` (`Goodman SF = 1.85` at `CORE_04`'s `19.87 mm` excursion).

---

## 2. Notch-Indexed Simulation & Unlogged Bumper-Work Audit [SIM]

All runs keep original `7.0 / 3.0 N` pilots, `ground_c = 45 N·s/m`, `pack_com_aft_offset = 0.030 m`, `4.180 kg`. Non-Notch-1 scenarios (`CORE_04 +10°`: `87.9%`, `CORE_05 -20°`: `95.2%`, `HOLD_03`: `41.3%`) are byte-identical to Gen 3.1 by construction because the Notch-1 selector leaves Notch 0/2/3 at stock `11,000 N/m`.

| Config (`k` / `q_stop`) | `CORE_01` W+ / ext / L5 | `CORE_01` bPk / >stop / bmpW | `HOLD_04` 35 kg W+ / ext | `HOLD_04` bPk / >stop / bmpW | `HOLD_06` bmpPkF / E / W | Verdict (Notch 1) |
|---|---:|---:|---:|---:|---:|---|
| `G3_stock` (`11k / 22mm`) | `38.8 W / 98.6% / 566 N` | `22.61 mm / 0.31% / 0.006 W` | `48.4 W / 94.8%` | `24.61 mm / 5.08% / 0.055 W` | `785 N / 7.52 J / 0.993 W` | PASS |
| `N1_k9000_q22` (`9k / 22mm`) | `37.5 W / 98.5% / 559 N` | `23.66 mm / 9.84% / 0.091 W` | `46.0 W / 93.4%` | `24.87 mm / 27.07% / 0.382 W` | `764 N / 7.27 J / 0.506 W` | PASS |
| `N1_k7500_q22` (`7.5k / 22mm`) | `37.6 W / 98.0% / 558 N` | `24.86 mm / 26.78% / 0.325 W` | `44.8 W / 94.0%` | `25.94 mm / 39.44% / 0.846 W` | `435 N / 1.74 J / 0.592 W` | PASS *(ext < 98.6%)* |
| **`N1_k7500_q30` (`7.5k / 30mm`)** | **`42.1 W / 97.3% / 559 N`** | `32.21 mm / 9.07% / 0.129 W` | `46.2 W / 88.4%` | `32.25 mm / 10.03% / 0.249 W` | `54 N / 0.03 J / 0.005 W` | **FAIL `LUMBAR(56/57 N·m)`** |
| **`N1_k6000_q30` (`6k / 30mm`)** | `43.0 W / 96.0% / 557 N` | `33.40 mm / 40.2%` | `39.7 W / 80.4%` | `33.64 mm / 47.3%` | — | **FAIL `LUMBAR(57 N·m)`** |
| **`N1_k5000_q35` (`5k / 35mm`)** | `38.1 W / 91.3% / 549 N` | `38.66 mm / 47.2%` | **`37.2 W / 70.5%`** | `38.80 mm / 51.7%` | — | **FAIL `LOW_EXT_GND(70.5%)`** |

### Key Conclusions for Next Design Decisions
1. **Do NOT soften R1 alone to chase `27 W`:** With original pilots and damping, `N1_k7500_q22` only saves `1.2 W` on `CORE_01` while dropping support from `98.6% → 98.0%` (below the v4 gate) and riding the bumper `26.8%–39.4%` of the stride (`0.846 W` unlogged bumper heat on 35 kg).
2. **Adopt AG-3A (`11,000 N/m`, `+46.4 g`) or AG-3B (`9k/11k`, `+49.5 g`) as the structural R1 baseline in `antigravity/v4-mass-budget`:** Both eliminate the straight-arm stiffening and fix the Gen 3.1 walking-fatigue and jam-yield deficits inside the 260 mm spine, with Rig 3 still required to measure real S2-glass lamina fatigue, shuttle friction, and 80A PU hysteresis.

---

## 3. Reproduce

```sh
python3 cad/test_v4_r1_constant_rate.py -v
node experiments/v4_r1_notch_rate.js --configs G3_stock,N1_k9000_q22,N1_k7500_q22,N1_k7500_q30 --json /tmp/r1_bumper.json
python3 cad/v4_r1_constant_rate.py --sim-json /tmp/r1_bumper.json --pretty
```
