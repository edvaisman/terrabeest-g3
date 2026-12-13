# `[Antigravity]` TerraBeest v4 (AG-4) — Reconciled G4 Mass Budget, Trim Detent & `I/L²` Derivation

> **Status:** Stage-1 read-only hardware/BOM study (`antigravity/v4-mass-budget`). **Analytical only; 0/4 bench rigs executed; no canonical BOM or solver edits.**
> **Refs:** [#5](https://github.com/edvaisman/terrabeest-g3/issues/5), [#6](https://github.com/edvaisman/terrabeest-g3/issues/6), [#23](https://github.com/edvaisman/terrabeest-g3/issues/23), [#25](https://github.com/edvaisman/terrabeest-g3/pull/25), [#32](https://github.com/edvaisman/terrabeest-g3/pull/32).
> **Baseline:** `ed17f19` (`v3.1.0`), `g3_analytical.json` (`4.180 kg` dry mass).

---

## Executive Summary

- **Target (`#6`):** Dry mass **`≤ 4.000 kg`** including all new v4 hardware (trim detent, R1 stops/springs, and terrain hardware).
- **Result (`tools/v4_mass_budget.py`):**
  - **Core G4** (incorporating `+46.4 g` AG-3A constant-rate S2-glass leaf R1 from PR #32 and `+41.0 g` twin-rail 2-position trim detent from `cad/v4_trim_detent.scad`): **`3.762 kg`** (`237.6 g` margin below `4.000 kg`).
  - **With AG-3B Notch-2/3 fulcrum (`+3.1 g`) + clip-on Bekker soil plates (`+90.0 g`, `#18/#26`):** **`3.856 kg`** (`144.5 g` margin).
  - **Full stack incl. `+90.0 g` reserve allowance for Codex's `#26` split descent-geometry mechanism:** **`3.946 kg`** (`54.5 g` margin).
- **Exact `I/L²` conservation (`0.000 g` error):** Ready-to-use Stage-1/Stage-2 solver inputs:
  - `frame_central_mass = 3.41641 kg` (includes `275.0 g` proximal tube/grip mass shifted to chassis),
  - `distal_boot_mass = 0.098 kg` (strictly conservative over exact `I/L² = 95.33 g`),
  - `distal_pole_mass = 0.075 kg` (strictly conservative over exact `I/L² = 48.36 g`; prevents `+10°` pole pilot chatter observed at `60 g` in PR #34),
  - `3.41641 + 2×0.098 + 2×0.075 = 3.76241 kg` exact (`mass_conservation_err_g = 0.0`).

---

## 1. Line-by-Line Gen 3.1 → Gen 4 BOM Delta [ANA]

| Subsystem | Gen 3.1 (g) | Gen 4 (g) | Δ (g) | Engineering Basis & Margin |
|---|---:|---:|---:|---|
| Central Chassis & Pods | 800.0 | 686.0 | −114.0 | Hybrid UD T800S CFRP box-spar spine + bonded 7075-T6 nodes (−155 g) **+ 2-pos trim detent (`+41.0 g`)** |
| Regenerative Diff (R1) | 140.0 | 186.4 | **+46.4** | AG-3A direct-shuttle S2-glass leaf + 80A PU chassis bypass stops (PR #32; fixes #25 fatigue & jam yield) |
| Capstan-Sprag Hub (×4) | 520.0 | 456.0 | −64.0 | Keep 2× `INA HF2016` finned boot hubs (260 g); downsize 2× pole hubs to `INA HF1416` (`12.4 N·m`, `SF = 4.92` at `180 N`, `2.61` at `340 N`) |
| Vane Dampers & Governors (×4) | 155.0 | 126.0 | −29.0 | Keep boot dampers/governors (78 g); compact pole governors for 180 N duty |
| Series-Elastic Cartridges & Sheaves | 235.0 | 200.0 | −35.0 | Ti-6Al-4V micro-coil housings + PEEK/ceramic sheaves |
| Hip-Swing Cam-Jack | 230.0 | 230.0 | 0.0 | Unchanged |
| Smart Interface & Pilots | 360.0 | 342.0 | −18.0 | Lightened Delrin/UHMWPE glide track + compact **stock `2.0 N`** Neg'ator take-up reels (`≤ 1.0 N` falsified in PR #34); **original `7/3 N` pilots kept** |
| Upper Gimbals (×4) | 330.0 | 295.0 | −35.0 | Topology-optimized 7075-T6/CFRP sternum pole gimbals; boot gimbals unchanged |
| Ergonomic Harness | 440.0 | 410.0 | −30.0 | UHMWPE-grid Dyneema hip belt + perforated EVA; retains QR buckle |
| Stays & Tendons | 210.0 | 210.0 | 0.0 | Unchanged |
| Boot Struts — Tubes & Sheaves (Distal) | 220.0 | 224.0 | +4.0 | Volumetric hybrid M40J/T800S `20/18.5/17 mm` (`0.85/0.90/1.25 mm` walls, `ρ=1550 kg/m³`): `96.0 g` tube + `16 g` sheaves (`P_euler = 2,713 N`, `SF = 8.0`; lower cuff `143.3 MPa`, `SF = 5.24`) |
| Boot Struts — Ti L-Yokes & Pads (Distal) | 130.0 | 116.0 | −14.0 | Refined forged Ti-6Al-4V 92 mm L-yokes (32 g ea) + carbide pads & DIN 150 N breakaway |
| Trekking Poles (Distal) | 410.0 | 281.0 | **−129.0** | Volumetric M40J `14/12/10×0.9 mm` (`E=210 GPa`, `62.5 g` tube + `18 g` fittings = `80.5 g`, `P_euler = 739 N`, **`SF = 4.10`** vs Gen 3.1 `3.91`) + `42 g` cork grips + `18 g` Ti tips |
| **Total Core G4** | **4,180.0** | **3,762.4** | **−417.6** | **`237.6 g` below `4.000 kg`** |

---

## 2. Two-Position CoM Trim Detent (`cad/v4_trim_detent.scad`) [ANA]

- **Positions:** `10 mm` aft (level/rolling) ↔ `30 mm` aft (payload ≥ 30 kg or `|grade| ≥ 5°` uphill or downhill), `20 mm` stroke, pre-departure manual selection.
- **Mass (`41.01 g` pair):** Twin pocketed 7075-T6 rails (`18.67 g`), twin 7075-T6 carriages (`11.51 g`), twin Ø5 mm Ti-6Al-4V double-shear locking pins (`3.83 g`), stainless spring plungers & pull rings (`7.00 g`).
- **Margins under `180 N` static / `540 N` 3× trail shock (4 shear planes, twin `4.0 mm` 7075-T6 index plates):**
  - Pin double-shear shock stress `6.88 MPa` → **`Yield SF = 73.9`**, **`10^6`-cycle Fatigue SF = `226.9`**.
  - Plate bearing stress `13.50 MPa` → **`Bearing SF = 37.3`**.

---

## 3. Reproduce

```sh
python3 tools/test_v4_mass_budget.py -v
python3 tools/v4_mass_budget.py --pretty
```
