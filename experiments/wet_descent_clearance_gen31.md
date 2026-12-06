# Wet Descent Clearance Re-Audit — Gen 3.1 (`boot_pivot_y = 0.250 m`, `4.180 kg`)

This report re-executes Codex's per-step clearance audit ([`wet_descent_clearance.js`](./wet_descent_clearance.js), PR #11) on the merged **Gen 3.1** baseline (`main` @ `31c64f4`, PR #15) across all **15 primary replays (`2,976,000` steps, `dt = 0.500 → 0.03125 ms`)**. Codex's original v3.0.0 audit ([`wet_descent_clearance.md`](./wet_descent_clearance.md)) is preserved untouched as the historical `boot_pivot_y = 0.240 m` baseline record. [Track A](https://github.com/edvaisman/terrabeest-g3/issues/2) · [PR #11](https://github.com/edvaisman/terrabeest-g3/pull/11) · [PR #15](https://github.com/edvaisman/terrabeest-g3/pull/15)

## Key Findings

1. **Zero collisions across all 15 replays (`2,976,000` steps):** Moving the hip gimbal outboard by `+10 mm` (`boot_pivot_y: 0.240 → 0.250 m`, keeping `0.50 m` span inside the `0.53 m` saddle pods) eliminates **100%** of the proximal boot-tube/thigh overlaps observed in v3.0.0 (`-2.78` to `-5.83 mm`, `42–153 ms` exposure) across every tested timestep down to `0.03125 ms`.
2. **Large positive signed clearance on `frozen` and `higher_boot_traction`:** Minimum thigh margin jumps from `-5.83 mm` (v3.0.0) to **`+49.05 to +49.51 mm`** on `higher_boot_traction` (`0.72 / 0.55`), shifting the closest geometric pair from the proximal thigh to the distal `right_boot_tube_shin` (`+39.50 to +39.58 mm`, rock-steady across a `16×` timestep refinement).
3. **Why Track A still requires Track D bench data:** On `higher_boot_traction (0.72 / 0.55)`, support stabilizes cleanly across all 5 timesteps at **`68.43%–68.82%`** (below the `78%` `HOLD_03` threshold, with `0` descent-valve activations). On `higher_tip_traction (0.72 / 0.72)`, signed clearance remains positive everywhere (**`+7.41` to `+15.16 mm`**, `0` collisions), but the descent valve trips (`9,984–80,278` steps) and support varies between **`74.63%` and `87.16%`** across timesteps. Measured wet-contamination tip and capstan curves from [`docs/wet_contact_bench_plan.md`](../docs/wet_contact_bench_plan.md) remain required before selecting any Track A wet-mud hardware change.

## Reproduce

Executed on Node `v22.23.5` (Linux x64, V8 `12.4.254.21-node.57`) with `--diagnostic-runtime` (exact input SHA-256 prefixes: `g3_physics.js = e39da985e730`, `g3_scenarios.json = e800baeac9d7`, `g3_runner.js = e83eb5dea2be`, `g3_results_summary.json = 47c3817fd0e5`):

```sh
node experiments/wet_descent_clearance.js --diagnostic-runtime > /tmp/gen31-clearance.json
sha256sum -c MANIFEST_SHA256.txt
```

Per-step `assert.equal(humanCollisionSteps, sim.st.collStrutHuman)` and the canonical `0.5 ms` frozen replay assertion (`assert.deepEqual(summary, frozen)`) passed across all 15 runs.

## 5-Timestep Clearance & Traction Matrix (Gen 3.1 vs. v3.0.0)

| Step (ms) | Tip friction case | Support (%) | Peak hip force (N) | Max $E_{\text{err}}$ (%) | Valve steps | Coll episodes (Exposure) | Min overall clearance (mm, pair) | Min thigh clearance (mm) | v3.0.0 min clearance (mm) |
| ---: | :--- | ---: | ---: | ---: | ---: | :---: | :--- | ---: | ---: |
| `0.5` | Frozen (`0.55 / 0.55`) | `41.06` | `361.5` | `3.544` | `0` | `0 (0.000 ms)` | `+39.53` (`right_boot_tube_shin`) | `+45.19` | `+36.66` |
| `0.5` | Higher boots (`0.72 / 0.55`) | `68.43` | `210.4` | `3.420` | `0` | `0 (0.000 ms)` | `+39.58` (`right_boot_tube_shin`) | `+49.22` | `−2.78` (`42.0 ms`) |
| `0.5` | Higher all tips (`0.72 / 0.72`) | `85.17` | `336.2` | `3.451` | `9,984` | `0 (0.000 ms)` | `+7.41` (`right_boot_tube_thigh`) | `+7.41` | `+17.08` |
| `0.25` | Frozen (`0.55 / 0.55`) | `41.37` | `368.2` | `2.341` | `0` | `0 (0.000 ms)` | `+39.52` (`right_boot_tube_shin`) | `+45.53` | `+36.24` |
| `0.25` | Higher boots (`0.72 / 0.55`) | `68.73` | `214.9` | `2.311` | `0` | `0 (0.000 ms)` | `+39.56` (`right_boot_tube_shin`) | `+49.51` | `+4.95` |
| `0.25` | Higher all tips (`0.72 / 0.72`) | `87.16` | `326.1` | `2.239` | `21,030` | `0 (0.000 ms)` | `+13.49` (`left_boot_tube_thigh`) | `+13.49` | `+10.47` |
| `0.125` | Frozen (`0.55 / 0.55`) | `41.32` | `371.7` | `1.434` | `0` | `0 (0.000 ms)` | `+39.52` (`right_boot_tube_shin`) | `+45.63` | `+35.74` |
| `0.125` | Higher boots (`0.72 / 0.55`) | `68.73` | `211.6` | `1.421` | `0` | `0 (0.000 ms)` | `+39.57` (`right_boot_tube_shin`) | `+49.30` | `−4.02` (`53.9 ms`) |
| `0.125` | Higher all tips (`0.72 / 0.72`) | `74.63` | `155.7` | `1.376` | `10,138` | `0 (0.000 ms)` | `+15.16` (`left_boot_tube_thigh`) | `+15.16` | `+7.43` |
| `0.0625` | Frozen (`0.55 / 0.55`) | `41.30` | `373.7` | `0.799` | `0` | `0 (0.000 ms)` | `+39.50` (`right_boot_tube_shin`) | `+45.54` | `+35.56` |
| `0.0625` | Higher boots (`0.72 / 0.55`) | `68.82` | `211.0` | `0.781` | `0` | `0 (0.000 ms)` | `+39.56` (`right_boot_tube_shin`) | `+49.05` | `−5.64` (`125.8 ms`) |
| `0.0625` | Higher all tips (`0.72 / 0.72`) | `86.08` | `313.0` | `0.722` | `80,278` | `0 (0.000 ms)` | `+8.17` (`left_boot_tube_thigh`) | `+8.17` | `+12.64` |
| `0.03125` | Frozen (`0.55 / 0.55`) | `41.20` | `373.7` | `0.426` | `0` | `0 (0.000 ms)` | `+39.51` (`right_boot_tube_shin`) | `+45.45` | `+35.37` |
| `0.03125` | Higher boots (`0.72 / 0.55`) | `68.76` | `211.8` | `0.414` | `0` | `0 (0.000 ms)` | `+39.56` (`right_boot_tube_shin`) | `+49.37` | `−5.83` (`153.1 ms`) |
| `0.03125` | Higher all tips (`0.72 / 0.72`) | `75.49` | `373.2` | `0.401` | `65,099` | `0 (0.000 ms)` | `+10.35` (`left_boot_tube_thigh`) | `+10.35` | `+12.10` |

## Loaded Operating Envelopes at `0.5 ms` (`F_n > 15 N`, Track D Bench Reference)

Gen 3.1 loaded-contact quantiles remain closely aligned with the screening levels already specified in [`docs/wet_contact_bench_plan.md`](../docs/wet_contact_bench_plan.md):

| Case | Boot $F_n$ p50 / p90 / max (N) | Boot strut $F$ p50 / p90 (N) | Boot slip $v_t$ p50 / p90 (m/s) | Pole $F_n$ p50 / p90 / max (N) | Pole slip $v_t$ p50 / p90 (m/s) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Frozen (`0.55 / 0.55`) | `90.6 / 93.3 / 441.4` | `106.6 / 116.5` | `0.511 / 1.486` | `34.4 / 64.0 / 396.1` | `1.169 / 3.390` |
| Higher boots (`0.72 / 0.55`) | `157.0 / 170.5 / 461.6` | `178.3 / 202.8` | `0.176 / 1.024` | `35.2 / 70.4 / 419.1` | `1.365 / 2.956` |
| Higher all tips (`0.72 / 0.72`) | `158.9 / 297.9 / 538.5` | `187.1 / 339.9` | `0.079 / 0.896` | `51.5 / 150.7 / 478.8` | `1.306 / 1.992` |

*Scope note:* All clearances above are modeled geometric envelope margins (`12 mm` strut radius + `55 mm` thigh / `42 mm` shin radius) and do not replace physical fit, clothing, and anthropometric clearance verification on prototype hardware.
