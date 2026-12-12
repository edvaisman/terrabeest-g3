#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { scenarios } = require('../g3_scenarios.json');
const { matrix } = require('../g3_results_summary.json');
const { overrides } = require('./v4_candidate');
const { score } = require('./v4_verification');

const original = structuredClone(scenarios);
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(join(__dirname, 'v4_candidate.js'), 'utf8'), sandbox);
for (const sc of scenarios) {
  for (const mode of ['8a', '8b', 'dual']) {
    const params = overrides(sc, mode);
    const fromWindow = sandbox.window.TB4.overrides(sc, mode);
    assert.deepEqual({ ...fromWindow }, params);
    assert.deepEqual(overrides({ ...sc, id: 'anonymous' }, mode), params);
    assert.equal(params.dist_pod_trim_x, undefined);
    assert.equal(params.payload_mass, undefined);
    assert.equal(params.cam_notch, undefined);
  }
  assert.deepEqual(overrides(sc), overrides(sc, 'dual'));
}
assert.deepEqual(scenarios, original);
assert.deepEqual(overrides({}, '8a'), {
  pack_com_aft_offset: 0.030,
  regen_k: 7500, regen_c: 3,
  boot_lift_thresh: 4, boot_lift_span: 4,
  pole_lift_thresh: 1.5, pole_lift_span: 2,
  ground_c: 15,
});
assert.deepEqual(overrides({}, '8b'), { ...overrides({}, '8a'), pack_com_aft_offset: 0.015 });
assert.equal(overrides({ terrain: { soilModel: 'bekker' } }).ground_c, undefined);
assert.throws(() => overrides({}, 'optimize'), RangeError);
assert.throws(() => overrides({ extra: { payload_mass: NaN } }), TypeError);
for (const [kg, degrees, expected] of [[29.9, 4.9, '8b'], [30, 0, '8a'], [25, 5, '8a'], [25, -22, '8b']]) {
  const input = { extra: { payload_mass: kg }, terrain: { gradeDeg: degrees } };
  assert.deepEqual(overrides(input), overrides(input, expected));
}
console.log('PASS: 42 browser/Node preset comparisons, thresholds, immutability and soil isolation');

// Synthetic boundary values exercise scoring only. They are never benchmark evidence.
const rows = matrix.G3_RegenDist.map(r => ({
  id: r.scenario,
  dual: { ...r, dryMassKg: 4, invWposW: 27, meanL5S1N: 500, meanExtGndPct: 98.6, passed: true, fails: [] },
}));
const get = id => rows.find(entry => entry.id === id).dual;
get('HOLD_04_Heavy35kg').invWposW = 42;
get('CORE_04_Uphill10').meanExtGndPct = 87.9;
get('HOLD_03_WetMudDesc22').meanExtGndPct = 78;
assert.ok(score(rows).every(g => g.passed));
get('CORE_02_Level5min').invWposW = 27.1;
get('CORE_01_Level60s').meanL5S1N = 501;
get('HOLD_04_Heavy35kg').invWposW = 42.1;
get('CORE_04_Uphill10').meanExtGndPct = 87.8;
get('HOLD_03_WetMudDesc22').meanExtGndPct = 77.9;
get('HOLD_03_WetMudDesc22').passed = false;
get('HOLD_06_JamEject').forceWhileDetached = 1;
get('CORE_07_Log45cm').collObs = 1;
assert.equal(score(rows).filter(g => !g.passed).length, 8);
console.log('PASS: simulated engineering targets graded independently of canonical verdicts');

// Use the shipped HTML embed, alongside the proposed external preset, without
// modifying the Gen 3.1 page. A VM test does not exercise the visible controls.
const html = readFileSync(join(__dirname, '..', 'terrabeest_g3_sim.html'), 'utf8');
const engine = html.match(/<script id="g3PhysicsEngine">([\s\S]*?)<\/script>/)[1];
vm.runInNewContext(engine, sandbox);
const cli = require('../g3_physics');
function trajectory(tb, preset, sc) {
  const { world, planner } = tb.buildScenarioFromSpec(sc);
  const params = tb.presetArch('G3_RegenDist', { ...sc.extra, cam_notch: sc.camNotch, ...preset(sc) });
  const sim = new tb.TerraBeestG3Sim(params, world, planner);
  for (let i = 0; i < 2000; i++) sim.step(0.0005, i === 1999);
  const tel = sim.lastTel;
  return [tel.extGndSupportPct, tel.F_L5S1_N, tel.gaitS, tel.EerrPct, sim.st.W_total];
}
let maxDiff = 0;
for (const id of ['CORE_01_Level60s', 'CORE_04_Uphill10', 'HOLD_04_Heavy35kg']) {
  const sc = scenarios.find(s => s.id === id);
  const a = trajectory(cli, overrides, sc);
  const b = trajectory(sandbox.window.TerraBeestG3, sandbox.window.TB4.overrides, sc);
  maxDiff = Math.max(maxDiff, ...a.map((v, i) => Math.abs(v - b[i])));
}
assert.ok(maxDiff < 1e-9);
console.log('PASS: HTML engine + dual preset vs CLI on three 1 s trajectories, maxAbsDiff =', maxDiff);
