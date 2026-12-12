'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const TB = require('../g3_physics');
const { evaluateRun } = require('../g3_runner');
const { scenarios } = require('../g3_scenarios.json');
const { proposal, Watch, withObserver, soilCases } = require('./v4_pilot_audit');

function fixture() {
  const watch = new Watch();
  const tel = {
    engaged: true, bootAttached: [true, true], handAttached: [true, true],
    alphaDesc: 1, strutState: Array(4).fill('LOCKED'), gFn: Array(4).fill(100),
  };
  const cmd = { inSwing: Array(4).fill(false) };
  const p = {};
  let t = 0;
  function tick(level = 0.85, i = 0) {
    const alpha = Array(4).fill(1);
    alpha[i] = level;
    watch.observe(tel, cmd, alpha, p, t);
    t += 0.0005;
  }
  return { watch, tel, cmd, p, tick };
}

test('counts one command and one associated slip/free episode across many steps', () => {
  const { watch, tel, tick } = fixture();
  tick(0.851);
  assert.equal(watch.counts.boot.loaded, 0);
  tick();
  assert.equal(watch.counts.boot.loaded, 1);
  assert.equal(watch.counts.boot.loadedSlipOrFree, 0);
  tel.strutState[0] = 'SLIP';
  tick(); tick();
  tel.strutState[0] = 'FREE';
  tick(); tick();
  const c = watch.counts.boot;
  assert.equal(c.loadedSlip, 1);
  assert.equal(c.loadedFree, 1);
  assert.equal(c.loadedSlipOrFree, 1);
  assert.deepEqual(c.firstLoss, { strut: 0, commandS: 0.0005, lossS: 0.001, groundN: 100, state: 'SLIP' });
  tick(1); tick();
  assert.equal(c.loaded, 2);
  assert.equal(c.loadedSlipOrFree, 2);
});

test('ignores swing, descent, release, detachment, faults and unloaded contact', () => {
  const cases = [
    ['swing', f => { f.cmd.inSwing[2] = true; }],
    ['descent', f => { f.tel.alphaDesc = 0.85; }],
    ['detached', f => { f.tel.engaged = false; }],
    ['detached', f => { f.tel.handAttached[0] = false; }],
    ['fault', f => { f.p.jam_strut_idx = 2; f.p.jam_start_time = 0; }],
    ['fault', f => { f.p.cable_snap_idx = 2; f.p.cable_snap_time = 0; }],
    ['unloaded', f => { f.tel.gFn[2] = 15; }],
  ];
  for (const [label, change] of cases) {
    const f = fixture();
    change(f);
    f.tel.strutState[2] = 'FREE';
    f.tick(0, 2);
    assert.equal(f.watch.counts.pole[label], 1);
    assert.equal(f.watch.counts.pole.loaded, 0);
    assert.equal(f.watch.counts.pole.loadedSlipOrFree, 0);
  }
});

test('loss after stance ended and non-pilot slip are excluded', () => {
  const { watch, tel, tick, cmd } = fixture();
  tick();
  cmd.inSwing[0] = true;
  tel.strutState[0] = 'SLIP';
  tick();
  cmd.inSwing[0] = false;
  tick();
  tick(1);
  assert.equal(watch.counts.boot.loaded, 1);
  assert.equal(watch.counts.boot.loadedSlipOrFree, 0);
});

test('packing, stiffness variation and existing pod trim survive trim selection', () => {
  const sc = { terrain: { gradeDeg: 0 }, extra: {
    payload_mass: 29.9, pack_com_aft_offset: 0.040, regen_k: 12100, dist_pod_trim_x: 0.045,
  } };
  const p = proposal(sc, 'dual');
  assert.equal(p.pack_com_aft_offset, 0.025);
  assert.equal(p.regen_k, 8250);
  assert.equal(p.ground_c, 15);
  assert.equal(p.dist_pod_trim_x, undefined);
  sc.terrain.gradeDeg = 5;
  assert.equal(proposal(sc, 'dual').pack_com_aft_offset, 0.040);
  sc.terrain.gradeDeg = 0; sc.extra.payload_mass = 30;
  assert.equal(proposal(sc, 'dual').pack_com_aft_offset, 0.040);
  assert.deepEqual(proposal(sc, 'pilot'), {
    boot_lift_thresh: 4, boot_lift_span: 4, pole_lift_thresh: 1.5, pole_lift_span: 2,
  });
});

test('soil draws retain reference parameters and leave the frozen test suite intact', () => {
  const original = structuredClone(scenarios);
  const matrix = soilCases();
  assert.equal(matrix.length, 19);
  assert.equal(new Set(matrix.map(sc => sc.id)).size, 19);
  for (const sc of matrix) {
    assert.equal(proposal(sc, 'dual').ground_c, undefined);
    assert.equal(sc.terrain.soil.cSoil, sc.id.includes('wet_clay_mud') ? 55 : 45);
  }
  assert.deepEqual(original, scenarios);
});

test('observation preserves the canonical verdict and all summary values', () => {
  const original = TB.TerraBeestG3Sim;
  for (const sc of [scenarios[0], soilCases()[0]]) {
    const probe = { ...sc, duration: 1.5 };
    const ov = proposal(probe, 'dual');
    const ref = evaluateRun('G3_RegenDist', probe, 0.0005, ov);
    const obs = withObserver(run => run(probe, ov));
    assert.deepEqual(obs.summary, ref.summary);
    assert.ok(obs.events.boot.swing > 0);
    assert.ok(obs.events.pole.swing > 0);
  }
  assert.throws(() => withObserver(() => { throw Error('interrupted'); }), /interrupted/);
  assert.equal(TB.TerraBeestG3Sim, original);
});

test('pairs trials by identity, keeps soil separate and identifies new loss cases', () => {
  const { summarize } = require('./v4_pilot_summary');
  const baseline = {
    mode: 'baseline', seed: 123, quick: true,
    rows: [
      { id: 'A', group: 'mc_uncertainty', events: new Watch().counts, passed: true },
      { id: 'B', group: 'soil', events: new Watch().counts },
    ],
  };
  const dual = structuredClone(baseline);
  dual.mode = 'dual';
  dual.rows[0].passed = false;
  Object.assign(dual.rows[0].events.boot, { loaded: 2, loadedSlip: 1, loadedFree: 1, loadedSlipOrFree: 1 });
  const { summary } = summarize([baseline, dual]);
  assert.equal(summary[2].either, 1);
  assert.deepEqual(summary[2].newCases, ['A']);
  assert.deepEqual(summary[2].regressions, ['A']);
  assert.equal(summary[3].pass, null);
  dual.seed = 456;
  assert.throws(() => summarize([baseline, dual]), /Mismatched seed/);
  dual.seed = 123;
  dual.rows.reverse();
  assert.throws(() => summarize([baseline, dual]), /Mismatched trial IDs/);
});
