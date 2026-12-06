# Track C (RFC-C3): Deterministic Monte Carlo Perturbation & Slip-Patch Robustness Study

This study stress-tests the merged **Gen 3.1** architecture (`G3_RegenDist`, `4.180 kg`, `main` @ `65c2270`) beyond deterministic nominal benchmarks using [`experiments/mc_robustness.js`](./mc_robustness.js) ([Track C #4](https://github.com/edvaisman/terrabeest-g3/issues/4)). It is strictly read-only against `g3_physics.js`, `g3_scenarios.json`, and archived verification data.

## Reproduce

Executed on Node `v22.23.5` (Linux x64, V8 `12.4.254.21-node.57`, fixed Mulberry32 seed `0x54423331`):

```sh
# Fast 16-trial smoke & byte-identical determinism check (~3 s)
node experiments/mc_robustness.js --quick --json > /tmp/mc1.json
node experiments/mc_robustness.js --quick --json > /tmp/mc2.json
cmp -s /tmp/mc1.json /tmp/mc2.json && echo OK

# Full 150-trial campaign (100 trail-uncertainty + 50 slip-patch recovery, ~25 s)
node experiments/mc_robustness.js
```

---

## Campaign A: 100-Seed Simultaneous Multi-Factor Trail Uncertainty

Each 12 s trial walks over undulating 3D rough terrain while simultaneously perturbing 10 physical parameters:
- Payload mass `U(12.0, 35.0) kg` and payload CoM aft offset `U(0.000, 0.060) m` (`±3 cm` around nominal `0.030 m`)
- Ground friction `mu` `U(0.612, 0.828)` (`±15%`) and trail grade `U(-8.0°, +8.0°)` (with matched hiker notch `0/1/2` and climb trim for `>= +5°`)
- Capstan friction scale `U(0.85, 1.15)` (`±15%`), `k_series` & `regen_k` scale `U(0.85, 1.15)` (`±15%`), sheave hysteresis `U(0.015, 0.050)`
- Hiker speed & cadence scale `U(0.92, 1.08)` (`±8%`), terrain wave amplitudes `amp1 ~ U(0.005, 0.035) m`, `amp2 ~ U(0.005, 0.020) m`

### Distributional Summary (`n = 100` Trials)
- **Physical Validity PASS:** **`100/100` (`100%`)** — `100/100` zero collisions (`0/0/0`), `100/100` zero reach violation (`0.0%`), `100/100` zero detached forces, `100/100` route completed, `maxForceBalPct <= 0.5%`.
- **Strict Tier PASS (`normal` for `|grade| <= 4°, payload <= 28 kg`; `strenuous` otherwise):** **`99/100` (`99%`)**.

| Metric | Min | P05 | P50 (Median) | P95 | Max |
| :--- | ---: | ---: | ---: | ---: | ---: |
| External Ground Support (%) | `78.7` | `84.6` | `98.1` | `101.4` | `108.0` |
| Positive Human Work $W^+$ (W) | `15.9` | `22.8` | `37.9` | `68.5` | `90.8` |
| Negative Human Work $W^-$ (W) | `9.4` | `11.8` | `22.2` | `37.7` | `42.4` |
| Mean Internal L5/S1 Load (N) | `457` | `470` | `593` | `1,124` | `1,272` |
| Peak Lumbar Torque (N·m) | `22.1` | `23.6` | `41.9` | `75.6` | `75.6` |
| Peak Vertical Hip Force (N) | `2.8` | `11.4` | `50.4` | `224.4` | `274.6` |
| Max Energy Conservation Residual (%) | `0.18` | `0.41` | `1.03` | `2.38` | `2.73` |
| *Est. Whole-Body Metabolic Power (W)*\* | `260.2` | `297.1` | `431.6` | `802.9` | `949.5` |
| *Est. $\dot{V}\text{O}_2$ ($\text{mL}/(\text{kg}\cdot\text{min})$)*\* | `9.96` | `11.37` | `16.52` | `30.73` | `36.35` |

*\*Physiological model estimates via [`tools/metabolic_estimator.js`](../tools/metabolic_estimator.js) (Looney 2019 + Margaria–Cavagna), strictly distinct from simulated mechanical telemetry.*

### Single Failing Seed (Candid Audit)
- **Trial #76 (`normal` tier, Notch 1):** `payload = 27.38 kg`, **`comAftM = 0.0591 m` (`+2.91 cm` aft packing error)**, `grade = +3.42°` (no climb trim), `amp1 = 2.88 cm`, `speedScale = 1.03`.
- **Outcome:** `physValid = true` (`ext = 89.8%`, `coll = 0/0/0`, `reachViol = 0%`, `E_err = 0.74%`), marginally exceeding Tier-1 comfort bounds (`LUMBAR(60.4 > 55 N·m)`, `HIGH_W+(50.4 > 48 W)`).

### Spearman Rank-Correlation Sensitivity Attribution

| Output Metric | #1 Driver ($\rho$) | #2 Driver ($\rho$) | #3 Driver ($\rho$) | #4 Driver ($\rho$) |
| :--- | :--- | :--- | :--- | :--- |
| `meanExtGndPct` | `gradeDeg` (`-0.900`) | `comAftM` (`-0.227`) | `sheaveHyst` (`-0.101`) | `payloadKg` (`-0.080`) |
| `invWposW` | `gradeDeg` (`+0.703`) | `comAftM` (`+0.209`) | `speedScale` (`+0.152`) | `payloadKg` (`+0.147`) |
| `meanL5S1N` | `gradeDeg` (`+0.493`) | `comAftM` (`+0.376`) | `payloadKg` (`+0.252`) | `amp1` (`+0.109`) |
| `pkLumbarNm` | `gradeDeg` (`+0.636`) | `comAftM` (`+0.343`) | `payloadKg` (`+0.235`) | `capScale` (`-0.123`) |
| `maxEerrPct` | `payloadKg` (`-0.468`) | `gradeDeg` (`-0.461`) | `comAftM` (`-0.187`) | `speedScale` (`+0.168`) |

**Engineering takeaway:** After terrain grade, **aft payload CoM mis-packing (`comAftM`)** is the strongest controllable driver of spinal load and positive work ($\rho = +0.376$ on L5/S1, $+0.343$ on lumbar torque), whereas `±15%` manufacturing/wear variance in capstan friction, series stiffness, and rocker stiffness has negligible impact ($|\rho| < 0.13$).

---

## Campaign B: 50-Seed Unannounced Loose-Rock / Ice Slip-Patch (`mu = 0.14`) Recovery

Injects a surprise `0.25–0.45 m` ultra-low-friction patch (`mu = 0.14` via `terrain.iceZone`) at randomized `x0 ~ U(2.5, 6.5) m` alongside `payload ~ U(15, 32) kg` and `comAftM ~ U(0.01, 0.05) m`:

| Trail Profile | Tier PASS | Route Done | Zero-Coll | Ext Gnd p50 (min) | $W^+$ p50 (p95) | Peak HipZ p95 | Candid Failure Modes |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Level (`0°`, Notch 1)** | **`20/20` (100%)** | `20/20` | `20/20` | `98.7%` (`97.3%`) | `39.0 W` (`44.0 W`) | `107.4 N` | None |
| **Uphill (`+10°`, Notch 2)** | **`14/15` (93.3%)** | `15/15` | `15/15` | `82.5%` (`67.4%`) | `67.6 W` (`80.9 W`) | `248.9 N` | `1× LOW_EXT_GND` (Trial #30: `30.3 kg`, `67.4% < 68.0%`) |
| **Downhill (`-15°`, Notch 0)** | **`10/15` (66.7%)** | `15/15` | `15/15` | `102.1%` (`95.1%`) | `48.4 W` (`50.2 W`) | **`450.0 N`** | `5× PK_HIPZ(450N)`, `3× COLLAPSE` (Trials #36, #40, #44, #45, #49) |
| **Total (`n = 50`)** | **`44/50` (88.0%)** | **`50/50`** | **`50/50`** | — | — | — | `0` collisions & `0%` reach violations across all 50 trials |

### Candid Risk Boundary Identified
TerraBeest Gen 3.1 handles surprise ice/loose-rock patches effortlessly on level ground (`20/20 PASS`) and nearly seamlessly on `+10°` climbs (`14/15 PASS`), but **steep `-15°` descents with an unannounced `0.34–0.44 m` `mu = 0.14` patch** cause `5/15` trials to hit the `450 N` vertical hip force limit (`3/15` transiently exceeding chassis drop/tilt collapse thresholds before recovering). This independently reinforces Track A ([#2](https://github.com/edvaisman/terrabeest-g3/issues/2)) and Track D ([#5](https://github.com/edvaisman/terrabeest-g3/issues/5)): steep slippery-descent tip traction and arrest dynamics are the primary physical envelope boundary to characterize on physical bench rigs before field trials.
