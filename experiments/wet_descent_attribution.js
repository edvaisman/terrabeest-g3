#!/usr/bin/env node
'use strict';

// Diagnostic replays of the G3 wet descent. Results go to stdout, outside the package builder.
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const TB = require('../g3_physics.js');
const { evaluateRun } = require('../g3_runner.js');
const { scenarios, thresholds } = require('../g3_scenarios.json');

const architecture = 'G3_RegenDist';
const wet = scenarios.find(scenario => scenario.id === 'HOLD_03_WetMudDesc22');
const dry = scenarios.find(scenario => scenario.id === 'CORE_05_Downhill20');
const dryParams = TB.presetArch(architecture, dry.extra);
const dryCapstan = { capstan_mu_s: dryParams.capstan_mu_s, capstan_mu_k: dryParams.capstan_mu_k };
const linerTarget = { capstan_mu_s: 0.13, capstan_mu_k: 0.12 };
const wetMu = wet.terrain.mu;
const dryMu = dry.terrain.mu;
const canonicalDt = 0.0005;
const timesteps = [0.001, canonicalDt, 0.00025, 0.000125, 0.0000625, 0.00003125];

if (wet.terrain.type !== 'slope' || wet.terrain.crossDeg !== 0 || wet.terrain.gradeDeg >= 0) {
  throw new Error('This diagnostic requires a planar descent without cross-slope.');
}

function replayBenchmark(dt, { label, groundMu = wetMu, capstan = wet.extra }) {
  const scenario = {
    ...wet,
    terrain: { ...wet.terrain, mu: groundMu },
    extra: { ...wet.extra, ...capstan },
  };
  const { summary } = evaluateRun(architecture, scenario, dt);
  const { meanExtGndPct, maxEerrPct, pkHipZ, netWorkW, fails } = summary;
  if (![meanExtGndPct, maxEerrPct, pkHipZ, netWorkW].every(Number.isFinite)) {
    throw new Error(`Non-finite benchmark summary for ${label} at dt=${dt}.`);
  }
  return { label, dt, groundMu, capstan, meanExtGndPct, maxEerrPct, pkHipZ, netWorkW, fails };
}

// Sample every integration step for valve travel and the ground reaction decomposition.
// The ground solver supplies a tip index; the human controller queries the same world without one.
function measureContacts({ label, bootMu = wetMu, poleMu = wetMu, humanMu = wetMu, capstan = wet.extra }) {
  const { world, planner } = TB.buildScenarioFromSpec(wet);
  world.mu = (_x, _y, _t, tipIndex) => {
    if (tipIndex === undefined) return humanMu;
    return tipIndex < 2 ? bootMu : poleMu;
  };
  const params = TB.presetArch(architecture, { ...wet.extra, ...capstan, cam_notch: wet.camNotch });
  const sim = new TB.TerraBeestG3Sim(params, world, planner);
  const steps = Math.round(wet.duration / canonicalDt);
  const normal = world.normal(0, 0); // Constant for this planar scenario.
  const grade = wet.terrain.gradeDeg * Math.PI / 180;
  const forward = [Math.cos(grade), 0, Math.sin(grade)];
  const weightN = sim.systemMass * params.gravity;

  let valveOpenSteps = 0, minValveAlpha = 1, maxDeltaZM = -Infinity, pkHipZN = 0;
  let groundZN = 0, normalZN = 0, groundBrakeN = 0, humanZN = 0, humanBrakeN = 0;
  const bootContactSteps = [0, 0], bootSlipSteps = [0, 0];
  for (let step = 0; step < steps; step++) {
    const tel = sim.step(canonicalDt, true);
    if (tel.alphaDesc < 1) valveOpenSteps++;
    minValveAlpha = Math.min(minValveAlpha, tel.alphaDesc);
    maxDeltaZM = Math.max(maxDeltaZM, tel.deltaZ);
    pkHipZN = Math.max(pkHipZN, Math.abs(tel.Fhip[2]));

    for (let i = 0; i < 4; i++) {
      groundZN += tel.gForce[i][2];
      normalZN += tel.gFn[i] * normal[2];
      groundBrakeN -= TB.dot3(tel.gForce[i], forward);
    }
    for (let i = 0; i < 2; i++) {
      if (tel.gFn[i] > 0) bootContactSteps[i]++;
      if (tel.strutState[i] === 'SLIP') bootSlipSteps[i]++;
    }
    for (const force of [tel.Fhip, tel.Fchest, ...tel.Fboot, ...tel.Fhand]) {
      humanZN += force[2];
      humanBrakeN -= TB.dot3(force, forward);
    }
  }
  if (![maxDeltaZM, minValveAlpha, pkHipZN, groundZN, normalZN, groundBrakeN, humanZN, humanBrakeN].every(Number.isFinite)) {
    throw new Error(`Non-finite contact measurement for ${label}.`);
  }
  return {
    label, dt: canonicalDt, bootMu, poleMu, humanMu, capstan, steps, valveOpenSteps,
    valveDeadbandM: params.descent_deadband, minValveAlpha, maxDeltaZM,
    supportPct: 100 * groundZN / (weightN * steps),
    groundZN: groundZN / steps, normalZN: normalZN / steps, frictionZN: (groundZN - normalZN) / steps,
    humanZN: humanZN / steps, groundBrakeN: groundBrakeN / steps, humanBrakeN: humanBrakeN / steps,
    weightN, downhillGravityN: -weightN * forward[2], pkHipZN, bootContactSteps, bootSlipSteps,
    collisions: { obstacle: sim.st.collStrutObs, human: sim.st.collStrutHuman, armPod: sim.st.collArmPod },
  };
}

const frictionCases = [
  { label: 'frozen_control' },
  { label: 'dry_capstan_only', capstan: dryCapstan },
  { label: 'dry_terrain_only', groundMu: dryMu },
  { label: 'both_dry', groundMu: dryMu, capstan: dryCapstan },
  { label: 'liner_friction_target', capstan: linerTarget },
];
const contactCases = [
  { label: 'frozen_control' },
  { label: 'dry_capstan_only', capstan: dryCapstan },
  { label: 'dry_human_only', humanMu: dryMu },
  { label: 'dry_boots_only', bootMu: dryMu },
  { label: 'dry_poles_only', poleMu: dryMu },
  { label: 'dry_tips_only', bootMu: dryMu, poleMu: dryMu },
  { label: 'dry_terrain_only', bootMu: dryMu, poleMu: dryMu, humanMu: dryMu },
  { label: 'both_dry', bootMu: dryMu, poleMu: dryMu, humanMu: dryMu, capstan: dryCapstan },
];

const inputs = ['g3_physics.js', 'g3_scenarios.json', 'g3_runner.js'];
const inputSha256 = Object.fromEntries(inputs.map(file => [file,
  createHash('sha256').update(readFileSync(path.join(__dirname, '..', file))).digest('hex'),
]));
const report = {
  scenario: wet.id,
  architecture,
  runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
  inputSha256,
  limits: { minExtGndPct: wet.minExtGndPct, maxEerrPct: thresholds[wet.tier].maxEerrPct },
  frictionReplays: timesteps.flatMap(dt =>
    frictionCases.map(condition => replayBenchmark(dt, condition))),
  contactReplays: contactCases.map(measureContacts),
};

console.log(JSON.stringify(report, null, 2));
