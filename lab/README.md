# TerraBeest v4 comparison lab

**Development only.** The candidate presets are design experiments from RFC #23. The model still assumes Gen 3.1's 4.180 kg dry mass. These simulations do not establish human safety, metabolic savings or a verified v4 release.

## Build and check

From the repository root, use the pinned Linux x64 Node.js 22.22.0 runtime. The builder uses the standard library, the existing Gen 3.1 offline viewer and local source files.

```sh
node lab/test.js
node lab/build.js /tmp/terrabeest-v4-lab.html
```

Choose a new output path for each build. The builder refuses to overwrite files. Open the generated HTML locally, including without an internet connection. Keep the generated file out of source control and Sites pending the full release decision.

`node lab/test.js` checks deterministic offline embeds, matching scenario parameters, changing settings, fault injection, synchronized paired samples and both exports. It runs the actual inline scripts in a Node VM with DOM and canvas substitutes. It compares 250 ms of every route and the full jam/eject replay against Node, with a tolerance of 1e−9 for sampled time, support, L5/S1 and power and the benchmark runner's precision for reported summaries. Use `node lab/test.js --full` to check the entire duration of all 14 paired routes. These checks cover numerical and control behavior. Test real rendering, pointer input, downloads and keyboard navigation separately in desktop and mobile browsers before release.

## Compare designs

Press **Play** to start synchronized views of dual trim and Gen 3.1. Each has its own independently evolving dynamics and gait. Select a quick scenario to start a run or choose any of the 14 cases in the scenario menu. Drag or use the camera controls to rotate both views together. Pause and step 50 ms to inspect motion. The charts display the most recent five seconds of sampled motion.

The dual preset sets the nominal pack offset to 30 mm for a payload of at least 30 kg or grade of at least 5°, otherwise 15 mm. Presets 8a and 8b keep fixed 30 mm and 15 mm offsets, respectively. The scenario's separate forward trim and solver clamp still apply. The design disclosure displays the resulting offset.

Changing a design, route, comparison setting or physical control restarts the pair. Spring edits apply only to the primary design. Playback speed changes the viewing rate only. The route's original gait stays in place during terrain edits. Use **Reset Sliders** to recover the scenario defaults. Jam and eject commands affect both runs. Edits and manual faults are exploratory and cannot satisfy the frozen benchmarks.

## Export evidence

JSON includes the current scenario, manual fault times, parameters, summary statistics, full sampled traces and source hashes. CSV includes both labeled traces for the elapsed run. The solver advances in fixed 0.5 ms steps and records samples at 100 Hz plus the final step, following `g3_runner.js`. After ejection the work rate uses the engaged duration. The traces record instantaneous signed power while the effort summary reports accumulated positive work per engaged second. The pinned CLI runner remains authoritative for pass/fail decisions.
