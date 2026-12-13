#!/usr/bin/env node
'use strict';

/**
 * [Antigravity] Unit & non-vacuity regression tests for experiments/v4_swing_inertia_study.js (read-only).
 */

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const TB = require(path.join(ROOT, 'g3_physics.js'));
const {
  AG4_MASS_60G, AG4_MASS_SAFE, buildOverrides, runWithPilotObserver,
  summarize, getMcTrialSpec,
} = require('./v4_swing_inertia_study.js');
const specDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'g3_scenarios.json'), 'utf8'));
const scById = Object.fromEntries(specDoc.scenarios.map((s) => [s.id, s]));

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log(`[Antigravity] test_v4_swing_inertia — node ${process.version}`);

test('both AG-4 mass parameterizations (60 g and safe 75 g pole) sum to exact 3.76241 kg <= 4.00 kg', () => {
  for (const m of [AG4_MASS_60G, AG4_MASS_SAFE]) {
    const tot = m.frame_central_mass + 2 * m.distal_boot_mass + 2 * m.distal_pole_mass;
    assert.ok(Math.abs(tot - 3.76241) < 1e-9, `got ${tot}`);
    assert.ok(tot <= 4.0, `exceeds 4.0 kg: ${tot}`);
  }
  assert.ok(AG4_MASS_SAFE.distal_pole_mass >= 0.04836, 'must remain strictly >= exact M40J I/L^2');
});

test('safe AG-2 modes preserve stock 7/3 N pilots, stock 2.0 N reels, ground_c=45 and human controller gains', () => {
  for (const mode of ['G3_baseline', 'AG2_mass_60g', 'AG2_mass_75g', 'AG2_trim_10_30', 'G4_SafeBaseline_11k', 'G4_Safe_9kN1']) {
    for (const sc of specDoc.scenarios) {
      const ov = buildOverrides(mode, sc);
      for (const forbidden of [
        'boot_lift_thresh', 'boot_lift_span', 'pole_lift_thresh', 'pole_lift_span',
        'takeup_reel_force', 'ground_c', 'boot_k_xy', 'hand_swing_k',
      ]) {
        assert.strictEqual(ov[forbidden], undefined, `${mode}/${sc.id} overrode ${forbidden}`);
      }
    }
  }
});

test('pre-departure trim selector depends only on payload & |grade|, never scenario id', () => {
  const fakeLvl = { id: 'HOLD_04_Heavy35kg', camNotch: 1, terrain: { gradeDeg: 0 }, extra: { payload_mass: 25 } };
  const fakeHeavy = { id: 'CORE_01_Level60s', camNotch: 1, terrain: { gradeDeg: 0 }, extra: { payload_mass: 35 } };
  const fakeClimb = { id: 'CORE_01_Level60s', camNotch: 2, terrain: { gradeDeg: 5 }, extra: { payload_mass: 25 } };
  const fakeDesc = { id: 'CORE_01_Level60s', camNotch: 0, terrain: { gradeDeg: -15 }, extra: { payload_mass: 25 } };
  assert.strictEqual(buildOverrides('G4_SafeBaseline_11k', fakeLvl).pack_com_aft_offset, 0.010);
  assert.strictEqual(buildOverrides('G4_SafeBaseline_11k', fakeHeavy).pack_com_aft_offset, 0.030);
  assert.strictEqual(buildOverrides('G4_SafeBaseline_11k', fakeClimb).pack_com_aft_offset, 0.030);
  assert.strictEqual(buildOverrides('G4_SafeBaseline_11k', fakeDesc).pack_com_aft_offset, 0.030);
});

test('Notch-1 R1 selector leaves Notch 0/2/3 stiffness untouched', () => {
  assert.strictEqual(buildOverrides('G4_Safe_9kN1', scById.CORE_01_Level60s).regen_k, 9000);
  assert.strictEqual(buildOverrides('G4_Safe_9kN1', scById.CORE_04_Uphill10).regen_k, undefined);
  assert.strictEqual(buildOverrides('G4_Safe_9kN1', scById.CORE_05_Downhill20).regen_k, undefined);
  assert.strictEqual(buildOverrides('G4_Safe_9kN1', scById.HOLD_03_WetMudDesc22).regen_k, undefined);
});

test('PilotWatch non-vacuity regression: matches Codex #27 exact 14 loaded boot slips on MC_A_088 dual', () => {
  const sc88 = getMcTrialSpec('MC_A_088', 88);
  const dualOv = {
    pack_com_aft_offset: +(0.030 + (sc88.extra.pack_com_aft_offset - 0.030)).toFixed(4),
    regen_k: +(7500 * sc88.extra.regen_k / 11000).toFixed(1),
    regen_c: 3.0,
    boot_lift_thresh: 4.0, boot_lift_span: 4.0,
    pole_lift_thresh: 1.5, pole_lift_span: 2.0,
    ground_c: 15.0,
  };
  const { summary, pilotObs } = runWithPilotObserver(sc88, dualOv, 0.0005);
  assert.strictEqual(pilotObs.loadedBootSlip, 14, `expected exact 14 loaded boot slips on MC_A_088 dual, got ${pilotObs.loadedBootSlip}`);
  assert.strictEqual(pilotObs.boot.firstLoss.commandS, 2.423);
  assert.strictEqual(pilotObs.boot.firstLoss.lossS, 2.425);
  assert.ok(pilotObs.boot.firstLoss.groundN > 300, `expected groundN > 300 N, got ${pilotObs.boot.firstLoss.groundN}`);
  assert.strictEqual(summary.collHuman, 4189);
});

test('negative finding regression: takeup_reel_force=0.5 N rolls over on MC_A_088 while G4_SafeBaseline_11k passes cleanly', () => {
  const sc88 = getMcTrialSpec('MC_A_088', 88);
  const bad = runWithPilotObserver(sc88, { takeup_reel_force: 0.5 }, 0.0005).summary;
  assert.strictEqual(bad.passed, false, '0.5 N reel must fail MC_A_088');
  assert.ok(bad.collHuman > 1000 && bad.pkRollDeg > 90, `expected rollover on 0.5 N reel, got coll=${bad.collHuman} roll=${bad.pkRollDeg}`);

  const safeOv = buildOverrides('G4_SafeBaseline_11k', sc88);
  const safe = runWithPilotObserver(sc88, safeOv, 0.0005);
  assert.strictEqual(safe.summary.passed, true, `G4_SafeBaseline_11k failed MC_A_088: ${safe.summary.fails}`);
  assert.strictEqual(safe.summary.collHuman, 0);
  assert.strictEqual(safe.pilotObs.loadedBootSlipOrFree, 0);
});

test('short trajectory physical validity & zero detached forces / zero collisions on G4_SafeBaseline_11k', () => {
  const sc = JSON.parse(JSON.stringify(scById.CORE_01_Level60s));
  sc.duration = 4.0;
  const r = summarize('G4_SafeBaseline_11k', sc, 0.0005, true);
  assert.strictEqual(r.dryMassKg, 3.762);
  assert.strictEqual(r.forceWhileDetached, 0);
  assert.strictEqual(r.reachViolPct, 0);
  assert.deepStrictEqual(r.coll, [0, 0, 0]);
  assert.ok(r.maxForceBalPct <= 0.5);
  assert.strictEqual(r.pilotObs.loadedBootSlipOrFree, 0);
});

test('unknown mode throws RangeError', () => {
  assert.throws(() => buildOverrides('bad_mode', scById.CORE_01_Level60s), RangeError);
});

test('canonical G3_RegenDist preset defaults remain unmutated', () => {
  const p = TB.presetArch('G3_RegenDist', {});
  assert.strictEqual(p.frame_central_mass, 3.8);
  assert.strictEqual(p.distal_boot_mass, 0.105);
  assert.strictEqual(p.distal_pole_mass, 0.085);
  assert.strictEqual(p.takeup_reel_force, 2.0);
  assert.strictEqual(p.boot_lift_thresh, 7.0);
  assert.strictEqual(p.ground_c, 45.0);
});

console.log(`\nPASS: ${passed}/${passed} tests`);
