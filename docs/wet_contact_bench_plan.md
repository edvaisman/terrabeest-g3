# Wet contact and capstan bench measurements

Proposed, unexecuted measurements for TerraBeest Track A and the wet-capstan portion of Track D. The frozen `HOLD_03_WetMudDesc22` replay had 42.5% support, and its descent valve stayed closed. The capstan-only liner perturbation gave 37.8% support at the canonical timestep. Increasing boot traction affected the chassis pose and produced a modeled thigh-clearance violation. Measure both tip types and the capstan under matched contamination before choosing a hardware change. [Clearance audit](../experiments/wet_descent_clearance.md) · [Attribution](https://github.com/edvaisman/terrabeest-g3/pull/8) · [Track A](https://github.com/edvaisman/terrabeest-g3/issues/2) · [Track D](https://github.com/edvaisman/terrabeest-g3/issues/5)

## Test conditions and matrix

Use the audit's Node `22.22.0`, 0.5 ms replays as the initial operating-envelope source. Record source commit, scenario, timestep, sample filters and the requested and achieved test values. Approach speed, strut shortening speed and cable payout speed are different quantities. Measure the linkage ratio and drum radius before converting simulated strut loads or speeds to rig settings. Use the existing `340 N` analytical strut load as a separately identified reference where relevant. Fixture and specimen ratings determine the reachable range. Record unavailable or censored settings when those ratings constrain the test.

| Factor | Screening levels and order |
| --- | --- |
| Specimens | As-built G3 boot strut tip, G3 pole tip and open 60° drum with its actual cord and 3.5 wraps. Photograph and measure contact geometry, materials, surface condition, cord diameter and routing. Test candidate revisions against their matched baselines after the rig resolves the controls. |
| Exposure | Clean dry, water-only and slurry, with common solids batch and water source across the three specimen types. Measure before and after cleaning to check carryover. Use fresh tip tracks and condition or replace cord and drum runs to the predeclared wear state. |
| Tips | First run all three exposures at the middle load and nominal as-built orientation for both tip types. For slurry and water, cross the low, middle and high normal loads and slip speeds. At the middle load repeat motion along and across the slope at nominal attack angle and at ±10° where the mounting permits. For consequential conditions, record a fresh joint load/speed trace and verify with a controlled normal-load pulse. |
| Capstan | Start with the stationary drum and measured tail tensions of 2, 3.5 and 7 N. For each exposure measure static holding and kinetic sliding at cable speeds derived from the measured linkage and audited shortening range. Then repeat relevant cases in the assembled hub at locked, partially released and fully released commands, including low-speed take-up. Log commanded and measured pilot and valve positions independently. |
| Durability | Hold and release checks at cycles 0, 100, 500 and 1,000 on the wet capstan. Specify load, speed, dwell, stroke, replenishment, inspection and degradation stop criteria before cycling. Keep each hardware replicate's cycle history intact. Run pre/post tests for tips when deposition, wear or plugging makes the result history-dependent. |

### Initial rig settings from the replay

These rounded screening levels span loaded-contact quantiles in the frozen and high-traction cases. Their source is the 0.5 ms envelope in the audit JSON with `F_n > 15 N`. Kinetic traverse speeds reflect the pre-force tip speed on solver slip-flag steps. Run breakaway separately with a stationary dwell. The rare simulated extrema, about 534 N boot normal load and 437 N pole normal load across these replays, are useful for a separate transient review. Fixture ratings come from the rig design and calibration.

| Proposed screening setting | Low | Middle | High |
| --- | ---: | ---: | ---: |
| Boot tip surface-normal load | 85 N | 170 N | 300 N |
| Pole tip surface-normal load | 20 N | 50 N | 150 N |
| Boot tip kinetic traverse speed | 0.025 m/s | 0.20 m/s | 1.4 m/s |
| Pole tip kinetic traverse speed | 0.22 m/s | 1.3 m/s | 3.0 m/s |
| Boot axial shortening reference | 0.02 m/s | 0.20 m/s | 0.60 m/s |
| Pole axial shortening reference | 0.02 m/s | 0.25 m/s | 1.7 m/s |

Set capstan cable speeds from the corresponding axial shortening levels after measuring tendon travel per unit of strut travel. Use that mapping and assembled force calibration to set the high-side loads. For context the boot's loaded axial-force median ranges from 110 to 194 N across these runs and its 90th percentile reaches 339 N. The loaded pole median ranges from 36 to 56 N and its 90th percentile reaches 151 N. These axial values include the model's transmission behavior and need the measured mapping before use as cable tensions. The left boot is unloaded at the decisive clearance sample, so the loaded-contact screen addresses traction and braking. Fit and swing clearance need their own measurement.

Use at least three independently mixed wet batches and three distinct specimens per hardware revision in the comparison screen. Expose each revision to every batch with crossed or balanced specimen allocation so that batch and specimen effects can be estimated separately. Balance test order within batch. Use fresh tracks or repeats within a block to estimate repeatability. Report specimen and batch spread separately from repeat-sample noise. Predetermine the number of runs and acceptance for an enlarged test before comparing candidates. The initial screen estimates variation with a small sample.

### Matched exposure

Use the same aliquoted slurry batch, preparation time and carrier water for paired tip and capstan tests. Pick the representative mineral source and substrate before comparing designs. Keep a retained sample. Record dry solids fraction by mass, sieve band and size distribution, mixing and settling times, ambient and fluid temperature, water chemistry if relevant, and initial/final concentration. Identify water-only controls and dry references explicitly. Use a fixed, documented dose and exposure time for each interface. For a tip tray, record bed depth, preparation and compaction, substrate texture and actual slope, and enforce adequate clearance from tray walls and base. A moisture film on a rigid coupon and a deformable bed are distinct test conditions. For the drum, log slurry mass or flow, exposure placement, pre-wetting and soak time, drainage and replenishment. Apply an equal external ingress challenge to open and sealed designs and record material collected inside. Match the contaminant inputs and report the exposure that each interface receives.

## Tip traction procedure

Mount the original boot strut pad or pole tip on a fixture with an adjustable attack angle and controlled normal loading. A three-axis load cell and an independent optical or displacement measurement of the tip relative to the specimen track provide the primary channels. A load-controlled traverse or specimen sled sets velocity and direction. Establish the flat reference, then use the 22° surface at the same surface-normal loads and tip-to-surface orientation. Tare moving fixture weight and gravity in each orientation. Subtract velocity-dependent fixture drag measured with the tip unloaded and check the sign conventions with known loads.

For unit outward surface normal `n` and ground-on-tip force `F`, compute `F_n = n · F` and `F_t = F − F_n n`. Record the component opposing the direction of motion in addition to `|F_t|` to reveal lateral force. Set a normal load, hold a declared dwell, then ramp tangential demand at a declared rate until independent tip tracking confirms sustained relative sliding. Choose a displacement threshold above the combined sensor and fixture compliance uncertainty. Prespecify the threshold and reprocess pilot records with a second defensible threshold. Report peak `|F_t|/F_n` at first breakaway, the slip distance and the load dwell creep. Run the planned velocity sweep on fresh tracks. Report kinetic ratios from predeclared steady windows excluding ramp and stop transients, along with the mean resistance `∫|F_t|dt / ∫F_ndt`. Flag intermittent stick-slip and retain minimum sustained resistance and penetration/build-up observations. Reject friction ratios below the calibrated minimum normal load and retain the raw measurements with that flag.

The static inclined-block reference is `tan(22°) = 0.404`. Dynamic contact direction and normal loading determine the supported share of chassis weight. Record normal and tangential force histories and tip motion so a future comparison can use both `F_n cos(22°)` and the vertical projection of `F_t`. A difference between breakaway, near-zero speed and steady-slip behavior tests the suitability of the solver's single traction coefficient.

## Capstan hold and release procedure

Use an instrumented, guarded tendon path with independent high-side and tail tension cells positioned close to the working wrap. Measure cable motion on both sides and drum rotation. Add a drum reaction torque sensor or a calibrated torque arm and a drum temperature sensor. Measure the assembled groove angle `β`, effective radius and occupied wrap angle `θ` with the installed wet and dry cord. Retain raw load-cell readings near the drum and quantify each guide's friction from blank runs.

1. **Fixed-drum friction.** With the sprag/pawl and damper bypassed in the dedicated fixed-drum fixture, apply a known tail tension. Ramp high-side tension to confirmed sustained cable motion relative to the drum, then drive at each prescribed cable speed. Log peak hold, time-dependent creep at a predeclared service load and dwell, and the stable sliding bands of both tensions and temperature. Record a censored hold bound when the load limit is reached before slip. This measures the tendon/drum interface.
2. **Assembled lock and release.** Restore the normal springs, pilot/valve linkage, sprag, rewind reel and damper. Record tail force versus measured pilot/valve travel in both directions unloaded and with the representative high-side load. For each commanded release state record residual drag during payout and return, breakaway peak, delay from command to release, travel before relock, force overshoot and integrated net work per cycle. Tag pawl or governor intervention so its force contribution is kept out of the friction fit. If a travel limit stops a trial before release, retain any jam and right-censor the release time. Watch for wear, swelling, ingress, winding/routing changes and heating through the wet cycle series.
3. **Backup arrest.** After fixture capacity is established, use a separately guarded bounded-energy test with an independent mechanical catch to characterize pawl and governor. Increase commanded slip energy in stages within the rated fixture. Record engagement travel, response time, peak force and torque, stopping distance, speed and post-event damage. The model uses pawl engagement after 4 mm of accumulated commanded-lock slip, a 1,400 N supported force floor when engaged, and governor onset above 0.35 m/s strut shortening. Those parameters define comparisons for the test report. Actual release and arrest demands depend on the measured transmission ratio and assembled mechanism.

Report `G_s = T_high/T_tail` at incipient slip and `G_k = T_high/T_tail` over stable sliding as primary friction observables. In ideal symmetric V-groove two-wall contact, `ln(G) = μ θ/sin(β/2)` and `θ = 2π × wraps` in radians. Infer `μ = sin(β/2) ln(G)/θ` only over the measured full/contacted wrap. Near zero tail tension report absolute force/torque and mechanical release state because the ratio becomes ill-conditioned. At steady state with equal effective radii, the reaction torque magnitude checks `r (T_high − T_tail)`, after blank losses. With unequal lead radii use `r_high T_high − r_tail T_tail`. With a fixed drum and constant line speed `v`, friction power is `(T_high − T_tail) v`, providing a steady thermal comparison. For the rotating or compliant assembly record signed force/velocity pairs and shaft torque/speed at the boundaries, then integrate net input work over a closed cycle and verify repeatable end states. Keep recoverable elastic energy and rewind work visible in the report.

At nominal 60° and 3.5 wraps, `θ = 21.99 rad`. For 7 N tail and the frozen wet simulation coefficients `0.105/0.088`, the ideal model gives approximately 709 N static and 336 N kinetic high-side tension. Gen 3.1 uses the same 250×/200× gain caps in the simulator and analytical package, corresponding to 1,750 N and 1,400 N at 7 N tail. Publish both measured gains and measured high-side limits so a later model can test this mapping. The prior `μ_k ≥ 0.12` liner design target is a characterization reference. Actual wet support and release trade-offs require different observables. [Capstan accounting and parity correction](https://github.com/edvaisman/terrabeest-g3/pull/14)

## Instrument checks and uncertainty

- Calibrate force with known traceable loads across the used range, including the low-force tail cell. Measure cross-axis coupling using combined normal and tangential loads, and record tare before and after each batch. Calibrate displacement and speed in both directions, torque with a known lever and load, and thermometers against a reference. Record calibration IDs and the valid range of each channel. Flag saturation or fixture deflection.
- Use a hardware-synchronized clock for force, position, speed and state. Use pilot transients to choose sampling and anti-alias settings, starting at 1 kHz for dynamic channels. Confirm that peak force and release latency are stable at a higher rate or report the achieved bandwidth limitation. Retain unfiltered samples and track the filter and phase delay used for reported extrema.
- Propagate force calibration, alignment, cross-talk, fixture compliance and repeatability through the ratios. For a simple tip ratio `μ = T/N`, `u²(μ) ≈ (u(T)/N)² + (μu(N)/N)² − 2μ cov(T,N)/N²` before adding angle and repeat contributions. Near `μ = 0.55`, a 0.25° basis error can shift the ratio by about 0.006. For capstan gain propagate uncertainty in `ln(G) = ln(T_high) − ln(T_tail)`, then include wrap and groove angle uncertainty for inferred `μ`. Report calibration uncertainty and between-run/specimen/batch variance as distinct estimates. Plan for expanded instrument uncertainty near or below 0.03 in tip friction ratio when comparing the simulation's 0.55 and 0.72 reference levels. Treat that value as a resolution target for the experiment.
- Document conditions where the confidence interval straddles a design comparison or the rig samples too little of the envelope. Preserve unsuccessful releases, missed arrest events, negative traction comparisons and censored trials with reasons and raw logs.

## Records and engineering handoff

Store SI-unit time series and a machine-readable run index with these fields. Record artifact checksums and script revision for processed results.

| Record | Minimum fields |
| --- | --- |
| Run index | Run ID, date, protocol and hardware revisions, specimen and batch IDs, calibration IDs, model version and chosen operating bin, exposure state/dose, fresh track or cycle count, fixture configuration, target and measured settings, validity/censoring reason, notes and raw file hash |
| Tip waveform | Time, three-axis force, calibrated normal and tangent basis, tip and surface displacement/velocity, normal actuator load, specimen orientation, slip/load-cycle state |
| Capstan waveform | Time, high and tail tension, cable displacement/velocity on both sides, drum angle/speed and reaction torque, pilot/valve travel, release/lock and arrest event markers, drum temperature, cycle count |
| Derived result | Event timestamps and extraction windows, static and kinetic ratios with uncertainty, measured load/speed domain, creep/slip, peak and sustained forces, release/relock latency and work, wear observations, fit residuals and censoring classification |

Report measured distributions by specimen, contamination, angle, normal load and velocity. Compare measured traction and capstan intervals to the audited simulation inputs with their load/speed overlap, then identify which effects the present model can represent. A hardware candidate should move forward to modeling only when its measured benefits exceed measurement noise and the release, force, wear and collision implications can be tested. Keep the frozen scenarios and acceptance thresholds for the later 14-scenario evaluation. [Agent engineering contract](https://github.com/edvaisman/terrabeest-g3/blob/c0bcf8d/AGENTS.md)

### Reduce a calibrated recording

Create a calibrated SI-unit derivative of the raw waveform and keep the raw file and calibration record with the run index. From the repository root, run the standard-library Python reducer. It writes JSON to stdout and records SHA-256 digests of the metadata, calibrated waveform and reducer source.

```sh
python3 tools/reduce_wet_contact.py run.json calibrated.csv > reduced.json
python3 -m unittest discover -s tools -p test_reduce_wet_contact.py
```

Each run sidecar has `schema_version: 1`, one `kind`, a `run_id`, and a `windows` list with unique IDs and `start_s` and `end_s` times. Preserve the specimen, batch, exposure and calibration records from the run index in the sidecar or cross-reference them by ID. A window can carry a `phase` label, such as `breakaway` or `steady_sliding`, and other event or processing notes. Choose windows from synchronized motion and state logs according to the test protocol. For example, a tip sidecar could use the following shape and specify a 15 N calibration floor if the instrument supports it.

```json
{
  "schema_version": 1,
  "run_id": "example-tip",
  "kind": "tip",
  "normal": [0, 0, 1],
  "travel_direction": [1, 0, 0],
  "min_denominator_n": 15,
  "windows": [{"id": "slide-1", "phase": "steady_sliding", "start_s": 0.5, "end_s": 1.5}]
}
```

| Kind | Required calibrated CSV columns | Additional sidecar fields |
| --- | --- | --- |
| `tip` | `t_s,fx_n,fy_n,fz_n,vx_mps,vy_mps,vz_mps` | Outward unit `normal`, unit tangent `travel_direction` for the window's intended motion, and positive `min_denominator_n` for normal force. Use ground-on-tip force and tip velocity relative to substrate, both in the same frame as the basis. For reversed motion, declare the reversed direction in a separate reduction. |
| `fixed_capstan` | `t_s,high_n,tail_n,cable_speed_mps` | Measured `groove_angle_deg`, effective `wraps`, and positive `min_denominator_n` for tail tension. Tensions are magnitudes. Use independently measured cable motion relative to the stationary drum. |
| `assembled_release` | `t_s,high_n,tail_n,high_mps,tail_mps,shaft_nm,shaft_radps` | The positive direction of each cable velocity follows the force applied to the assembly at that boundary. Shaft torque and angular speed share a sign convention so their product is positive for power into the assembly. Use separate channels for distinct energy inputs. |

Time samples must be strictly increasing. Annotated windows use the samples within their inclusive bounds and report the actual sampled endpoints and maximum sample interval. The reducer integrates with the trapezoidal rule using the recorded intervals. Ratios use only samples meeting the denominator floor and integrate only intervals with both endpoints eligible. Output includes eligible duration so analysts can judge coverage. Flag instrumentation gaps in the window annotations and check the maximum interval before using an integrated result.

Set a window's `status` to `censored` with a `reason` for a load or travel limit. The reducer retains observed forces and partial travel or work and leaves inferred friction and gain empty. Use `invalid` and a reason when measurements fail quality checks. Empty metrics and coverage fields distinguish those windows in the output. The default `complete` status identifies a usable annotated window. Interpret an assembled window's summed boundary work as cycle loss only after verifying repeatable end states. Calibration, breakpoint selection, uncertainty, and cross-specimen statistics are separate steps. The reducer's tests use synthetic force and velocity traces.
