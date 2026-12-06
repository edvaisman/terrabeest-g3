#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const TB = require('../g3_physics.js');
const { evaluateRun } = require('../g3_runner.js');
const { scenarios } = require('../g3_scenarios.json');

const architecture = 'G3_RegenDist';
const scenario = scenarios.find(row => row.id === 'HOLD_03_WetMudDesc22');
const dry = scenarios.find(row => row.id === 'CORE_05_Downhill20');
const wetMu = scenario.terrain.mu;
const dryMu = dry.terrain.mu;
const canonicalDt = 0.0005;
const timesteps = [canonicalDt, 0.00025, 0.000125, 0.0000625, 0.00003125];
const cases = [
  { name: 'frozen', bootMu: wetMu, poleMu: wetMu },
  { name: 'higher_boot_traction', bootMu: dryMu, poleMu: wetMu },
  { name: 'higher_tip_traction', bootMu: dryMu, poleMu: dryMu },
];
const pairs = [
  { id: 'left_boot_tube_thigh', tip: 0, joints: ['lHip', 'lKnee'], limitM: 0.055 + 0.012 },
  { id: 'left_boot_tube_shin', tip: 0, joints: ['lKnee', 'lAnkle'], limitM: 0.042 + 0.012 },
  { id: 'right_boot_tube_thigh', tip: 1, joints: ['rHip', 'rKnee'], limitM: 0.055 + 0.012 },
  { id: 'right_boot_tube_shin', tip: 1, joints: ['rKnee', 'rAnkle'], limitM: 0.042 + 0.012 },
  { id: 'left_pole_torso', tip: 2, joints: ['pelvis', 'chest'], limitM: 0.13 },
  { id: 'right_pole_torso', tip: 3, joints: ['pelvis', 'chest'], limitM: 0.13 },
];
const phaseOffsets = [0.25, 0.75, 0.72, 0.22];

function projection(p, a, direction) {
  const squaredLength = TB.dot3(direction, direction);
  return squaredLength === 0 ? 0 : TB.clamp(TB.dot3(TB.sub3(p, a), direction) / squaredLength, 0, 1);
}

function segmentClosest(a, b, c, d) {
  const u = TB.sub3(b, a), v = TB.sub3(d, c), w = TB.sub3(a, c);
  const cross = TB.cross3(u, v);
  const det = TB.dot3(cross, cross);
  const distance = (s, t) => TB.norm3(TB.add3(w, TB.sub3(TB.scale3(u, s), TB.scale3(v, t))));
  // The constrained minimum is either the interior stationary point or on an edge.
  if (det > 0) {
    const crossWU = TB.cross3(w, u), crossWV = TB.cross3(w, v);
    const s = -TB.dot3(crossWV, cross) / det;
    const t = -TB.dot3(crossWU, cross) / det;
    if (s >= 0 && s <= 1 && t >= 0 && t <= 1) {
      return { distanceM: distance(s, t), tubeFraction: s, bodyFraction: t };
    }
  }
  const edges = [[0, projection(a, c, v)], [1, projection(b, c, v)],
    [projection(c, a, u), 0], [projection(d, a, u), 1]];
  let best = { distanceM: Infinity };
  for (const [s, t] of edges) {
    const distanceM = distance(s, t);
    if (distanceM < best.distanceM) best = { distanceM, tubeFraction: s, bodyFraction: t };
  }
  return best;
}

function measureClearance(pair, tel, preTipPositions) {
  const origin = tel.aPos[pair.tip];
  let start = origin, end = preTipPositions[pair.tip];
  if (pair.tip < 2) {
    const tube = TB.sub3(tel.yokePos[pair.tip], origin);
    start = TB.add3(origin, TB.scale3(tube, 0.08));
    end = TB.add3(origin, TB.scale3(tube, 0.96));
  }
  const [a, b] = pair.joints.map(joint => tel.skel[joint]);
  const closest = segmentClosest(start, end, a, b);
  return { ...closest, marginM: closest.distanceM - pair.limitM };
}

function summarize(values) {
  if (values.length === 0) return null;
  values.sort((a, b) => a - b);
  const rank = p => values[Math.ceil(p * values.length) - 1];
  return { samples: values.length, min: values[0], p10: rank(0.1), p50: rank(0.5), p90: rank(0.9), max: values.at(-1) };
}

function sampleAt(step, dt, gaitPhase, tip, command, clearance, tel) {
  const phase = gaitPhase + phaseOffsets[tip];
  return { step, timeS: step * dt, gaitPhaseCycles: gaitPhase, limbPhase: phase - Math.floor(phase),
    commandedSwing: command.inSwing[tip], swingProgress: command.swingU[tip], ...clearance,
    normalForceN: tel.gFn[tip], strutMode: tel.strutState[tip], groundSlipFlag: tel.slipF[tip],
    valveAlpha: tel.alphaDesc, deltaZM: tel.deltaZ, chassisRollDeg: tel.roll * 180 / Math.PI,
    tipSupportPct: tel.extGndSupportPct,
    absHipForceN: Math.abs(tel.Fhip[2]), energyResidualPct: tel.EerrPct };
}

function measure(condition, dt, referencePhase) {
  const { world, planner } = TB.buildScenarioFromSpec(scenario);
  world.mu = (_x, _y, _t, tip) => {
    if (tip === undefined) return wetMu;
    return tip < 2 ? condition.bootMu : condition.poleMu;
  };
  let currentCommand;
  const command = planner.command.bind(planner);
  planner.command = (...args) => {
    currentCommand = command(...args);
    return currentCommand;
  };

  const params = TB.presetArch(architecture, { ...scenario.extra, cam_notch: scenario.camNotch });
  const sim = new TB.TerraBeestG3Sim(params, world, planner);
  const steps = Math.round(scenario.duration / dt);
  const evidence = pairs.map(pair => ({ ...pair, minimum: null, episodes: [] }));
  const makeChannels = () => ({ normalN: [], tangentialMps: [], slipFlagTangentialMps: [],
    strutN: [], strutShorteningMps: [], tailCommandN: [] });
  const tipLoads = { boots: makeChannels(), poles: makeChannels() };
  const normal = world.normal(0, 0);
  let support = 0, hipPeak = 0, energyPeak = 0, valveSteps = 0, humanCollisionSteps = 0;
  let phaseMatch = null;

  for (let step = 0; step < steps; step++) {
    const phase = sim.st.gaitPhi;
    const preTipPositions = sim.st.cPos.map(position => position.slice());
    const preTipVelocities = dt === canonicalDt ? sim.st.cVel.map(velocity => velocity.slice()) : null;
    const chassis = preTipVelocities ? { position: sim.st.p.slice(), velocity: sim.st.v.slice(), omega: sim.st.w.slice() } : null;
    const tel = sim.step(dt, true);
    assert(tel.engaged && tel.skel, 'Expected an engaged planar descent at every sampled step.');
    assert([tel.extGndSupportPct, tel.Fhip[2], tel.EerrPct, phase].every(Number.isFinite), 'Nonfinite descent telemetry.');
    support += tel.extGndSupportPct;
    hipPeak = Math.max(hipPeak, Math.abs(tel.Fhip[2]));
    energyPeak = Math.max(energyPeak, tel.EerrPct);
    if (tel.alphaDesc < 1) valveSteps++;

    let overlaps = false;
    for (const pair of evidence) {
      const clearance = measureClearance(pair, tel, preTipPositions);
      const { marginM } = clearance;
      assert(Number.isFinite(marginM), `Nonfinite margin for ${pair.id} at step ${step}.`);
      if (pair.minimum === null || marginM < pair.minimum.marginM) {
        pair.minimum = sampleAt(step, dt, phase, pair.tip, currentCommand, clearance, tel);
      }
      if (pair.id === referencePhase?.pair && (phaseMatch === null ||
          Math.abs(phase - referencePhase.cycles) < Math.abs(phaseMatch.gaitPhaseCycles - referencePhase.cycles))) {
        phaseMatch = sampleAt(step, dt, phase, pair.tip, currentCommand, clearance, tel);
      }
      if (marginM < 0) {
        overlaps = true;
        let episode = pair.episodes.at(-1);
        if (episode?.endStepExclusive !== step) {
          const start = sampleAt(step, dt, phase, pair.tip, currentCommand, clearance, tel);
          episode = { start, minimum: start, endStepExclusive: step + 1 };
          pair.episodes.push(episode);
        } else {
          episode.endStepExclusive = step + 1;
          if (marginM < episode.minimum.marginM) {
            episode.minimum = sampleAt(step, dt, phase, pair.tip, currentCommand, clearance, tel);
          }
        }
      }
    }
    assert.equal(overlaps, tel.collHumanNow,
      `Clearance reconstruction disagrees with engine for ${condition.name} at dt=${dt}, step ${step}.`);
    if (overlaps) humanCollisionSteps++;

    if (preTipVelocities) {
      for (let tip = 0; tip < 4; tip++) {
        if (tel.gFn[tip] <= 15) continue;
        const samples = tip < 2 ? tipLoads.boots : tipLoads.poles;
        const v = preTipVelocities[tip];
        const tangent = TB.sub3(v, TB.scale3(normal, TB.dot3(v, normal)));
        const tipSpeed = TB.norm3(tangent);
        const tailCommand = params.tail_spring_force * Math.min(sim.st.pilotAlpha[tip], tel.alphaDesc);
        const attachmentVelocity = TB.add3(chassis.velocity, TB.cross3(chassis.omega, TB.sub3(tel.aPos[tip], chassis.position)));
        const tipToAttachment = TB.sub3(tel.aPos[tip], preTipPositions[tip]);
        const shortening = -TB.dot3(TB.sub3(attachmentVelocity, v), tipToAttachment) / tel.strutL[tip];
        assert([tel.gFn[tip], tipSpeed, tel.strutF[tip], tailCommand, shortening].every(Number.isFinite), 'Nonfinite loaded tip sample.');
        samples.normalN.push(tel.gFn[tip]);
        samples.tangentialMps.push(tipSpeed);
        if (tel.slipF[tip]) samples.slipFlagTangentialMps.push(tipSpeed);
        samples.strutN.push(tel.strutF[tip]);
        if (shortening > 0) samples.strutShorteningMps.push(shortening);
        samples.tailCommandN.push(tailCommand);
      }
    }
  }

  assert.equal(humanCollisionSteps, sim.st.collStrutHuman);
  for (const pair of evidence) {
    for (const episode of pair.episodes) {
      episode.endTimeExclusiveS = episode.endStepExclusive * dt;
      episode.durationS = (episode.endStepExclusive - episode.start.step) * dt;
    }
  }
  const envelopes = Object.fromEntries(Object.entries(tipLoads).map(([limb, channels]) => [limb,
    Object.fromEntries(Object.entries(channels).map(([channel, values]) => [channel, summarize(values)])),
  ]));
  return { ...condition, dt, steps, supportPct: support / steps, hipPeakN: hipPeak,
    energyPeakPct: energyPeak, valveSteps, humanCollisionSteps, pairs: evidence, envelopes, phaseMatch };
}

const diagnosticRuntime = process.argv.includes('--diagnostic-runtime');
if (!diagnosticRuntime) {
  assert.equal(process.versions.node, '22.22.0', 'Use the verified Node 22.22.0 runtime for this audit (or pass --diagnostic-runtime).');
} else if (process.versions.node !== '22.22.0') {
  console.error(`[DIAGNOSTIC] Running clearance audit on Node ${process.versions.node}, V8 ${process.versions.v8}, ${process.platform}/${process.arch} (pinned: 22.22.0)`);
}
assert(scenario.terrain.type === 'slope' && scenario.terrain.crossDeg === 0 && scenario.hiker.type === 'straight',
  'This audit assumes the frozen planar, straight-gait holdout.');
const frozen = require('../g3_results_summary.json').matrix[architecture].find(row => row.scenario === scenario.id);
const { summary } = evaluateRun(architecture, scenario, canonicalDt);
assert.deepEqual(JSON.parse(JSON.stringify(summary)), frozen, 'Frozen benchmark control failed to replay.');

const inputSha256 = Object.fromEntries(['g3_physics.js', 'g3_scenarios.json', 'g3_runner.js', 'g3_results_summary.json'].map(file => [
  file, createHash('sha256').update(readFileSync(path.join(__dirname, '..', file))).digest('hex'),
]));
const replays = timesteps.flatMap(dt => cases.map(condition => measure(condition, dt)));
const referenceReplay = replays.find(row => row.name === 'higher_boot_traction' && row.dt === canonicalDt);
const referencePair = referenceReplay.pairs.reduce((a, b) => a.minimum.marginM <= b.minimum.marginM ? a : b);
const referencePhase = { pair: referencePair.id, cycles: referencePair.minimum.gaitPhaseCycles };
console.log(JSON.stringify({
  runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
  architecture, scenario: scenario.id, inputSha256, replays,
  matchedPhase: { reference: referencePhase, replays: cases.map(condition => ({ name: condition.name,
    sample: condition.name === referenceReplay.name ? referencePair.minimum : measure(condition, canonicalDt, referencePhase).phaseMatch,
  })) },
}, null, 2));
