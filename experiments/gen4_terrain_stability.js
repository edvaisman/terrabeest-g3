#!/usr/bin/env node
'use strict';

// Read-only paired simulation probes. No holdout inputs or solver patches.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const TB = require('../g3_physics');
const { overrides } = require('./v4_candidate');
const { SOILS, TIP_CONFIGS } = require('./deformable_soil_study');

const ARCH = 'G3_RegenDist';
const DT = 0.0005;
const BASE = TB.presetArch(ARCH);
const EARLY_CATCH = { hip_z_deadband_dn: 0.024, hip_z_catch_k: 3200, hip_z_catch_c: 145 };
const DESIGNS = {
  gen31: {},
  trim: {},
  heel20: { boot_stirrup_aft: -0.030 },
  heel40: { boot_stirrup_aft: -0.050 },
  catch: EARLY_CATCH,
  combined: { boot_stirrup_aft: -0.030, ...EARLY_CATCH },
};

function descent(gradeDeg, patch, kg = 25) {
  return {
    id: (patch ? 'patch' : 'slope') + gradeDeg + '_' + kg + 'kg',
    duration: 7, camNotch: 0, extra: { payload_mass: kg },
    terrain: { type: 'slope', gradeDeg, crossDeg: 0,
      ...(patch ? { mu: 0.72, iceZone: [3.9, 4.3] } : { mu: 0.55 }) },
    hiker: { type: 'straight', speed: 0.8, stepFreq: 1.55, duty: 0.62,
      footLift: 0.1, poleFwd: 0.18, leanX: -0.02 },
  };
}

function levelSoil(soil, plate) {
  const tip = plate ? TIP_CONFIGS.scree_plate : TIP_CONFIGS.carbide_std;
  return {
    id: soil + (plate ? '_plate' : '_stock'), duration: 7, camNotch: 1, extra: {},
    terrain: { type: 'flat', gradeDeg: 0, crossDeg: 0, mu: 0.72,
      soilModel: 'bekker', soil: { ...SOILS[soil], ...tip } },
    hiker: { type: 'straight', speed: 1.05, stepFreq: 1.60, duty: 0.62,
      footLift: 0.1, poleFwd: 0.04, leanX: 0.02 },
  };
}

// At the contact point, a point mass adds its full mass to I/L².
// Ballast isolates the effect of plate area from the inertia penalty.
const BALLAST = { distal_boot_mass: BASE.distal_boot_mass + 0.025,
  distal_pole_mass: BASE.distal_pole_mass + 0.020 };

function parameters(spec, design, extra) {
  assert.ok(Object.hasOwn(DESIGNS, design), 'unknown design');
  return TB.presetArch(ARCH, {
    ...spec.extra, cam_notch: spec.camNotch,
    ...(design === 'gen31' ? {} : overrides(spec)), ...DESIGNS[design], ...extra,
  });
}

function probe(spec, design, extra = {}, dt = DT, observe) {
  const { world, planner } = TB.buildScenarioFromSpec(spec);
  const params = parameters(spec, design, extra);
  const sim = new TB.TerraBeestG3Sim(params, world, planner);
  let peakHip = 0, peakPower = 0, minZ = 0, peakTilt = 0, peakE = 0, peakBal = 0;
  let reach = 0, peakBootZ = 0, slipSteps = 0, peakYoke = 0;
  const n = Math.round(spec.duration / dt);
  for (let i = 0; i < n; i++) {
    const t = sim.step(dt, true);
    observe?.(t);
    peakHip = Math.max(peakHip, Math.abs(t.Fhip[2]));
    peakPower = Math.max(peakPower, Math.abs(t.pwr.total));
    minZ = Math.min(minZ, t.deltaZ);
    peakTilt = Math.max(peakTilt, Math.abs(t.roll), Math.abs(t.pitch));
    peakE = Math.max(peakE, t.EerrPct);
    peakBal = Math.max(peakBal, t.forceBalErrPct);
    peakBootZ = Math.max(peakBootZ, Math.abs(t.gForce[0][2]), Math.abs(t.gForce[1][2]));
    peakYoke = Math.max(peakYoke, t.pkYokeNm);
    if (t.slipF[0] || t.slipF[1]) slipSteps++;
    if (t.reachViolation) reach++;
  }
  const st = sim.st, duration = n * dt;
  const positive = st.W_torso_pos + st.W_torso_rot_pos + st.W_pos.bootL +
    st.W_pos.bootR + st.W_pos.handL + st.W_pos.handR;
  const round = (v, places = 1) => {
    assert.ok(Number.isFinite(v), 'non-finite simulation measurement');
    return +v.toFixed(places);
  };
  return {
    case: spec.id, design, dtMs: dt * 1000, massKg: round(sim.dryMass, 3),
    aftMm: round(params.pack_com_aft_offset * 1000), distanceM: round(st.gaitS, 2),
    supportPct: round(100 * st.impExtGndZ / (sim.systemMass * params.gravity * duration)),
    positiveW: round(positive / duration), hipN: round(peakHip), powerW: round(peakPower),
    dropMm: round(-1000 * minZ), collapsed: minZ < -0.16 || peakTilt > 0.78,
    bootSlipMs: round(1000 * slipSteps * dt), peakYokeNm: round(peakYoke),
    extraPitchNm: round(peakBootZ * Math.abs(BASE.boot_stirrup_aft - params.boot_stirrup_aft)),
    sinkBootMm: round(1000 * Math.max(...st.soilMaxZp.slice(0, 2))),
    sinkPoleMm: round(1000 * Math.max(...st.soilMaxZp.slice(2))),
    collisions: st.collStrutObs + st.collStrutHuman + st.collArmPod,
    reachSteps: reach, detachedForce: st.forceWhileDetached,
    energyErrPct: round(peakE, 2), forceBalErrPct: round(peakBal, 3),
  };
}

function run() {
  const rigid = [], soils = [];
  for (const spec of [descent(-15, false), descent(-18, false), descent(-15, false, 32),
    descent(-12, true), descent(-15, true), descent(-18, true)]) {
    for (const design of Object.keys(DESIGNS)) rigid.push(probe(spec, design));
  }
  for (const soil of Object.keys(SOILS)) {
    for (const [label, plate, ballast] of [
      ['stock', false, {}], ['ballast', false, BALLAST], ['plate', true, BALLAST],
    ]) {
      soils.push({ fitting: label, ...probe(levelSoil(soil, plate), 'trim', ballast) });
    }
  }
  const refinement = [];
  for (const spec of [descent(-18, false), descent(-15, true)]) {
    for (const design of ['trim', 'heel40', 'combined']) {
      refinement.push(probe(spec, design, {}, DT / 2));
    }
  }
  const sha256 = file => createHash('sha256').update(readFileSync(require.resolve(file))).digest('hex');
  return {
    runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
    inputSHA256: { engine: sha256('../g3_physics.js'), soils: sha256('./deformable_soil_study.js'),
      selector: sha256('./v4_candidate.js'), experiment: sha256('./gen4_terrain_stability.js') },
    rigid, soils, refinement,
  };
}

if (require.main === module) {
  const pinned = readFileSync(require('node:path').join(__dirname, '..', '.nvmrc'), 'utf8').trim();
  assert.equal(process.versions.node, pinned, 'Use the pinned Node version from .nvmrc');
  const result = run();
  if (process.argv.includes('--json')) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(result.runtime, result.inputSHA256);
    console.table(result.rigid);
    console.table(result.soils);
    console.table(result.refinement);
  }
}

module.exports = { descent, levelSoil, probe, parameters, BALLAST };
