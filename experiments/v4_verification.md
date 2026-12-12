# TerraBeest v4 feasibility decision

**Keep the proposed combination experimental.** The two positions reproduce both low-effort results in [RFC #23](https://github.com/edvaisman/terrabeest-g3/issues/23) on their respective routes. They do not recover climbing support or satisfy the [v4 release requirements](https://github.com/edvaisman/terrabeest-g3/issues/6). Mechanical work and body loads here are simulation outputs. No human or material measurements are implied.

## Reproduce

Use Linux x64, Node 22.22.0 and V8 12.4.254.21-node.33. The reference is ed17f19. Run from the repository root.

```sh
sha256sum -c MANIFEST_SHA256.txt
node tools/verify_frozen_replay.js --full
node experiments/test_v4_verification.js
node experiments/v4_verification.js --json > /tmp/v4-comparison.json
node experiments/v4_convergence.js > /tmp/v4-convergence.ndjson
node experiments/v4_climb.js > /tmp/v4-climb.ndjson
```

The 14 baseline summaries must equal the frozen rows before the comparison completes. The shared [preset](v4_candidate.js) selects a detent once, before departure. Select 30 mm aft at 30 kg or more or at an incline of 5° or more. Use 15 mm otherwise. Preserve all specified cam notches, terrain, stops, gait and forward pod shifts. Record both nominal and effective offsets. Neither scenario ID nor test verdict enters the policy. Each dual result reuses the full-duration fixed-detent trajectory with identical inputs, checked before the run.

## Frozen trails at 0.5 ms

| Metric | Gen 3.1 | 30 mm | 15 mm | Dual | Required |
|---|---:|---:|---:|---:|---:|
| Level 25 kg, 60 s, W+ (W) | 38.8 | 34.5 | 30.6 | 30.6 | ≤27 |
| Level 25 kg, 300 s, W+ (W) | 39.1 | 34.7 | 30.2 | 30.2 | ≤27 |
| 35 kg +3°, W+ (W) | 48.4 | 43.3 | 51.0 | 43.3 | ≤42 |
| +10° support (%) | 87.9 | 73.7 | 73.7 | 73.7 | ≥87.9 |
| Wet −22° support (%) | 41.3 | 34.5 | 33.6 | 33.6 | ≥78 |

Dual trim reached 99.4% ground support and 511 N mean L5/S1 on both level runs. The support target is 98.6% and the compression ceiling is 500 N. The model retains 4.180 kg. The 4.000 kg target requires a new bill of materials and inertia reconciliation including detent hardware. All 8 core tests and 5 of 6 holdouts passed with no collisions or detached forces. Wet descent also exceeded 380 N peak vertical hip force and 3.5% energy error. The official verdicts and the tighter v4 requirements are separate.

The existing [metabolic estimator](../tools/metabolic_estimator.js) applied to the dual rows estimates 419.4 W (402.9–440.5 W) at 25 kg over 60 s, compared with a 371.3 W conventional pack. At 35 kg the estimate is 549.0 W (526.2–577.7 W) versus 522.2 W. The ranges vary assumed physiology. They are not confidence intervals from human trials.

## Why the uphill goal failed

The [factorial screen](v4_climb.js) toggles rigid damping (D), the rocker spring and damper (R), and pilot thresholds and spans (P) at each detent. It separately restores just spring stiffness or damping at 30 mm. The +7° sensitivity run retains the original ascent's 45 mm forward pod shift, gait and notch. It has no official verdict.

| Grade | Stiffness (N/m) | Damping (N·s/m) | Support | W+ | Mean upward hip contribution | Mean L5/S1 |
|---|---:|---:|---:|---:|---:|---:|
| +10° | 7,500 | 3 | 73.7% | 70.1 W | 68.2 N | 1,236 N |
| +10° | 7,500 | 6 | 75.3% | 70.1 W | 64.2 N | 1,232 N |
| +10° | 11,000 | 3 | 90.0% | 78.2 W | 22.5 N | 1,170 N |
| +10° | 11,000 | 6 | 90.4% | 78.5 W | 21.7 N | 1,167 N |
| +7° | 7,500 | 3 | 92.1% | 70.4 W | 17.7 N | 1,252 N |
| +7° | 11,000 | 3 | 96.8% | 71.3 W | 3.9 N | 1,247 N |

Restoring stiffness alone recovers the uphill support target at a cost of 8.1 W on the +10° climb. A parallel spring engaged at rest by the existing climb selector merits a design study. Include additional travel, mass, friction and fatigue before proposing a solver change. Do not use a per-test spring setting.

## Timestep sensitivity

The same dual detent is used at 0.5, 0.25 and 0.125 ms. Values in each cell follow that order.

| Route | Ground support (%) | W+ (W) | Peak vertical hip (N) | Maximum energy error (%) |
|---|---|---|---|---|
| Level 60 s | 99.4 / 99.4 / 99.5 | 30.6 / 30.5 / 30.4 | 12.9 / 12.7 / 12.5 | 0.66 / 0.12 / 0.18 |
| +10° | 73.7 / 74.1 / 75.3 | 70.1 / 70.7 / 71.2 | 194 / 191.6 / 190.5 | 1.42 / 0.71 / 0.38 |
| −20° | 90.4 / 85.7 / 91.5 | 75.1 / 73.1 / 75.8 | 280.1 / 289.6 / 322.3 | 1.51 / 0.96 / 0.65 |
| Wet −22° | 33.6 / 34.2 / 34.6 | 47.4 / 46.7 / 46.7 | 418.7 / 404.7 / 401.7 | 3.54 / 2.40 / 1.47 |
| 35 kg | 94.2 / 94.0 / 94.0 | 43.3 / 46.2 / 44.8 | 115 / 114.4 / 126.7 | 0.68 / 0.76 / 0.82 |

All 15 runs had zero counted collisions and 0.00% reported force residual. The wet failure persists under refinement. Heavy-load mechanical work and dry downhill support remain sensitive to timestep. Separate randomized trials, hardware sizing, control parity and independent review remain mandatory for promotion.
