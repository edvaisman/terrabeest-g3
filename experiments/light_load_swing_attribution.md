# Track B: Light-load brisk swing-work attribution (`HOLD_05_Light12kgBrisk`)

The frozen `HOLD_05_Light12kgBrisk` failure (`49.2 W > 48.0 W` Tier-1 positive-work limit at `dt = 0.5 ms`) is a **real, timestep-invariant pole-swing lever & distal-inertia effect**, not an integration artifact. Comparing `HOLD_05_Light12kgBrisk` (`12 kg`, `1.22 m/s`, `1.72 Hz`, `49.2 W`) against `CORE_01_Level60s` (`25 kg`, `1.05 m/s`, `1.60 Hz`, `40.8 W`), virtually 100% of the `+8.4 W` increase occurs in **pole-swing hand work** (`handPos: 12.4 → 21.0 W`, `+8.6 W`; `handNeg: 9.6 → 16.8 W`), while boot (`14.3 → 14.6 W`) and torso translational work (`12.8 → 13.1 W`) remain nearly unchanged. [Track B (#3)](https://github.com/edvaisman/terrabeest-g3/issues/3) · [Master Roadmap (#6)](https://github.com/edvaisman/terrabeest-g3/issues/6)

## Reproduce

From the repository root on the pinned Node `22.22.0` runtime (or pass `--diagnostic-runtime` on Node `22.23.5`, Linux x64, V8 `12.4.254.21-node.57`, verified byte-identical to `22.22.0` in #10):

```sh
node experiments/light_load_swing_attribution.js > /tmp/terrabeest-track-b.json
sha256sum -c MANIFEST_SHA256.txt
```

The script first verifies exact archived replay of both `CORE_01_Level60s` and `HOLD_05_Light12kgBrisk` against `g3_results_summary.json`, records SHA-256 hashes of all canonical inputs, and evaluates every perturbation on in-memory copies without altering the frozen release package.

## Phase and force-channel work decomposition (`dt = 0.5 ms`)

| Channel / Phase (W) | `CORE_01_Level60s` (`25 kg`, `1.05 m/s`, `1.60 Hz`) | `HOLD_05_Light12kgBrisk` (`12 kg`, `1.22 m/s`, `1.72 Hz`) | Delta (`HOLD_05 − CORE_01`) |
| --- | ---: | ---: | ---: |
| Total incremental positive work `invWposW` | `40.8` | `49.2` | **`+8.4`** |
| Total incremental negative work `invWnegW` | `27.4` | `34.2` | `+6.8` |
| Net mechanical work `netWorkW` | `13.4` | `15.0` | `+1.6` |
| Torso translational `W+` / `W−` | `12.8 / 7.3` | `13.1 / 4.1` | `+0.3 / −3.2` |
| Torso rotational `W+` / `W−` | `1.2 / 7.7` | `0.4 / 8.8` | `−0.8 / +1.1` |
| Boot total `W+` / `W−` | `14.3 / 2.9` | `14.6 / 4.5` | `+0.3 / +1.6` |
| — Boot swing `W+` / stance `W+` | `10.70 / 3.63` | `10.63 / 3.95` | `−0.07 / +0.32` |
| **Hand total `W+` / `W−`** | **`12.4 / 9.6`** | **`21.0 / 16.8`** | **`+8.6 / +7.2`** |
| — Hand swing `W+` / stance `W+` | `12.40 / 0.02` | `21.00 / 0.04` | `+8.60 / +0.02` |
| — Hand axial lift `W+` / lateral swing `W+` | `3.03 / 9.52` | `3.53 / 17.91` | `+0.50 / +8.39` |
| — Hand sternum-gimbal reaction `W+` / `W−` | `4.47 / 5.29` | `9.07 / 8.32` | **`+4.60 / +3.03`** |
| — Hand distal-tip acceleration `W+` / `W−` | `8.54 / 4.92` | `12.80 / 9.36` | **`+4.26 / +4.44`** |
| Mean pole swing force (N) | `17.91` | `25.24` | `+7.33` |
| Mean grip lever fraction `f_g = d_grip / L` | `0.2587` | `0.2584` | `−0.0003` |
| Gimbal reaction amplification `(1 − f_g) / f_g` | `2.865×` | `2.869×` | `+0.004×` |

**Physical mechanism:** Because the hand grip sits at `pole_grip_dist = 0.33 m` along a `~1.28 m` pole (`f_g ≈ 0.258`), accelerating the `0.105 kg` distal pole tip laterally at brisk `1.72 Hz` cadence requires a hand force scaled by `1 / f_g = 3.87×` and injects a `(1 − f_g) / f_g = 2.87×` reaction impulse into the upper sternum gimbal (`9.07 W` positive / `8.32 W` negative work against the `16.04 kg` light-load chassis moving at `1.22 m/s`). Almost none of the hand work (`0.04 W`) occurs in planted stance; `99.8%` occurs during swing, and `85.3%` is lateral swing tracking rather than axial pilot release (`3.53 W`).

## Timestep ladder on `HOLD_05_Light12kgBrisk`

All distal-inertia interventions preserve exact `4.480 kg` dry mass (`frame_central_mass` adjusted identically to the distal tip delta). Cells report `W+ (W) / E_err (%)`; a dagger (`†`) marks runs passing all Tier-1 normal gates (`W+ <= 48.0 W`, `E_err <= 2.5%`, `ext >= 78.0%`, zero collisions).

| Step (ms) | Frozen control | Exact `I/L²` pole (`0.0826 kg`) | Ergonomic grip (`0.38 m`) | Take-up reel (`1.0 N`) | Pole pendulum spring (`k=1.5`) | Combined passive probe |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `1.0000` | `49.5 / 5.79` | `40.5 / 6.46` | `42.4 / 6.30` | `48.7 / 5.97` | `47.0 / 5.89` | `36.6 / 6.70` |
| **`0.5000`** | **`49.2 / 2.49`** | **`41.0 / 2.80`** | **`42.7 / 2.72`** | **`48.5 / 2.73`** | **`47.7 / 2.48†`** | **`37.5 / 2.68`** |
| `0.2500` | `49.8 / 1.47` | `40.9 / 1.64†` | `42.1 / 1.65†` | `48.8 / 1.28` | `47.1 / 1.43†` | `37.0 / 1.39†` |
| `0.1250` | `49.8 / 0.82` | `40.7 / 0.88†` | `41.9 / 0.94†` | `48.6 / 0.90` | `47.1 / 0.72†` | `37.1 / 0.66†` |
| `0.0625` | `49.4 / 0.37` | `40.6 / 0.53†` | `41.9 / 0.47†` | `48.7 / 0.48` | `47.1 / 0.44†` | `36.4 / 0.33†` |

### Key Causal & Numerical Findings

1. **Frozen `HIGH_W+` persists across every timestep rung.** As `E_err` converges monotonically $O(\Delta t)$ from `5.79%` down to `0.37%`, frozen `HOLD_05` positive work stays locked at `49.2–49.8 W`.
2. **Distal pole inertia and grip lever ratio dominate.** Removing the artificial `+22.4 g` conservative pole-tip inertia padding already identified in `g3_analysis.py` (`0.105 → 0.0826 kg`, conserving `4.480 kg` total dry mass) drops `W+` by **`−8.2 W`** (`49.2 → 41.0 W` at `0.5 ms`, `40.6 W` at `0.0625 ms`). Moving `pole_grip_dist` from `0.33 m` to `0.38 m` drops `W+` by **`−6.5 W`** (`49.2 → 42.7 W` at `0.5 ms`, `41.9 W` at `0.0625 ms`). Combined, they drop `HOLD_05` `W+` by **`−11.7 W`** (`37.5 W` at `0.5 ms`, `36.4 W` at `0.0625 ms`).
3. **Negative result on take-up reel tension alone.** Halving `takeup_reel_force` (`2.0 → 1.0 N`) saves only `0.7 W` (`49.2 → 48.5 W`), fails `HIGH_W+` at every timestep rung, and introduces a `PK_PWR(862 W)` spike on `CORE_05_Downhill20`. It should NOT be used as the primary Track B lever.
4. **Energy-ledger denominator interaction at `dt = 0.5 ms`.** In the released v3.0.0 solver, `exact_IL2_pole_inertia`, `ergonomic_grip_38cm`, and `combined_passive_probe` all PASS cleanly from `dt = 0.25 ms` through `0.0625 ms`, yet register `E_err = 2.68–2.80%` (above `2.50%`) at `dt = 0.5 ms`. Step-level diagnostics show why: cutting `W+` and `W−` by `~15–20 W` shrinks `Escale = W_pos + W_neg + E_diss + 250`, exposing an existing pre-step velocity overcount in `Eimpact` and `EmechDamp` (which use `v_old` instead of post-step midpoint `0.5 * (v_old + v_new)` like `W_total`, `Efric`, and `regen` already do).

## Cross-scenario audit (`dt = 0.5 ms`, released v3.0.0 solver)

| Intervention | Core Fast Pass | Total Coll | `CORE_01` (15s) `W+` / `E_err` | `CORE_05` `E_err` / Coll | `HOLD_04` `35 kg` `W+` | `HOLD_05` `12 kg` `W+` / `E_err` | Failures at `dt = 0.5 ms` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| `frozen_control` | `7/7` | `0` | `41.5 W / 1.87%` | `2.94% / 0` | `50.6 W` | `49.2 W / 2.49%` | `HOLD_05: HIGH_W+` |
| `exact_IL2_pole_inertia` | `7/7` | `0` | `38.6 W / 1.94%` | `3.39% / 0` | `52.7 W` | `41.0 W / 2.80%` | `HOLD_05: E_ERR(2.80%)` |
| `ergonomic_grip_38cm` | `7/7` | `0` | `39.2 W / 1.81%` | `2.89% / 0` | `48.9 W` | `42.7 W / 2.72%` | `HOLD_05: E_ERR(2.72%)` |
| `low_drag_takeup_1N` | `6/7` | `0` | `41.6 W / 1.74%` | `3.20% / 0` | `50.8 W` | `48.5 W / 2.73%` | `CORE_05: PK_PWR(862W)`, `HOLD_05: HIGH_W+, E_ERR` |
| `pole_pend_spring` | `7/7` | `0` | `40.0 W / 1.93%` | `2.94% / 0` | `48.5 W` | `47.7 W / 2.48%` | None (`9/9` pass) |
| `combined_passive_probe` | `6/7` | `0` | `35.9 W / 1.75%` | `3.54% / 0` | `49.9 W` | `37.5 W / 2.68%` | `CORE_05: E_ERR(3.54%)`, `HOLD_05: E_ERR(2.68%)` |

## Engineering handoff

1. **First (`antigravity/accounting-parity-fixes`):** Fix the zero-trajectory-change energy-ledger and analytical parity items — sloped-ground conjugate PE (`g3_physics.js`), post-step midpoint dissipation accounting (`Eimpact`, `EmechDamp`, `Ehyst` matching `W_total` and `Efric`), and capstan gain cap parity (`g3_analysis.py` ↔ `g3_physics.js`).
2. **Second (`antigravity/track-b-swing-efficiency`):** Implement the first-principles tapered T800S CFRP lower pole + ergonomic grip lever (`~0.37–0.38 m`) with full structural buckling/bending stress and exact `I/L²` mass conservation (`mass_conservation_err_g === 0.0`) in `g3_analysis.py`, keeping `takeup_reel_force` conservative (`>= 1.5–2.0 N`) to avoid downhill peak-power spikes, and re-verify all 14 scenarios + 4-level convergence.
