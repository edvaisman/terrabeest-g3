#!/usr/bin/env node
'use strict';

/**
 * [Antigravity] Unit tests for experiments/v4_swing_inertia_study.js (read-only).
 */

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const TB = require(path.join(ROOT, 'g3_physics.js'));
const { AG4_MASS, buildOverrides, summarize } = require('./v4_swing_inertia_study.js');
const specDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'g3_scenarios.json'), 'utf8'));
const scById = Object.fromEntries(specDoc.scenarios.map((s) => [s.id, s]));

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log(`[Antigravity] test_v4_swing_inertia — node ${process.version}`);

test('AG-4 mass inputs sum to 3.76241 kg with 0.000 g conservation error and <= 4.00 kg', () => {
  const tot = AG4_MASS.frame_central_mass + 2 * AG4_MASS.distal_boot_mass + 2 * AG4_MASS.distal_pole_mass;
  assert.ok(Math.abs(tot - 3.76241) < 1e-9, `got ${tot}`);
  assert.ok(tot <= 4.0, `exceeds 4.0 kg: ${tot}`);
});

test('original 7/3 N pilot thresholds, ground_c=45 and human controller gains are never overridden', () => {
  for (const mode of ['G3_baseline', 'AG2_mass_IL2', 'AG2_reel_05N', 'AG2_trim_10_30', 'AG2_glide_soft', 'G4_LightSwing_11k', 'G4_LightSwing_9kN1']) {
    for (const sc of specDoc.scenarios) {
      const ov = buildOverrides(mode, sc);
      for (const forbidden of ['boot_lift_thresh', 'boot_lift_span', 'pole_lift_thresh', 'pole_lift_span', 'ground_c', 'boot_k_xy', 'hand_swing_k']) {
        assert.strictEqual(ov[forbidden], undefined, `${mode}/${sc.id} overrode ${forbidden}`);
      }
    }
  }
});

test('pre-departure trim selector depends only on payload & grade, never scenario id', () => {
  const fakeLvl = { id: 'HOLD_04_Heavy35kg', camNotch: 1, terrain: { gradeDeg: 0 }, extra: { payload_mass: 25 } };
  const fakeHeavy = { id: 'CORE_01_Level60s', camNotch: 1, terrain: { gradeDeg: 0 }, extra: { payload_mass: 35 } };
  const fakeClimb = { id: 'CORE_01_Level60s', camNotch: 2, terrain: { gradeDeg: 5 }, extra: { payload_mass: 25 } };
  assert.strictEqual(buildOverrides('G4_LightSwing_11k', fakeLvl).pack_com_aft_offset, 0.010);
  assert.strictEqual(buildOverrides('G4_LightSwing_11k', fakeHeavy).pack_com_aft_offset, 0.030);
  assert.strictEqual(buildOverrides('G4_LightSwing_11k', fakeClimb).pack_com_aft_offset, 0.030);
});

test('Notch-1 R1 selector leaves Notch 0/2/3 stiffness untouched', () => {
  assert.strictEqual(buildOverrides('G4_LightSwing_9kN1', scById.CORE_01_Level60s).regen_k, 9000);
  assert.strictEqual(buildOverrides('G4_LightSwing_9kN1', scById.CORE_04_Uphill10).regen_k, undefined);
  assert.strictEqual(buildOverrides('G4_LightSwing_9kN1', scById.CORE_05_Downhill20).regen_k, undefined);
  assert.strictEqual(buildOverrides('G4_LightSwing_9kN1', scById.HOLD_03_WetMudDesc22).regen_k, undefined);
});

test('short trajectory physical validity & zero detached forces / zero collisions on G4_LightSwing_11k', () => {
  const sc = JSON.parse(JSON.stringify(scById.CORE_01_Level60s));
  sc.duration = 4.0;
  const r = summarize('G4_LightSwing_11k', sc, 0.0005, true);
  assert.strictEqual(r.dryMassKg, 3.762);
  assert.strictEqual(r.forceWhileDetached, 0);
  assert.strictEqual(r.reachViolPct, 0);
  assert.deepStrictEqual(r.coll, [0, 0, 0]);
  assert.ok(r.maxForceBalPct <= 0.5);
  assert.ok(r.pilotObs && typeof r.pilotObs.loadedBootCmd === 'number');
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
