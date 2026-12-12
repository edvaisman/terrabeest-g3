# TerraBeest v4 pilot release audit

[Design proposal #23](https://github.com/edvaisman/terrabeest-g3/issues/23) reduces boot and pole release thresholds from 7 and 3 N to 4 and 1.5 N. This test asks how often a modeled pilot commands an unlock when a planted tip still supports weight, and how often the capstan then enters slip or releases fully.

## Findings on the full campaign

**Keep the proposed pilot settings experimental.** Changing only the boot and pole thresholds and spans led to a collapse and human collision flags in rough trial 88. The two-position design also lost six previously passing trials. Neither proposal cleared the robustness requirements.

| Simulated design | Rough passes | Surprise-slip passes | Loaded commands on rigid ground | Commands followed by slip or full release | Affected rigid trials | Soil episodes / full releases |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Gen 3.1 | 99/100 | 44/50 | 227 | 7 | 6/150 | 380 / 0 |
| Lower pilot thresholds and spans | 98/100 | 44/50 | 758 | 84 | 37/150 | 562 / 1 |
| Two-position design | 97/100 | 40/50 | 1,689 | 171 | 44/150 | 522 / 2 |

All counted episodes occurred at boot struts. On rigid ground all were slips, with zero full releases. The slip-patch tests illustrate why counting episodes matters even on routes that pass. All three designs passed 20/20 level tests, yet 13 of those trials produced loaded slip episodes for the two-position proposal. Its uphill and downhill scores fell from 14/15 and 10/15 to 12/15 and 8/15 respectively.

The two-position proposal produced 4,189 human collision flags during `MC_A_088` and 92 during `MC_B_downhill_15deg_14`. The pilot-only proposal produced 640 in `MC_A_088`. Flags count solver detections and can repeat throughout a single contact. None occurred in the baseline. All 507 runs recorded zero reach violations and zero force through detached interfaces.

The soil study recorded full releases in level scree with medium baskets for both proposed designs, and in uphill loam with standard tips for the two-position proposal. Each full release overlapped an already counted slip episode. Next, isolate boot threshold from span and inspect the timing of load loss and contact in trial 88 before adopting a revised pilot design.

[Paired results and trial IDs](v4_pilot_results.json) were generated on Linux x64 using the pinned runtime against Gen 3.1 at `ed17f19`. The SHA-256 of the full audit NDJSON is `2a3937385261481765204908baa2bf11cf2a15bf6a92bd3728cf105e0f3cc9ec`.

## Reproduce

Use Linux x64 with Node 22.22.0 and V8 12.4.254.21-node.33. The scripts run in the repository root with no network or additional packages.

```sh
node experiments/test_v4_pilot_audit.js
node experiments/v4_pilot_audit.js --quick > /tmp/pilot-screen.ndjson
node experiments/v4_pilot_summary.js < /tmp/pilot-screen.ndjson
node experiments/v4_pilot_audit.js > /tmp/pilot-full.ndjson
node experiments/v4_pilot_summary.js < /tmp/pilot-full.ndjson | cmp - experiments/v4_pilot_results.json
```

Each line of the audit output is one batch with the seed, runtime, summary counts and every run. Use `--mode=baseline`, `--mode=pilot` or `--mode=dual` to regenerate a single batch. Concatenate the batches before summarizing. The summary checks for matched trial identifiers, seed, timestep and runtime.

| Batch | Design |
| --- | --- |
| baseline | Frozen Gen 3.1 with the original uncertainty draws |
| pilot | Gen 3.1 with only the proposed boot and pole thresholds and spans |
| dual | Proposed thresholds and spans, 7,500 N/m rocker, 15 N·s/m rigid-ground damping and two pack positions |

Use the pilot-only difference to isolate the thresholds and spans. The combined design also changes trim, damping and rocker stiffness. It uses the 30 mm detent for climbs of at least 5° or payloads of at least 30 kg and 15 mm otherwise. The simulation retains the original scenario pod shift, adds the same packing error around the selected position and scales the same rocker stiffness perturbation around the proposed stiffness. These parameters describe a design study at the original mass. They do not establish the mass of the redesigned mechanism.

## Observation and scoring

The existing [Monte Carlo harness](mc_robustness.js) accepts an optional runner for each campaign. The default runner is unchanged. During the audit a synchronous observer wraps the simulator, recording each 0.5 ms step and returning only the regular 100 Hz samples to the original benchmark evaluator. It restores the original constructor on exit. Tests compare all summary fields with a direct, uninstrumented replay.

- Record a command when a strut's filtered `pilotAlpha` crosses from above 0.85 to at most 0.85.
- Classify each command once, in order of priority. Exclude disconnected or ejected limbs, injected jam or cable faults, planned swing, descent valve action (`alphaDesc ≤ 0.85`) and tips with normal force at most 15 N. The remaining commands are `loaded` stance events. The load cutoff matches the [wet-contact audit](wet_descent_clearance_gen31.md).
- Follow each loaded command until the pilot re-locks or any eligibility condition ceases. Count each observed `SLIP` or `FREE` capstan state once per episode. The summary's `either` counts the union, so a slip followed by full release is one event. A pilot command alone does not establish a loss of support.
- `affected` counts trials with at least one such episode. `newCases` lists affected trials with no baseline episodes. `regressions` lists tier passes that became failures. Inspect `firstLoss` by limb type for the first event's timing, strut index, normal force and state.

A coincident slip could also arise from overload. This diagnostic cannot infer a physical failure, confirm causation in an individual event, or detect a pilot that was already open before contact. It tracks the capstan state separately from sliding at the ground. Instrumented release measurements remain necessary under [Rig 2](../docs/wet_contact_bench_plan.md).

## Campaigns

Full mode runs 100 rough and 50 surprise-slip trials per batch using the existing 0x54423331 seed and distributions. The separate 19-case soil study uses the bearing areas and literature parameters in [the soil experiment](deformable_soil_study.js). It preserves loam and scree damping at 45 N·s/m and clay at 55 N·s/m. Shortened 15 s level and climb cases and the 16 s clay descent are diagnostic. They receive no frozen benchmark verdict.

Quick mode uses one rough trial, one slip trial per grade, and three soil cases. Shortening the slip campaign changes where uphill and downhill draws start in its random stream. Compare quick cases only with other quick cases. The v4 thresholds of ≥99/100 rough passes, ≥48/50 surprise-slip passes and zero unintended loaded releases require the full campaign.
