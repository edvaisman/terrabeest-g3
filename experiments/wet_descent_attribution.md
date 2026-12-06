# G3 wet descent attribution

The descent valve stayed closed throughout the frozen `HOLD_03_WetMudDesc22` replay. Restoring dry capstan friction alone left support well below 78% at every tested timestep. Tip traction had the largest effect of the tested inputs, with a strong boot contribution and interactions between contacts. This updates the causal interpretation in dossier sections 7.2, 8.3 and 10. The archived 42.5% support, 4.95% energy residual and failing verdict were reproduced. [Track A](https://github.com/edvaisman/terrabeest-g3/issues/2) · [Investigation](https://github.com/edvaisman/terrabeest-g3/issues/7)

## Reproduction

From the repository root with Node `22.22.0` (Linux x64, V8 `12.4.254.21-node.33` for the reported runs):

```sh
node experiments/wet_descent_attribution.js > /tmp/terrabeest-wet-descent.json
sha256sum -c MANIFEST_SHA256.txt
```

The script records runtime and SHA-256 hashes of the canonical engine, scenario spec and benchmark runner. The source baseline is `f98c73eee43bd61c570d406f05f53b3d4bf3aaa9`. All perturbations use in-memory copies or per-run ground friction callbacks. The packaged simulator, holdouts, thresholds and frozen results retain their original checksums. Protocol and smoke test came from the [collaboration contract](https://github.com/edvaisman/terrabeest-g3/blob/c0bcf8d6edb04639a6950061355df1bc0002d0a4/AGENTS.md).

## Friction and timestep replays

Each run uses `G3_RegenDist`, 25 kg payload, a planar −22° grade, the frozen gait, Notch 0 and the original 16 s duration. The terrain and capstan reference coefficients come from the dry `CORE_05_Downhill20` configuration. Copying those individual coefficients holds slope and gait fixed for this comparison. The liner case uses the dossier's proposed kinetic target with an illustrative static value. It represents friction alone and carries no measured material, release-drag, mass or seal effects.

| Replay | Terrain friction | Capstan static / kinetic |
| --- | ---: | ---: |
| Frozen control | 0.55 | 0.105 / 0.088 |
| Dry capstan only | 0.55 | 0.160 / 0.135 |
| Dry terrain only | 0.72 | 0.105 / 0.088 |
| Both dry | 0.72 | 0.160 / 0.135 |
| Liner friction target | 0.55 | 0.130 / 0.120 |

Cells show mean external vertical support and maximum energy residual, both in percent, as reported by `evaluateRun` at 100 Hz. A dagger marks runs that meet all existing gates on the copied scenario. The support minimum is 78%, energy residual maximum is 3.5%, and peak vertical hip force maximum is 380 N. The canonical benchmark timestep is 0.5 ms. The two finest rungs extend the repository's standard convergence ladder for this experiment.

| Step (ms) | Frozen | Dry capstan only | Dry terrain only | Both dry | Liner friction target |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 38.7 / 10.21 | 31.7 / 7.55 | 84.4 / 9.71 | 83.3 / 7.41 | 31.5 / 7.51 |
| **0.5** | **42.5 / 4.95** | **37.8 / 3.10** | **74.2 / 4.78** | **83.3 / 2.85†** | **37.8 / 3.13** |
| 0.25 | 42.7 / 2.92 | 39.4 / 1.70 | 77.7 / 2.77 | 86.9 / 1.63† | 39.3 / 1.71 |
| 0.125 | 42.2 / 1.69 | 41.8 / 0.98 | 78.1 / 1.55† | 86.5 / 0.91† | 41.7 / 0.99 |
| 0.0625 | 42.3 / 0.92 | 41.7 / 0.53 | 78.4 / 0.84† | 82.6 / 0.48† | 42.0 / 0.53 |
| 0.03125 | 42.0 / 0.48 | 42.3 / 0.28 | 76.6 / 0.44 | 81.5 / 0.25† | 42.3 / 0.29 |

- **Frozen failure persists as energy closure improves.** At 0.03125 ms the energy residual drops to 0.48%, but support remains 42.0% and sampled hip force reaches 382.5 N. Small residuals alone give little information about load transfer or peak forces.
- **Capstan friction affects energy and loads.** At 0.5 ms the liner target lowers the energy residual by 1.82 percentage points, while support drops to 37.8% and peak hip force rises to 387.9 N. Both capstan-only settings still fail the support gate at the finest step.
- **The dry terrain-only verdict is timestep-sensitive.** Support reaches 78.4% at 0.0625 ms and falls to 76.6% at 0.03125 ms. Both dry coefficients together pass from 0.5 ms through the finest tested step. This is a reference simulation condition. Wet performance depends on achievable traction and contact behavior.

## Valve state and load path

The scoped tests below sample all 32,000 integration steps at 0.5 ms. The ground solver calls `world.mu` with tip indices 0–1 for boots and 2–3 for poles. The human controller calls it without a tip index. The scoped tests set 0.72 for the named contact or controller and 0.55 elsewhere, with the frozen capstan coefficients.

| Friction intervention | Tip support (%) | Valve open steps | Peak vertical hip force (N) | Human collision steps |
| --- | ---: | ---: | ---: | ---: |
| Frozen control | 42.52 | 0 | 370.0 | 0 |
| Human only | 42.52 | 0 | 370.0 | 0 |
| Boots only | 84.38 | 6,839 | 277.5 | 84 |
| Poles only | 43.73 | 578 | 450.0 | 0 |
| All tips | 74.21 | 1,408 | 248.9 | 0 |
| All tips and human | 74.21 | 1,408 | 248.9 | 0 |

The frozen chassis exceeded pelvis reference height by at most 2.16 mm against the valve's 52 mm deadband. `alphaDesc` remained 1. The valve did open in some high-traction perturbations. The frozen and human-only cases agree across all recorded contact measurements, as do all-tips and all-tips-plus-human. This isolates the terrain-friction effect to the device contacts within the model's human controller. Boots-only support exceeded all-tips support, and its 84 collision steps fail the zero-collision criterion. These results make contact interactions and collision checks important for any traction proposal.

On the planar slope, the vertical ground force is the sum of the normal projection `F_n cos(22°)` and the vertical projection of tangential force. Summing all tips and averaging every step, the higher tip coefficients increase ground support from 122.97 N to 214.62 N on the 289.20 N machine and payload. The normal term goes from 110.95 N to 183.83 N and the tangential term from 12.03 N to 30.80 N. The increase in normal load contributes roughly 80% of the vertical support gain. Left/right boot contact duty changes from 62.3% / 61.5% to 62.4% / 63.0%, so the force increase is primarily greater loading during contact.

The mean uphill projection of tip reaction rises from 32.11 N to 82.21 N, while the human interface contribution drops from 75.95 N to 26.17 N. The downhill gravity component is 108.34 N. This force balance concerns the machine and payload. Static isolated slope equilibrium would require `μ ≥ tan(22°) = 0.404`, below the frozen terrain coefficient. The result depends on dynamic loading and the solver's contact and gait response.

## Evidence limits and handoff

- **Numerical replay.** Node `22.22.0` and Python `3.12.14` reproduced all 84 frozen rows, convergence, sensitivity and 5 Hz traces exactly after excluding timestamps and elapsed duration. The analytical JSON, waterfall JSON, tables and HTML were byte-identical. Timing metadata and file metadata still affect the manifest and archive bytes after a rebuild. On the same machine, Node `24.22.3` changed 41 of 84 rows and flipped the pneumatic architecture's `CORE_05_Downhill20` verdict. `G3_RegenDist` retained 8/8 core and 4/6 holdout passes. Node 24 with `--no-use-std-math-pow` reproduced the frozen `CORE_01` and `HOLD_05` rows in a targeted check. Use the verified Node 22 runtime for numerical comparisons. HTML/CLI parity tests two copies of the engine within one runtime.
- **Model accounting.** The planar ground solver applies elastic force `kδ` along the unit normal, with vertical penetration `δ = h − z`. The potential conjugate to this force on the plane is `½kδ² cos(22°)`, whereas the energy ledger uses `½kδ²`. An independent replay estimate placed the resulting change in stored energy below 0.27 J at 0.5 ms, versus a peak absolute ledger residual over 174 J. Keep this bookkeeping issue separate from the observed support shortfall. The analytical capstan table and the simulation also use different gain caps. On a 7 N tail, the simulator caps dry static/kinetic tension at 1,750/1,400 N, versus the analytical table's 7,967/2,653 N.
- **Physical follow-up.** Track A should characterize wet boot-tip and pole-tip traction under varying normal load and slip speed, and characterize capstan hold and release under the same contamination regime. The Coulomb and capstan coefficients in this study are simulation inputs. A future hardware model needs measured ranges and a mesh/timestep sensitivity check for collision, support and hip force before comparison against all 14 frozen scenarios. The coupled dry case provides an upper-friction reference for this study. [Hardware workstream](https://github.com/edvaisman/terrabeest-g3/issues/5)
