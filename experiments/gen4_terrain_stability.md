# Gen 4 terrain study · support, slipping and hip loads

[RFC #23](https://github.com/edvaisman/terrabeest-g3/issues/23) · [Wet contact #2](https://github.com/edvaisman/terrabeest-g3/issues/2) · [Bench work #5](https://github.com/edvaisman/terrabeest-g3/issues/5)

## Decision

Keep the rearward contact as a research option and hold the combined design. At −18° and a fixed friction coefficient of 0.55, the 40 mm shift raised simulated support from 45.4% to 86.7% and shortened loaded boot slip from 2.018 to 1.588 s. Positive work increased from 55.0 to 69.9 W. Peak power reached 885.4 W, above the 850 W strenuous reference. All six designs hit the 450 N hip force limit in the −15° slip patch at 0.50 ms.

For level firm loam, test the wider plates on a soil tray. The simulation shows 98.8% support versus 24.7% with the same mass at stock area. The plates still yield just 36.8% support in loose scree. The level wet clay result cannot establish performance on a steep descent.

## Paired tests on rigid slopes

Each row below compares six builds on the same 7 s walk at 0.8 m/s in passive descent mode. The first three routes have uniform friction of 0.55. The remaining three have a 0.40 m patch of friction 0.14 on a 0.72 surface, starting at x = 3.9 m. The mechanism gets no advance warning. The patch position and duration sample a specific gait phase. These are engineering probes outside the 14 official routes and 150 randomized trials.

- **Gen 3.1** is the stock 4.180 kg machine. **Trim** uses the [shared RFC #23 preset](v4_candidate.js), including lower pilot thresholds, a 7,500 N/m rocker and rigid pad damping of 15 N·s/m. The pack is 15 mm aft for the 25 kg descents and 30 mm aft for the 32 kg descent. All subsequent changes are relative to Trim.
- **Heel 20 / 40** shift the boot tip rearward by 20 / 40 mm from its original 10 mm aft position. Moving a leading contact back brings a nearly vertical strut closer to the downhill surface normal. This reduces the tangential force required to sustain a given normal load early in stance. The same shift changes the hip lever and the height of the terrain under the tip. The simulation tests their combined effect.
- **Catch** starts the existing passive hip catch after 24 mm of drop instead of 42 mm. A longer working stroke allows a lower rate of 3,200 N/m versus 5,500 N/m. Damping drops from 190 to 145 N·s/m, approximately proportional to the square root of stiffness at fixed supported mass. The engine also uses this rate above the upper stop. **Combined** pairs Catch with Heel 20.

**External support (%) / peak vertical hip force (N), 0.50 ms steps**

| Surface and pack | Gen 3.1 | Trim | Heel 20 | Heel 40 | Catch | Combined |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| −15° · 25 kg | 88.0 / 278.9 | 73.2 / 214.3 | 88.8 / 221.0 | 99.6 / 11.4 | 74.4 / 184.5 | 90.5 / 170.5 |
| −18° · 25 kg | 60.5 / 291.9 | 45.4 / 450.0 | 75.4 / 272.9 | 86.7 / 296.3 | 48.3 / 360.7 | 68.2 / 229.4 |
| −15° · 32 kg | 69.6 / 423.5 | 56.6 / 357.7 | 81.3 / 272.4 | 96.0 / 106.3 | 57.2 / 291.2 | 84.1 / 224.9 |
| Patch −12° · 25 kg | 102.0 / 79.0 | 102.6 / 96.4 | 103.8 / 87.0 | 107.1 / 161.0 | 103.2 / 57.3 | 104.6 / 59.8 |
| Patch −15° · 25 kg | 95.8 / 450.0 | 97.2 / 450.0 | 99.4 / 450.0 | 102.9 / 450.0 | 96.2 / 450.0 | 95.8 / 450.0 |
| Patch −18° · 25 kg | 92.6 / 450.0 | 93.4 / 450.0 | 99.0 / 450.0 | 99.1 / 450.0 | 92.6 / 450.0 | 96.4 / 428.4 |

Every integration step contributes to external support, computed as vertical ground impulse divided by loaded machine weight times elapsed time. Values above 100% can include downward effort from the hiker and changes in machine momentum. They do not imply that more than the entire payload was removed from the hiker. Peak hip force is the absolute vertical force. A 450 N peak reaches the model's existing human force limit. Boot slip time counts a tick once when either boot has the engine's loaded-slip flag. The canonical runner samples telemetry at 100 Hz, so these all-step diagnostics should be compared within this study.

### Timestep sensitivity and stability

At 0.25 ms the −18° uniform-slope support was 46.0% for Trim, 89.1% for Heel 40 and 72.3% for Combined. Heel 40 peak hip force rose from 296.3 to 345.0 N and peak power fell from 885.4 to 779.1 W. The direction of the support gain persisted, while the peak-power comparison crossed the strenuous reference.

On the −15° patch, halving the timestep changed the Trim drop from 153.3 to 164.8 mm and the Combined drop from 163.1 to 145.5 mm. Both crossed the 160 mm collapse boundary in opposite directions. Heel 40 stayed below it at 128.5 and 149.2 mm but reached 450 N each time. The next investigation should vary patch phase and refine the timestep before selecting a catch rate.

The 40 mm shift introduces up to 29.6 N·m of additional moment from vertical ground force about the original boot contact, estimated as shift times peak vertical boot reaction across these cases. This lever estimate is separate from the engine's existing yoke moment. The rigid geometry screen assumes unchanged mass and does not size an attachment.

## Bearing area on deformable ground

Each level run lasts 7 s at 1.05 m/s with 25 kg. All three use the same Trim design for a given [soil profile](deformable_soil_study.js). Stock diameters are 28 mm at each boot and 16 mm at each pole. Ballast adds 25 g to each boot tip and 20 g to each pole tip while keeping stock contact area. The plates use those masses with 70 mm boot and 60 mm pole diameters. The area effect is the plate result relative to ballast. These assumed end masses contribute their full mass to equivalent tip inertia, raising simulated dry mass to 4.270 kg.

| Ground | Fitting | Support (%) | Positive power (W) | Boot / pole sink (mm) |
| --- | --- | ---: | ---: | ---: |
| Firm loam | stock | 26.2 | 33.5 | 15.6 / 79.5 |
| Firm loam | ballast | 24.7 | 35.8 | 15.5 / 78.8 |
| Firm loam | plate | 98.8 | 38.1 | 0.0 / 5.7 |
| Loose scree | stock | 6.2 | 28.7 | 21.8 / 89.7 |
| Loose scree | ballast | 6.9 | 35.8 | 23.0 / 119.4 |
| Loose scree | plate | 36.8 | 36.9 | 15.3 / 36.6 |
| Wet clay mud | stock | 36.7 | 146.8 | 10.2 / 56.9 |
| Wet clay mud | ballast | 36.3 | 139.6 | 10.3 / 57.2 |
| Wet clay mud | plate | 99.0 | 39.9 | 0.0 / 0.0 |

These sinkage figures are maximum plastic depths from the contact model. Soil damping stays at 45 N·s/m for loam and scree and 55 N·s/m for clay. The material constants come from the [reference soil study](deformable_soil_study.md). Plate bending, snagging and enlarged collision envelopes still require separate testing. The 90 g plate allowance is an experimental load, with no change to the canonical mass budget.

## Reproduction and limits

Run at the repository root on Linux x64 using Node 22.22.0, V8 12.4.254.21-node.33. The JSON includes the engine, soil, selector and script SHA-256 hashes. The test accepts the complete run as an optional argument.

```sh
node experiments/gen4_terrain_stability.js --json > /tmp/v4-terrain.json
node experiments/test_gen4_terrain_stability.js /tmp/v4-terrain.json
sha256sum -c MANIFEST_SHA256.txt
```

All 51 runs recorded zero collisions, zero reach violations, zero force while detached and a maximum vertical impulse residual rounding to 0.000%. Maximum energy residual was 1.62%. These checks can coexist with excessive forces and collapse. At 0.50 ms the −18° patch caused collapse in Gen 3.1, Trim and Catch, and the −15° patch caused collapse in Combined.

Any candidate needs a full mass and structural model, checks across loads and gait phases, and a fresh replay of the frozen suite. The [matched wet-contact protocol](../docs/wet_contact_bench_plan.md) remains unexecuted. These simulations establish no measured traction coefficients or hardware readiness.
