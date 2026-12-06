# Track C (RFC-C2): Opt-In Bekker–Wong + Janosi–Hanamoto Deformable Soil & Scree Study

This study documents the opt-in elastoplastic deformable-terrain contact extension added to [`g3_physics.js`](../g3_physics.js) (activated strictly when `terrain.soilModel === 'bekker'`) and evaluated via [`experiments/deformable_soil_study.js`](./deformable_soil_study.js) ([Track C #4](https://github.com/edvaisman/terrabeest-g3/issues/4)).

> **Scientific Integrity & Baseline Guarantee:**
> 1. All 14 canonical scenarios in `g3_scenarios.json` omit `soilModel` and execute the exact unmodified rigid-ground branch (`0.00e+0` HTML/CLI parity, `100% [MATCH]` on `node tools/verify_frozen_replay.js --diagnostic-runtime --full` across all 84 archived rows, convergence, sensitivity, traces, and waterfall).
> 2. Soil constants below are literature reference values from Wong (*Theory of Ground Vehicles*, 4th ed., 2008) — **unvalidated by TerraBeest benchtop hardware testing** (see [`docs/wet_contact_bench_plan.md`](../docs/wet_contact_bench_plan.md)).

---

## 1. Constitutive Model & Exact Plastic Energy Accounting

For any tip $i \in \{0..3\}$ contacting base terrain with vertical depth $z = z_{\text{gnd}}(x, y) - z_{\text{tip}} > 0$ and surface normal $\hat{n}$ ($n_z > 0$):

1. **Bekker–Wong Elastoplastic Normal Sinkage:**
   - Persistent plastic rut depth $z_{p,i} \ge 0$ is tracked per tip during contact and reset cleanly to $0$ upon liftoff ($z \le 0$, where stored elastic energy is already zero).
   - Trial elastic force $F_{\text{trial}} = k_{\text{unload}} \max(0, z - z_{p,i})$ is compared against the Bekker loading envelope for tip radius $b_i$ and area $A_i = \pi b_i^2$:
     $$F_{\text{bekker}}(z) = A_i \left(\frac{k_c}{b_i} + k_\phi\right)(z\,n_z)^n$$
   - When $F_{\text{trial}} > F_{\text{bekker}}(z)$, plastic yield advances $z_{p,i}^{\text{new}} = \max(z_{p,i},\; z - F_{\text{bekker}}(z)/k_{\text{unload}})$, transferring exact discrete elastic potential energy into the irreversible compaction ledger `st.E_soil_plastic`:
     $$\Delta E_{\text{soilPlastic}} = \frac{1}{2} k_{\text{unload}}\left[(z - z_{p,i})^2 - (z - z_{p,i}^{\text{new}})^2\right] n_z \ge 0$$
   - Unloading/reloading follows $F_{\text{el}} = k_{\text{unload}}(z - z_{p,i})$ with damping $-c_{\text{soil}} v_n$ and work-conjugate elastic potential $\frac{1}{2} k_{\text{unload}}(z - z_{p,i})^2 n_z$.
2. **Janosi–Hanamoto Shear-Displacement Traction:**
   - Integrates tangential contact slip $j_i \leftarrow j_i + v_{t,i}\,dt$, bounding tangential force by:
     $$F_{t,\max}(j_i) = \left[(A_i + A_{\text{lug},i})\,c + F_n \tan\phi \cdot \left(1 + 1.5\,\mathbb{I}_{A_{\text{lug}}>0}\min(1, z_{p,i}/0.02)\right)\right]\left(1 - e^{-(j_0 + j_i)/K_s}\right)$$

---

## 2. Bearing-Area Crossover Across Soil Types (`G3_RegenDist` Gen 3.1, `dt = 0.5 ms`)

Literature soil presets (Wong 2008):
- **`firm_loam`:** $k_c = 5.3\text{ kN/m}^{n+1},\; k_\phi = 1515\text{ kN/m}^{n+2},\; n = 0.70,\; c = 1.7\text{ kPa},\; \phi = 29^\circ,\; K_s = 25\text{ mm}$
- **`loose_scree`:** $k_c = 0.99\text{ kN/m}^{n+1},\; k_\phi = 1528\text{ kN/m}^{n+2},\; n = 1.10,\; c = 1.0\text{ kPa},\; \phi = 28^\circ,\; K_s = 25\text{ mm}$
- **`wet_clay_mud`:** $k_c = 13.2\text{ kN/m}^{n+1},\; k_\phi = 692\text{ kN/m}^{n+2},\; n = 0.50,\; c = 4.1\text{ kPa},\; \phi = 13^\circ,\; K_s = 15\text{ mm}$

Tip configurations:
- **`carbide_std`:** `Ø28 mm` boot pad (`6.16 cm²`) / `Ø16 mm` pole ferrule (`2.01 cm²`)
- **`mud_basket`:** `Ø44 mm` boot basket (`15.2 cm²`) / `Ø36 mm` pole basket (`10.2 cm²`)
- **`scree_plate`:** `Ø70 mm` detachable boot footplate (`38.5 cm²`) / `Ø60 mm` trekking-pole powder/scree basket (`28.3 cm²`)
- **`basket_lug`:** `scree_plate` + passive `6 / 3 cm²` shear lug face

| Scenario | Soil | Tip Config | Ext Gnd (%) | $W^+$ (W) | $P_{\text{soilPlastic}}$ (W) | $P_{\text{gndFric}}$ (W) | Max Sinkage Boot / Pole (cm) | Mean L5/S1 (N) | Coll | $E_{\text{err}}$ (%) |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :---: | ---: | :---: | ---: |
| `CORE_01_Level60s` (15 s) | `rigid` | `carbide_std` | `98.5` | `38.3` | `0.00` | `0.08` | `0.0 / 0.0` | `561` | `0` | `0.80` |
| `CORE_01_Level60s` (15 s) | `firm_loam` | `carbide_std` | `27.3` | `38.7` | `5.79` | `1.04` | `1.9 / 8.6` | `773` | `0` | `1.28` |
| `CORE_01_Level60s` (15 s) | `firm_loam` | `mud_basket` | `94.1` | `42.1` | `6.71` | `1.73` | `1.3 / 3.3` | `560` | `0` | `0.64` |
| `CORE_01_Level60s` (15 s) | `firm_loam` | **`scree_plate`** | **`99.0`** | **`38.5`** | `0.81` | `1.46` | **`0.0 / 0.6`** | **`562`** | `0` | `0.93` |
| `CORE_01_Level60s` (15 s) | `loose_scree` | `carbide_std` | `7.2` | `32.2` | `2.02` | `0.39` | `2.5 / 9.3` | `856` | `0` | `2.15` |
| `CORE_01_Level60s` (15 s) | `loose_scree` | `mud_basket` | `17.5` | `37.3` | `3.63` | `0.55` | `2.3 / 6.4` | `822` | `0` | `1.58` |
| `CORE_01_Level60s` (15 s) | `loose_scree` | `scree_plate` | `45.0` | `39.0` | `4.61` | `1.14` | `1.8 / 3.9` | `702` | `0` | `1.20` |
| `CORE_01_Level60s` (15 s) | `wet_clay_mud` | `carbide_std` | `40.0` | `169.6` | `3.70` | `12.48` | `1.3 / 6.2` | `781` | `0` | `0.86` |
| `CORE_01_Level60s` (15 s) | `wet_clay_mud` | `mud_basket` | `52.5` | `163.5` | `0.29` | `18.70` | `0.1 / 0.5` | `833` | `0` | `0.68` |
| `CORE_01_Level60s` (15 s) | `wet_clay_mud` | **`scree_plate`** | **`96.4`** | **`55.0`** | `0.00` | `12.56` | **`0.0 / 0.0`** | **`608`** | `0` | `0.46` |
| `CORE_04_Uphill10` (15 s) | `rigid` | `carbide_std` | `87.1` | `77.1` | `0.00` | `0.11` | `0.0 / 0.0` | `1,179` | `0` | `1.19` |
| `CORE_04_Uphill10` (15 s) | `firm_loam` | `carbide_std` | `17.7` | `64.7` | `3.77` | `0.85` | `2.0 / 7.8` | `1,026` | `0` | `1.29` |
| `CORE_04_Uphill10` (15 s) | `firm_loam` | `mud_basket` | `51.1` | `71.6` | `2.87` | `1.47` | `1.1 / 2.7` | `1,207` | `0` | `1.44` |
| `CORE_04_Uphill10` (15 s) | `firm_loam` | **`scree_plate`** | **`71.2`** | `74.8` | `0.11` | `2.29` | **`0.0 / 0.2`** | `1,234` | `0` | `1.42` |
| `CORE_04_Uphill10` (15 s) | `loose_scree` | `scree_plate` | `20.9` | `63.0` | `2.84` | `0.86` | `1.9 / 4.0` | `1,003` | `0` | `1.34` |
| `HOLD_03_WetMudDesc22` (16 s) | `rigid` (`mu=0.55`) | `carbide_std` | `41.3` | `49.5` | `0.00` | `10.28` | `0.0 / 0.0` | `649` | `0` | `3.54` |
| `HOLD_03_WetMudDesc22` (16 s) | `wet_clay_mud` | `carbide_std` | `18.6` | `48.0` | `0.84` | `4.02` | `0.6 / 0.6` | `795` | `0` | `3.64` |
| `HOLD_03_WetMudDesc22` (16 s) | `wet_clay_mud` | `scree_plate` | `34.6` | `46.1` | `0.00` | `18.37` | `0.0 / 0.0` | `775` | `0` | `3.78` |
| `HOLD_03_WetMudDesc22` (16 s) | `wet_clay_mud` | `basket_lug` | `37.3` | `46.1` | `0.00` | `22.76` | `0.0 / 0.0` | `778` | `0` | `3.77` |

---

## 3. $O(dt)$ Energy Conservation Verification Under Plastic Sinkage (10 s)

| Case | `dt = 0.500 ms` ($E_{\text{err}}$ / Ext / $z_{p,B}$) | `dt = 0.250 ms` ($E_{\text{err}}$ / Ext / $z_{p,B}$) | `dt = 0.125 ms` ($E_{\text{err}}$ / Ext / $z_{p,B}$) | Force Balance |
| :--- | :---: | :---: | :---: | :---: |
| `CORE_01` / `loose_scree` / `carbide_std` | `1.93%` / `7.2%` / `2.46 cm` | `1.39%` / `7.3%` / `2.29 cm` | **`0.88%`** / `7.4%` / `2.31 cm` | `0.00%` |
| `CORE_01` / `wet_clay_mud` / `mud_basket` | `0.66%` / `53.4%` / `0.10 cm` | `0.36%` / `54.0%` / `0.12 cm` | **`0.25%`** / `54.4%` / `0.12 cm` | `0.00%` |
| `HOLD_03` / `wet_clay_mud` / `basket_lug` | `3.57%` / `37.5%` / `0.00 cm` | `2.41%` / `36.7%` / `0.00 cm` | **`1.48%`** / `37.0%` / `0.00 cm` | `0.00%` |

---

## 4. Key Engineering Findings for Generation 4 & Track D

1. **Mandatory Tip Bearing-Area Finding (Invisible in Rigid-Ground Simulation):** On ordinary firm mountain soil (`firm_loam`), bare `Ø28 / Ø16 mm` carbide ferrules punch `1.9 / 8.6 cm` into the ground before building lock load, collapsing level ground support from `98.5% → 27.3%`. Clip-on trail/scree baskets (`Ø44–70 mm` boot pad, `Ø36–60 mm` pole basket) completely restore support (**`94.1%–99.0%`**, `W+ = 38.5–42.1 W`) at negligible distal mass (`~18–25 g` glass-filled nylon per basket).
2. **Candid Loose-Scree Limitation:** On deep cohesionless loose scree/sand (`n = 1.1`, `c = 1.0 kPa`), even `Ø70 / Ø60 mm` baskets sink `1.8 / 3.9 cm` and transfer only `45.0%` level (`20.9%` uphill `+10°`) — proving TerraBeest requires snowshoe-scale footplates for deep dry sand/scree.
3. **Steep Wet Clay (`-22°`):** Because wet clay's internal friction angle ($\phi = 13^\circ \implies \tan\phi = 0.231$) is far below the slope tangent ($\tan 22^\circ = 0.404$), surface cohesion alone peaks at `37.3%` support, confirming that steep wet clay requires mechanical penetration into a firmer sub-layer (crampon/spike bite) verified on Track D physical soil trays (`docs/wet_contact_bench_plan.md`).
