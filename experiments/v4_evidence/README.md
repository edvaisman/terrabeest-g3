# TerraBeest v4 feasibility evidence

**Decision at this snapshot — continue development.** No single design clears the [v4 release criteria](https://github.com/edvaisman/terrabeest-g3/issues/6#issuecomment-7649525995). These are simulated outcomes and analytical estimates. There are no bench measurements or safety claims. Follow [#23](https://github.com/edvaisman/terrabeest-g3/issues/23) for design ownership and [#6](https://github.com/edvaisman/terrabeest-g3/issues/6) for cross-harness updates.

## What to compare

Each row uses the original 14 scenarios, tier limits and 0.5 ms step. All six assume 4.180 kg. W+ is the positive mechanical work rate at the interfaces. The two support columns report the average external share carried to ground.

| Design | Level W+ at 60 / 300 s | 35 kg W+ | +10° support | Wet −22° support | Routes passed |
|---|---:|---:|---:|---:|---:|
| baseline | 38.8 / 39.1 W | 48.4 W | 87.9% | 41.3% | 13/14 |
| 8a | 34.5 / 34.7 W | 43.3 W | 73.7% | 34.5% | 13/14 |
| 8b | 30.6 / 30.2 W | 51.0 W | 73.7% | 33.6% | 13/14 |
| dual | 30.6 / 30.2 W | 43.3 W | 73.7% | 33.6% | 13/14 |
| stock | 35.2 / 35.0 W | 48.4 W | 87.9% | 38.6% | 12/14 |
| split | 35.2 / 35.0 W | 48.4 W | 87.9% | 57.6% | 13/14 |

- **baseline** is frozen Gen 3.1. **8a** and **8b** use 30 mm and 15 mm nominal aft offsets, respectively, with the proposed 7,500 N/m rocker, lower pilot thresholds and revised damping. **dual** picks 8a for loads ≥30 kg or grades ≥5° and 8b otherwise, once before departure. The original pod shift still applies.
- **stock** uses only that trim selection with the original components. **split** additionally moves the heel 20 mm rearward and upper pivot 20 mm forward on descent notch 0. To isolate trim, take only `pack_com_aft_offset` from `overrides(sc)`. Using the entire object also selects the rejected soft rocker and pilots.
- **Keep each design intact.** Dual's level effort and split's wet support have never been achieved together here. Split gave 57.6%, 57.3% and 57.2% wet support at 0.5, 0.25 and 0.125 ms. It collapsed in an exploratory 32 kg slip test at −15°. Geometry mass and stops remain open.
- In the separate paired campaigns, baseline passed 99/100 rough and 44/50 slip trials, pilot-only 98/100 and 44/50, dual 97/100 and 40/50. Dual had human contact flags in two trials. Retain the original 7/3 N pilot thresholds for the next prototype. The 4.171 kg projection in the hardware audit changes the tubes alone and omits new hardware.

[Download the comparison CSV](data/trail-tests.csv). Its 84 rows cover six configurations on 14 routes. Some configurations reuse identical runs. The canonical 84-row Gen 3.1 replay is a separate check. The `pending` field of `comparison.json` names questions outside that script. See the pilot data for the subsequent audit.

## Source and review map

[Combined source at 428e7aa](https://github.com/edvaisman/terrabeest-g3/tree/428e7aa49ae050a0d5f247db2b4b73fd81cfc2f3) starts at Gen 3.1 `ed17f19`. Use it for reproduction. Review and merge changes through the component PRs individually.

| Review | Commit | Evidence under `data/` |
|---|---|---|
| [#25 rocker travel and fatigue](https://github.com/edvaisman/terrabeest-g3/pull/25) | `8b03997` | `hardware.json` |
| [#26 terrain and geometry](https://github.com/edvaisman/terrabeest-g3/pull/26) | `f8e2242` | `terrain.json` (51 probes), `descent.json` (90 probes), `geometry.ndjson` (14 pairs), `geometry-refine.ndjson` (4 pairs) |
| [#27 pilot audit](https://github.com/edvaisman/terrabeest-g3/pull/27) | `c8f6e50` | `pilots.ndjson` (3 batches of 100 rough, 50 slip and 19 soil cases) |
| [#28 trim and uphill support](https://github.com/edvaisman/terrabeest-g3/pull/28) | `3517d73` | `comparison.json`, `convergence.ndjson` (15), `climb.ndjson` (36) |
| [#29 offline lab](https://github.com/edvaisman/terrabeest-g3/pull/29) | `552e5eb` | Build locally from source. The lab compares baseline, dual and the two fixed presets. |

## Verify and replay

From a checkout containing this archive, run `python3 experiments/v4_evidence/verify.py` to verify SHA-256, all CSV fields against the two source tables, and trial pairing and pass counts. The check is offline and takes no simulation time.

For an independent reproduction, use Linux x64, Node 22.22.0 (V8 12.4.254.21-node.33) and Python 3. Run the blocks in one shell from the repository root. A separate worktree keeps the reviewed sources pinned even if the PRs advance.

```sh
set -eu
evidence="$PWD/experiments/v4_evidence"
scratch=$(mktemp -d)
git fetch origin codex/v4-review
git worktree add --detach "$scratch/source" 428e7aa49ae050a0d5f247db2b4b73fd81cfc2f3
cd "$scratch/source"
node -p 'process.version + " V8 " + process.versions.v8'
node experiments/test_v4_verification.js
node experiments/test_v4_pilot_audit.js
python3 cad/test_v4_hardware_audit.py -v
node experiments/test_gen4_terrain_stability.js "$evidence/data/terrain.json" "$evidence/data/descent.json"
node experiments/v4_pilot_summary.js < "$evidence/data/pilots.ndjson" | cmp - experiments/v4_pilot_results.json
```

Regenerate all nine raw outputs and compare every byte. The derived CSV stays in the evidence checkout.

```sh
node experiments/v4_verification.js --json > "$scratch/comparison.json"
node experiments/v4_convergence.js > "$scratch/convergence.ndjson"
node experiments/v4_climb.js > "$scratch/climb.ndjson"
node experiments/v4_pilot_audit.js > "$scratch/pilots.ndjson"
python3 cad/v4_hardware_audit.py > "$scratch/hardware.json"
node experiments/gen4_terrain_stability.js --json > "$scratch/terrain.json"
node experiments/gen4_descent_geometry.js > "$scratch/descent.json"
node experiments/gen4_geometry_replay.js > "$scratch/geometry.ndjson"
node experiments/gen4_geometry_replay.js --refine > "$scratch/geometry-refine.ndjson"
python3 "$evidence/verify.py" "$scratch"
```

Run the offline viewer and canonical checks separately. The viewer test uses a Node VM. Real desktop and mobile rendering, controls and downloads still need browser testing.

```sh
node lab/test.js --full
node lab/build.js "$scratch/lab.html"
node test_browser_cli_consistency.js
node test_pr_smoke.js
node tools/verify_frozen_replay.js --full
sha256sum -c MANIFEST_SHA256.txt
```

Report the source SHA, Node and V8 versions, exact command, observed values and first discrepancy on the relevant PR. Put new experiments on a branch from current main. Keep the six holdouts, reference files and acceptance thresholds fixed.
