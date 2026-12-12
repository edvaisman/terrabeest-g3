#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const TB = require('../g3_physics');
const { descent, levelSoil, probe, parameters, BALLAST } = require('./gen4_terrain_stability');
const { SOILS } = require('./deformable_soil_study');

const wet = descent(-18, false);
const ice = descent(-15, true);
const copy = structuredClone(ice);
const world = TB.buildScenarioFromSpec(ice).world;
assert.equal(world.mu(3.89, 0, 0), 0.72);
assert.equal(world.mu(4, 0, 0), 0.14);
assert.equal(world.mu(4.31, 0, 0), 0.72);
assert.equal(TB.buildScenarioFromSpec(wet).world.mu(4, 0, 0), 0.55);

const control = parameters(ice, 'trim');
assert.equal(control.pack_com_aft_offset, 0.015);
assert.equal(parameters(descent(-15, false, 30), 'trim').pack_com_aft_offset, 0.030);
const climb = { ...wet, terrain: { ...wet.terrain, gradeDeg: 5 }, extra: { dist_pod_trim_x: 0.045 } };
assert.equal(parameters(climb, 'trim').pack_com_aft_offset, 0.030);
assert.equal(parameters(climb, 'trim').dist_pod_trim_x, 0.045);
assert.equal(control.ground_c, 15);
assert.deepEqual(parameters(ice, 'gen31'), TB.presetArch('G3_RegenDist', { cam_notch: 0 }));
assert.deepEqual(parameters(ice, 'heel40'), { ...control, boot_stirrup_aft: -0.050 });
assert.deepEqual(parameters(ice, 'combined'), { ...control,
  boot_stirrup_aft: -0.030, hip_z_deadband_dn: 0.024, hip_z_catch_k: 3200, hip_z_catch_c: 145 });
assert.deepEqual(ice, copy);
assert.throws(() => parameters(ice, 'unknown'), /unknown design/);

for (const [name, constants] of Object.entries(SOILS)) {
  const plate = levelSoil(name, true), stock = levelSoil(name, false);
  const p = parameters(plate, 'trim', BALLAST);
  assert.deepEqual(parameters(stock, 'trim', BALLAST), p);
  assert.equal(p.ground_c, 45);
  assert.equal(plate.terrain.soil.cSoil, constants.cSoil);
  assert.deepEqual({ ...stock.terrain.soil, bootTipRadiusM: 0.035, poleTipRadiusM: 0.030,
    label: plate.terrain.soil.label }, plate.terrain.soil);
  const { world, planner } = TB.buildScenarioFromSpec(plate);
  const sim = new TB.TerraBeestG3Sim(p, world, planner);
  assert.equal(sim.soil.cSoil, constants.cSoil);
  assert.equal(+sim.dryMass.toFixed(3), 4.270);
  assert.deepEqual(sim.tipMass.map(v => Math.round(1000 * v)), [130, 130, 105, 105]);
}

// Compare the impulse-based support integral to the independently sampled
// per-tick ground reactions. The machine's internal strut load is different.
const specimen = { ...ice, duration: 0.2 };
const observed = probe(specimen, 'trim');
assert.deepEqual(probe(specimen, 'trim'), observed);
const start = TB.buildScenarioFromSpec(specimen);
const ref = new TB.TerraBeestG3Sim(control, start.world, start.planner);
let total = 0, internal = 0, hip = 0;
for (let i = 0; i < 400; i++) {
  const tel = ref.step(0.0005, true);
  total += tel.extGndSupportPct;
  internal += tel.internalStrutPct;
  hip = Math.max(hip, Math.abs(tel.Fhip[2]));
}
assert.equal(observed.supportPct, +(total / 400).toFixed(1));
assert.notEqual(observed.supportPct, +(internal / 400).toFixed(1));
assert.equal(observed.hipN, +hip.toFixed(1));

if (process.argv[2]) {
  const result = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  assert.equal(result.inputSHA256.experiment,
    createHash('sha256').update(readFileSync(require.resolve('./gen4_terrain_stability'))).digest('hex'));
  assert.equal(result.runtime.node, process.version);
  assert.equal(result.rigid.length, 36);
  assert.equal(result.soils.length, 9);
  assert.equal(result.refinement.length, 6);
  for (const row of [...result.rigid, ...result.soils, ...result.refinement]) {
    assert.ok(row.distanceM > 0);
    assert.ok(row.supportPct > 0);
    assert.equal(row.massKg, row.fitting && row.fitting !== 'stock' ? 4.27 : 4.18);
    assert.ok(row.forceBalErrPct <= 0.5);
    assert.equal(row.detachedForce, 0);
  }
  for (const fine of result.refinement) {
    assert.ok(result.rigid.some(row => row.design === fine.design &&
      row.case === fine.case && row.dtMs === 2 * fine.dtMs));
  }
}
console.log('Terrain probe isolation, tip mass, trim and impulse checks passed.');
