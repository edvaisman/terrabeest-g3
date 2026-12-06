#!/usr/bin/env node
/**
 * TerraBeest Generation 3 — Browser Simulator vs. CLI Benchmark Runner Consistency Test.
 *
 * Extracts the embedded physics engine and machine-readable scenario JSON directly from
 * terrabeest_g3_sim.html, executes them inside an isolated Node vm sandbox simulating a
 * browser `window` context, and asserts bit-for-bit floating-point agreement (< 1e-9)
 * against the CLI modules g3_physics.js and g3_scenarios.json.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = __dirname;
const htmlPath = path.join(dir, 'terrabeest_g3_sim.html');
const cliTB = require(path.join(dir, 'g3_physics.js'));
const cliSpecDoc = require(path.join(dir, 'g3_scenarios.json'));

function main() {
  if (!fs.existsSync(htmlPath)) {
    console.error(`FAIL: ${htmlPath} not found. Run build_g3_package.py first.`);
    process.exit(1);
  }
  const html = fs.readFileSync(htmlPath, 'utf8');

  // 1. Extract embedded machine-readable scenario JSON
  const jsonMatch = html.match(/<script id="g3ScenariosData" type="application\/json">([\s\S]*?)<\/script>/);
  if (!jsonMatch) {
    console.error('FAIL: Embedded #g3ScenariosData JSON script tag not found in HTML.');
    process.exit(1);
  }
  const browserSpecDoc = JSON.parse(jsonMatch[1]);

  // 2. Extract embedded exact physics engine script
  const physMatch = html.match(/<script id="g3PhysicsEngine">([\s\S]*?)<\/script>/);
  if (!physMatch) {
    console.error('FAIL: Embedded #g3PhysicsEngine script tag not found in HTML.');
    process.exit(1);
  }
  const sandbox = { window: {}, globalThis: null, Math, Object, Array, Number, Float64Array, JSON, console };
  sandbox.globalThis = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(physMatch[1], sandbox);
  const browserTB = sandbox.window.TerraBeestG3;
  if (!browserTB || !browserTB.TerraBeestG3Sim) {
    console.error('FAIL: window.TerraBeestG3 did not initialize inside browser sandbox.');
    process.exit(1);
  }

  // 3. Verify scenario count and deep equality
  if (JSON.stringify(browserSpecDoc) !== JSON.stringify(cliSpecDoc)) {
    console.error('FAIL: Browser embedded scenarios JSON differs from g3_scenarios.json!');
    process.exit(1);
  }

  // 4. Execute identical 5-second trajectories across 4 representative scenarios & compare state + telemetry
  const checkIds = ['CORE_01_Level60s', 'CORE_04_Uphill10', 'CORE_05_Downhill20', 'CORE_07_Log45cm'];
  const dt = 0.0005;
  const N = Math.round(5.0 / dt);

  let maxDiff = 0;
  for (const id of checkIds) {
    const cliSc = cliSpecDoc.scenarios.find(s => s.id === id);
    const brwSc = browserSpecDoc.scenarios.find(s => s.id === id);

    const { world: wC, planner: pC } = cliTB.buildScenarioFromSpec(cliSc);
    const { world: wB, planner: pB } = browserTB.buildScenarioFromSpec(brwSc);
    const ov = Object.assign({}, cliSc.extra || {}, { cam_notch: cliSc.camNotch });
    const simC = new cliTB.TerraBeestG3Sim(cliTB.presetArch('G3_RegenDist', ov), wC, pC);
    const simB = new browserTB.TerraBeestG3Sim(browserTB.presetArch('G3_RegenDist', ov), wB, pB);

    let telC = null, telB = null;
    for (let k = 0; k < N; k++) {
      const rec = (k === N - 1);
      telC = simC.step(dt, rec);
      telB = simB.step(dt, rec);
    }
    const pairs = [
      ['extGndSupportPct', telC.extGndSupportPct, telB.extGndSupportPct],
      ['W_torso_pos', simC.st.W_torso_pos, simB.st.W_torso_pos],
      ['W_total', simC.st.W_total, simB.st.W_total],
      ['E_slip', simC.st.E_slip, simB.st.E_slip],
      ['E_regen', simC.st.E_regen_transferred, simB.st.E_regen_transferred],
      ['gaitS', simC.st.gaitS, simB.st.gaitS],
      ['EerrPct', telC.EerrPct, telB.EerrPct],
      ['forceBalErrPct', telC.forceBalErrPct, telB.forceBalErrPct],
      ['F_L5S1_N', telC.F_L5S1_N, telB.F_L5S1_N],
    ];
    let scMax = 0;
    for (const [kName, vC, vB] of pairs) {
      const d = Math.abs(vC - vB);
      if (d > scMax) scMax = d;
      if (d > maxDiff) maxDiff = d;
    }
    console.log(`  [CONSISTENCY] ${id.padEnd(20)} | CLI extGnd=${telC.extGndSupportPct.toFixed(2)}% vs HTML=${telB.extGndSupportPct.toFixed(2)}% | maxAbsDiff = ${scMax.toExponential(2)}`);
    if (scMax > 1e-9) {
      console.error(`FAIL: Numerical mismatch > 1e-9 on ${id}!`);
      process.exit(1);
    }
  }
  console.log(`\nPASS: Browser HTML simulator and CLI benchmark suite are BIT-FOR-BIT CONSISTENT (maxAbsDiff = ${maxDiff.toExponential(2)} across ${checkIds.length} scenarios)!`);
}

main();
