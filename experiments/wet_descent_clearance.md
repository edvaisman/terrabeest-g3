# Wet descent clearance audit

The higher-boot-traction replay's 84 collision samples at 0.5 ms came from one left boot tube–left thigh overlap during late swing. Finer steps produced the same component pair and phase of overlap, with different event counts and timing. The largest intrusion into the solver's geometric envelope was 5.83 mm at 0.03125 ms. This is enough to keep clearance in the design decision. The experiment uses a simplified geometry check and provides no observed prototype contact. [Track A](https://github.com/edvaisman/terrabeest-g3/issues/2) · [Attribution](https://github.com/edvaisman/terrabeest-g3/pull/8)

## Reproduce

Use Node `22.22.0` (Linux x64, V8 `12.4.254.21-node.33` for the reported results).

```sh
node experiments/wet_descent_clearance.js > /tmp/terrabeest-clearance.json
sha256sum -c MANIFEST_SHA256.txt
```

The script verifies the complete archived `G3_RegenDist` holdout row at 0.5 ms, then reconstructs the six strut–human distance predicates independently from the solver's geometry. It asserts per-step agreement with `collHumanNow` and checks the accumulated count. The reconstruction uses pre-step tip positions, the solver's pre-step skeleton, and the boot tube from its 8% to 96% points. The distance thresholds are 67 mm for thigh, 54 mm for shin and 130 mm for pole versus torso. Negative signed distance from those thresholds flags overlap. The primary matrix covers 2,976,000 steps, with two extra 32,000-step passes for matched-phase poses. JSON includes runtime, exact input hashes, minimum distances, per-pair episodes and load envelopes. [Replay gate](https://github.com/edvaisman/terrabeest-g3/pull/10)

## Timestep and traction comparison

All cases use the frozen 16 s, 25 kg, −22° `HOLD_03_WetMudDesc22` trajectory specification, human friction `0.55`, and capstan static/kinetic friction `0.105/0.088`. Higher traction means applying the dry descent reference coefficient `0.72` at the indicated device tips. The conditions alter the coupled trajectory even with the same gait specification.

The historical gate uses 100 Hz telemetry. These values sample every step, so mean support and maxima can differ slightly from the archived row. Exposure is flagged step count multiplied by timestep. The endpoints of a discrete episode are known to one step. The minimum over all checked pairs occurred at the left boot tube–left thigh for all 15 replays.

| Step (ms) | Tip friction case | Support (%) | Peak hip force (N) | Max energy residual (%) | Collision episodes | Exposure (ms) | Min clearance (mm) |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.5 | Frozen | 42.52 | 370.0 | 4.957 | 0 | 0 | +36.66 |
| 0.5 | Higher boots | 84.38 | 277.5 | 4.546 | 1 | 42.000 | −2.78 |
| 0.5 | Higher all tips | 74.21 | 248.9 | 4.786 | 0 | 0 | +17.08 |
| 0.25 | Frozen | 42.46 | 379.5 | 2.922 | 0 | 0 | +36.24 |
| 0.25 | Higher boots | 79.70 | 217.7 | 2.749 | 0 | 0 | +4.95 |
| 0.25 | Higher all tips | 77.62 | 155.3 | 2.768 | 0 | 0 | +10.47 |
| 0.125 | Frozen | 42.32 | 382.5 | 1.693 | 0 | 0 | +35.74 |
| 0.125 | Higher boots | 82.76 | 309.9 | 1.550 | 1 | 53.875 | −4.02 |
| 0.125 | Higher all tips | 78.01 | 158.2 | 1.553 | 0 | 0 | +7.43 |
| 0.0625 | Frozen | 42.23 | 383.0 | 0.921 | 0 | 0 | +35.56 |
| 0.0625 | Higher boots | 90.59 | 310.4 | 0.795 | 3 | 125.813 | −5.64 |
| 0.0625 | Higher all tips | 78.38 | 158.0 | 0.843 | 0 | 0 | +12.64 |
| 0.03125 | Frozen | 42.02 | 382.8 | 0.486 | 0 | 0 | +35.37 |
| 0.03125 | Higher boots | 86.03 | 289.1 | 0.425 | 3 | 153.063 | −5.83 |
| 0.03125 | Higher all tips | 76.80 | 166.9 | 0.441 | 0 | 0 | +12.10 |

At 0.5 ms the episode spans `[8.2710, 8.3130)` s and reaches its minimum at 8.2940 s. The left leg is in commanded swing, with zero left-tip normal force at minimum clearance. At this sample the closest point on the tube is its proximal 8% endpoint, and the closest point on the thigh is 4.71% of the distance from hip to knee. All the refined replay episode minima occur in commanded left swing, at limb phases 0.925–0.951. The 0.25 ms clear outcome and shifts in the event timestamps rule out using a single timestep to decide clearance. At the finest tested step the all-tip control retains clearance, with only 76.80% support against the 78% requirement.

Matching the absolute gait phase near `6.68995` cycles at 0.5 ms gives the following pre-step poses. The nearest phases differ by at most 0.000105 cycles. Roll and chassis height relative to its pelvis-following reference change together with the thigh gap. The left tip is unloaded at all three samples. This points to configuration during swing as the clearance problem in the model.

| Tip friction case | Time (s) | Left thigh clearance (mm) | Chassis roll (°) | Chassis height error (mm) | Descent valve factor |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frozen | 8.1780 | +69.36 | −6.33 | −72.02 | 1.000 |
| Higher boots | 8.2940 | −2.78 | −14.04 | +66.94 | 0.453 |
| Higher all tips | 8.2885 | +62.74 | −8.63 | −56.39 | 1.000 |

The solver uses a 12 mm tube collision radius plus a 55 mm thigh radius. CAD tolerance, clothing, individual anatomy and hardware fit would have to be measured to interpret millimeter-scale gaps. The overlap flag carries no human collision reaction force, so concurrent support, hip force and energy residual describe the simulated motion at that step. They provide no estimate of collision impulse.

## Measurement handoff

The JSON pools loaded samples for left/right boots and poles at 0.5 ms with `F_n > 15 N`. It reports nearest-rank quantiles for normal force, pre-force tip speed tangent to the slope, modeled strut force, positive strut shortening speed, and the commanded capstan tail tension. The slip-flag subset still uses pre-force speed. The solver applies the flag using a predicted velocity, so pre-force values can fall below the flag's `0.04 m/s` criterion. The strut force channel includes take-up and excludes hard-stop reaction. The channels are marginal distributions over loaded contacts. Use them to select bench screening points and record actual joint load/speed histories during testing. [Wet-contact bench plan](../docs/wet_contact_bench_plan.md)

The next design comparison needs measured tip and capstan behavior under matched contamination and a clearance check over representative fit and gait. A traction change that raises support can move the chassis into a different swing configuration, so a force-only benefit leaves a design question open.
