#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { build } = require('./build');
const { overrides } = require('../experiments/v4_candidate');
const { evaluateRun } = require('../g3_runner');
const TB = require('../g3_physics');
const { scenarios } = require('../g3_scenarios.json');

const html = build();
assert.equal(build(), html, 'nondeterministic build');
assert.doesNotMatch(html, /<(?:script|link|img)\b[^>]*(?:src|href)\s*=|@import\b/i);
const ids = Array.from(html.matchAll(/<\w+\s[^>]*?\bid="([^"]+)"/g), m => m[1]);
assert.equal(ids.length, new Set(ids).size, 'repeated DOM id');
const scripts = Object.fromEntries(Array.from(html.matchAll(/<script id="(\w+)"[^>]*>([\s\S]*?)<\/script>/g),
  m => [m[1], m[2]]));
const hashes = JSON.parse(scripts.manifest);
for (const [id, file] of Object.entries({ g3PhysicsEngine: 'g3_physics.js', g3ScenariosData: 'g3_scenarios.json',
  v4Candidate: 'experiments/v4_candidate.js', v4Run: 'lab/run.js' })) {
  assert.equal(scripts[id], fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
  assert.equal(hashes[id], createHash('sha256').update(scripts[id]).digest('hex'));
}

// Tiny DOM and drawing substitutes let us exercise the inline script without
// installing a browser. Layout and actual rendering require separate visual QA.
const noop = () => {};
const drawer = new Proxy({createLinearGradient: () => ({ addColorStop: noop })}, {
  get: (ctx, key) => ctx[key] || noop,
});
function element(id) {
  return {
    textContent: scripts[id], value: id === 'selectTrace' ? 'l5' : '',
    style: {}, classList: { toggle: noop, contains: () => false }, checked: true,
    appendChild: noop, addEventListener: noop, click: noop, getContext: () => drawer,
    getBoundingClientRect: () => ({ width: 360, height: 270 }),
  };
}
const dom = Object.fromEntries(ids.map(id => [id, element(id)]));
let frame, file;
const ctx = vm.createContext(vm.constants.DONT_CONTEXTIFY);
Object.assign(ctx, {
  document: { documentElement: element(), getElementById: id => dom[id], createElement: element, querySelectorAll: () => [] },
  addEventListener: noop, getComputedStyle: () => ({ getPropertyValue: () => '' }),
  requestAnimationFrame: fn => { frame = fn; }, setTimeout: noop,
  URL: { createObjectURL: blob => { file = blob.text; } },
  Blob: class { constructor(parts) { this.text = parts.join(''); } },
});
ctx.window = ctx;
for (const id of ['g3PhysicsEngine', 'v4Candidate', 'v4Run', 'v4Lab']) {
  vm.runInContext(scripts[id], ctx, { filename: id });
}
const capture = () => { dom.btnExportJson.onclick(); return JSON.parse(file); };
const change = (id, value) => { dom[id].value = value; (dom[id].oninput || dom[id].onchange)(); };
for (const sc of scenarios) {
  change('selScenario', sc.id);
  const snapshot = capture();
  assert.equal(snapshot.custom, false, sc.id);
  assert.deepEqual(snapshot.sc, sc);
  assert.deepEqual(snapshot.runs.map(run => run.design), ['dual', 'G3_RegenDist']);
  assert.deepEqual(snapshot.runs[0].parameters, TB.presetArch('G3_RegenDist', {
    ...sc.extra, cam_notch: sc.camNotch, ...overrides(sc),
  }));
  assert.deepEqual(snapshot.runs[1].parameters, TB.presetArch('G3_RegenDist', {
    ...sc.extra, cam_notch: sc.camNotch,
  }));
}
change('selScenario', scenarios[0].id);
change('slPayload', 30);
assert.equal(capture().runs[0].parameters.pack_com_aft_offset, 0.03);
change('slPayload', 25);
change('slGrade', 5);
assert.equal(capture().runs[0].parameters.pack_com_aft_offset, 0.03);
change('selArch', '8b');
assert.equal(capture().runs[0].parameters.pack_com_aft_offset, 0.015);
change('slRegenK', 9000);
assert.deepEqual(capture().runs.map(r => r.parameters.regen_k), [9000, 11000]);
dom.btnDefaults.onclick();
assert.equal(capture().custom, false);
dom.btnPlay.onclick(); frame(50); frame(66); dom.btnPlay.onclick();
dom.btnStep.onclick();
dom.btnJamBoot.onclick();
dom.btnStep.onclick();
dom.btnEject.onclick();
dom.btnStep.onclick();
const replay = capture();
assert.equal(replay.faults.length, 2);
assert.equal(replay.steps, 333);
assert.equal(replay.runs[0].samples.length, 17);
assert.deepEqual(replay.runs[0].samples.map(s => s.t), replay.runs[1].samples.map(s => s.t));
for (const run of replay.runs) {
  assert.equal(run.parameters.jam_strut_idx, 0);
  assert.equal(run.samples.at(-1).engaged, false);
}
dom.btnExportCsv.onclick();
assert.equal(file.split('\n').length, 1 + 2 * replay.runs[0].samples.length);
dom.btnCompare.onclick(); assert.equal(capture().runs.length, 1);
dom.btnCompare.onclick(); assert.equal(capture().runs.length, 2);
console.log('PASS: offline deterministic embeds, all scenario parameters, presets, controls, faults and exports');

// Evaluate the browser code against the independent CommonJS instance and
// validate sampling, terminal-step inclusion and the release-time denominator.
const full = process.argv.includes('--full');
let maxDiff = 0;
function near(a, b) {
  const d = Math.abs(a - b);
  assert(d < 1e-9, `${a} vs ${b}`);
  maxDiff = Math.max(maxDiff, d);
}
for (const sc of scenarios) {
  const spec = full || sc.isEject ? sc : { ...sc, duration: 0.25 };
  const n = Math.round(spec.duration / 0.0005);
  const pair = ctx.TB4Run.create(spec, 'dual', 'G3_RegenDist');
  pair.advance(7);
  pair.advance(63);
  pair.advance(n + 100);
  const result = pair.snapshot();
  assert.equal(result.steps, n);
  assert(result.complete);
  for (const run of result.runs) {
    const ov = run.design === 'dual' ? overrides(sc) : {};
    const { summary: oracle } = evaluateRun('G3_RegenDist', spec, 0.0005, ov);
    const p = TB.presetArch('G3_RegenDist', { ...sc.extra, cam_notch: sc.camNotch, ...ov });
    const {world, planner} = TB.buildScenarioFromSpec(spec);
    const sim = new TB.TerraBeestG3Sim(p, world, planner);
    let index = 0;
    for (let k = 0; k < n; k++) {
      const t = sim.step(0.0005, k % 20 === 0 || k === n - 1);
      if (!t) continue;
      const row = run.samples[index++];
      near(row.t, t.t); near(row.ext, t.extGndSupportPct);
      near(row.l5, t.F_L5S1_N); near(row.total, t.pwr.total);
    }
    assert.equal(index, run.samples.length);
    for (const [key, precision] of Object.entries({
      invWposW: 1, netWorkW: 1, meanExtGndPct: 1, meanL5S1N: 0, routeDistM: 2,
      forceWhileDetached: 0, collHuman: 0, collObs: 0, collArmPod: 0,
    })) assert.equal(+run.summary[key].toFixed(precision), oracle[key], sc.id + ' ' + key);
  }
}
console.log(`PASS: ${scenarios.length} scenario pairs, ${full ? 'full duration' : '250 ms + full jam/eject'}, maxAbsDiff=${maxDiff}`);
