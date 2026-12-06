#!/usr/bin/env node
'use strict';

// Controlled causal attribution for Track B (HOLD_05_Light12kgBrisk vs CORE_01_Level60s).
// Runs strictly against in-memory copies of the frozen scenarios; writes JSON to stdout.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');

const TB = require('../g3_physics.js');
const { evaluateRun } = require('../g3_runner.js');
const specDoc = require('../g3_scenarios.json');

const root = path.resolve(__dirname, '..');
const architecture = 'G3_RegenDist';
const scById = Object.fromEntries(specDoc.scenarios.map(s => [s.id, s]));
const canonicalDt = 0.0005;
const timesteps = [0.001, canonicalDt, 0.00025, 0.000125, 0.0000625];

function decomposeScenario(scId, paramOv = {}, dt = canonicalDt) {
  const sc = scById[scId];
  const { world, planner } = TB.buildScenarioFromSpec(sc);
  const ov = Object.assign({}, sc.extra || {}, { cam_notch: sc.camNotch }, paramOv);
  const params = TB.presetArch(architecture, ov);
  const sim = new TB.TerraBeestG3Sim(params, world, planner);
  const steps = Math.round(sc.duration / dt);

  let handSwingPos = 0, handSwingNeg = 0, handStancePos = 0, handStanceNeg = 0;
  let handAxPos = 0, handAxNeg = 0, handLatPos = 0, handLatNeg = 0;
  let handGimPos = 0, handGimNeg = 0, handTipPos = 0, handTipNeg = 0;
  let bootSwingPos = 0, bootSwingNeg = 0, bootStancePos = 0, bootStanceNeg = 0;
  let bootXYPos = 0, bootZPos = 0;
  let sumPoleSwingF = 0, nPoleSwing = 0, sumPoleStanceF = 0, nPoleStance = 0;
  let sumFg = 0, nFg = 0;

  for (let k = 0; k < steps; k++) {
    const cmd = planner.command(sim.st.t, sim.st.hPos, sim.st.hVel, sim.st.gaitS, sim.st.gaitPhi);
    const vOld = sim.st.v.slice();
    const wOld = sim.st.w.slice();
    const cvOld = sim.st.cVel.map(v => v.slice());
    const tel = sim.step(dt, true);
    const vm = TB.scale3(TB.add3(vOld, sim.st.v), 0.5);
    const wm = TB.scale3(TB.add3(wOld, sim.st.w), 0.5);

    for (let i = 0; i < 2; i++) {
      const vMid = TB.scale3(TB.add3(cvOld[i], sim.st.cVel[i]), 0.5);
      const pXY = tel.Fboot[i][0] * vMid[0] + tel.Fboot[i][1] * vMid[1];
      const pZ = tel.Fboot[i][2] * vMid[2];
      const pTot = pXY + pZ;
      if (cmd.inSwing[i]) {
        if (pTot >= 0) bootSwingPos += pTot * dt; else bootSwingNeg += (-pTot) * dt;
      } else {
        if (pTot >= 0) bootStancePos += pTot * dt; else bootStanceNeg += (-pTot) * dt;
      }
      if (pXY > 0) bootXYPos += pXY * dt;
      if (pZ > 0) bootZPos += pZ * dt;
    }

    for (let pi = 0; pi < 2; pi++) {
      const i = pi + 2;
      const diff = TB.sub3(tel.aPos[i], tel.cPos[i]);
      const L = Math.max(TB.norm3(diff), 1e-4);
      const u = TB.scale3(diff, 1 / L);
      const fg = TB.clamp(params.pole_grip_dist / L, 0.15, 0.65);
      sumFg += fg; nFg++;

      const fh = tel.Fhand[pi];
      const fhAx = TB.dot3(fh, u);
      const fhLat = TB.sub3(fh, TB.scale3(u, fhAx));
      const F_to_tip = TB.add3(TB.scale3(u, fhAx), TB.scale3(fhLat, fg));
      const F_to_gimbal = TB.scale3(fhLat, 1 - fg);

      const vTipMid = TB.scale3(TB.add3(cvOld[i], sim.st.cVel[i]), 0.5);
      const vGimMid = TB.add3(vm, TB.cross3(wm, TB.sub3(tel.aPos[i], tel.p)));
      const pTip = TB.dot3(F_to_tip, vTipMid);
      const pGim = TB.dot3(F_to_gimbal, vGimMid);
      const pAx = fhAx * TB.dot3(u, vTipMid);
      const pLat = pTip + pGim - pAx;
      const pTot = pTip + pGim;

      if (cmd.inSwing[i]) {
        nPoleSwing++; sumPoleSwingF += TB.norm3(fh);
        if (pTot >= 0) handSwingPos += pTot * dt; else handSwingNeg += (-pTot) * dt;
      } else {
        nPoleStance++; sumPoleStanceF += TB.norm3(fh);
        if (pTot >= 0) handStancePos += pTot * dt; else handStanceNeg += (-pTot) * dt;
      }
      if (pAx >= 0) handAxPos += pAx * dt; else handAxNeg += (-pAx) * dt;
      if (pLat >= 0) handLatPos += pLat * dt; else handLatNeg += (-pLat) * dt;
      if (pGim >= 0) handGimPos += pGim * dt; else handGimNeg += (-pGim) * dt;
      if (pTip >= 0) handTipPos += pTip * dt; else handTipNeg += (-pTip) * dt;
    }
  }

  const T = sc.duration;
  const { summary } = evaluateRun(architecture, sc, dt, paramOv);
  const meanFg = sumFg / Math.max(1, nFg);
  return {
    scenario: scId,
    dt,
    steps,
    payloadKg: params.payload_mass,
    dryMassKg: +sim.dryMass.toFixed(4),
    speedMps: sc.hiker.speed,
    stepFreqHz: sc.hiker.stepFreq,
    meanFg: +meanFg.toFixed(4),
    gimbalLeverRatio: +((1 - meanFg) / meanFg).toFixed(3),
    summary: {
      passed: summary.passed,
      fails: summary.fails,
      meanExtGndPct: summary.meanExtGndPct,
      invWposW: summary.invWposW,
      invWnegW: summary.invWnegW,
      netWorkW: summary.netWorkW,
      meanL5S1N: summary.meanL5S1N,
      maxEerrPct: summary.maxEerrPct,
      collTotal: summary.collObs + summary.collHuman + summary.collArmPod,
      workByInterfaceW: summary.workByInterfaceW,
      energySinksW: summary.energySinksW,
    },
    bootDecompW: {
      swingPos: +(bootSwingPos / T).toFixed(2),
      swingNeg: +(bootSwingNeg / T).toFixed(2),
      stancePos: +(bootStancePos / T).toFixed(2),
      stanceNeg: +(bootStanceNeg / T).toFixed(2),
      xyPos: +(bootXYPos / T).toFixed(2),
      zPos: +(bootZPos / T).toFixed(2),
    },
    handDecompW: {
      swingPos: +(handSwingPos / T).toFixed(2),
      swingNeg: +(handSwingNeg / T).toFixed(2),
      stancePos: +(handStancePos / T).toFixed(2),
      stanceNeg: +(handStanceNeg / T).toFixed(2),
      axPos: +(handAxPos / T).toFixed(2),
      axNeg: +(handAxNeg / T).toFixed(2),
      latPos: +(handLatPos / T).toFixed(2),
      latNeg: +(handLatNeg / T).toFixed(2),
      gimbalReactionPos: +(handGimPos / T).toFixed(2),
      gimbalReactionNeg: +(handGimNeg / T).toFixed(2),
      tipAccelPos: +(handTipPos / T).toFixed(2),
      tipAccelNeg: +(handTipNeg / T).toFixed(2),
      meanSwingForceN: +(sumPoleSwingF / Math.max(1, nPoleSwing)).toFixed(2),
      meanStanceForceN: +(sumPoleStanceF / Math.max(1, nPoleStance)).toFixed(2),
    },
  };
}

// Isolated physical interventions (mass-conserving wherever distal inertia changes!)
const interventions = [
  {
    id: 'frozen_control',
    description: 'Released G3_RegenDist baseline (4.480 kg dry; distal_pole=0.105 kg padded, grip=0.33 m, reel=2.0 N)',
    ov: {},
  },
  {
    id: 'exact_IL2_pole_inertia',
    description: 'Remove +22.4 g conservative pole tip padding using g3_analysis.py exact I/L^2=0.0826 kg (4.480 kg conserved)',
    ov: { distal_pole_mass: 0.0826, frame_central_mass: 4.0848 },
  },
  {
    id: 'ergonomic_grip_38cm',
    description: 'Lower hand grip along pole from 0.33 m to 0.38 m (cuts lever reaction (1-fg)/fg from ~2.8x to ~2.3x)',
    ov: { pole_grip_dist: 0.38 },
  },
  {
    id: 'low_drag_takeup_1N',
    description: 'Lighter constant-force retraction take-up reel spring (2.0 N -> 1.0 N)',
    ov: { takeup_reel_force: 1.0 },
  },
  {
    id: 'pole_pend_spring',
    description: 'Passive resonant sternum pole-swing torsion hairspring (k=1.5 N*m/rad, c=0.08)',
    ov: { use_pole_pend_spring: true, k_pole_pend: 1.5, c_pole_pend: 0.08 },
  },
  {
    id: 'combined_passive_probe',
    description: 'Combined exact pole inertia (0.085 kg) + grip 0.38 m + takeup 1.0 N + hand_swing_k 750/11 (4.480 kg conserved)',
    ov: { distal_pole_mass: 0.085, frame_central_mass: 4.08, pole_grip_dist: 0.38, takeup_reel_force: 1.0, hand_swing_k: 750, hand_swing_c: 11 },
  },
];

function runTimestepLadder() {
  const scHold5 = scById['HOLD_05_Light12kgBrisk'];
  const rows = [];
  for (const dt of timesteps) {
    for (const item of interventions) {
      const { summary: r } = evaluateRun(architecture, scHold5, dt, item.ov);
      assert([r.meanExtGndPct, r.invWposW, r.invWnegW, r.maxEerrPct].every(Number.isFinite),
        `Nonfinite summary for ${item.id} at dt=${dt}`);
      rows.push({
        dt,
        id: item.id,
        passed: r.passed,
        fails: r.fails,
        meanExtGndPct: r.meanExtGndPct,
        invWposW: r.invWposW,
        invWnegW: r.invWnegW,
        netWorkW: r.netWorkW,
        torsoPosW: r.workByInterfaceW.torsoTransPos,
        bootPosW: r.workByInterfaceW.bootPos,
        handPosW: r.workByInterfaceW.handPos,
        maxEerrPct: r.maxEerrPct,
        collTotal: r.collObs + r.collHuman + r.collArmPod,
      });
    }
  }
  return rows;
}

function runCrossScenarioAudit() {
  const checkIds = [
    'CORE_01_Level60s',
    'CORE_03_VarSpeed',
    'CORE_04_Uphill10',
    'CORE_05_Downhill20',
    'CORE_06_CrossSlope20',
    'CORE_07_Log45cm',
    'CORE_08_Rock45cm',
    'HOLD_04_Heavy35kg',
    'HOLD_05_Light12kgBrisk',
  ];
  return interventions.map(item => {
    const perScenario = {};
    let corePass = 0, coreTot = 0, totalColl = 0;
    for (const id of checkIds) {
      const sc = JSON.parse(JSON.stringify(scById[id]));
      if (id === 'CORE_01_Level60s') { sc.duration = 15.0; sc.minRouteDistM = 14.0; }
      const { summary: r } = evaluateRun(architecture, sc, canonicalDt, item.ov);
      if (sc.split === 'core') { coreTot++; if (r.passed) corePass++; }
      const coll = r.collObs + r.collHuman + r.collArmPod;
      totalColl += coll;
      perScenario[id] = {
        passed: r.passed,
        fails: r.fails,
        ext: r.meanExtGndPct,
        Wpos: r.invWposW,
        L5: r.meanL5S1N,
        Eerr: r.maxEerrPct,
        coll,
      };
    }
    return { id: item.id, corePass, coreTot, totalColl, perScenario };
  });
}

function main() {
  const { values } = parseArgs({
    options: {
      'diagnostic-runtime': { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log('Usage: node experiments/light_load_swing_attribution.js [--diagnostic-runtime]');
    return 0;
  }

  const pinned = readFileSync(path.join(root, '.nvmrc'), 'utf8').trim();
  if (!values['diagnostic-runtime'] && process.versions.node !== pinned) {
    console.error(`Track B attribution requires Node ${pinned} (pinned in .nvmrc). Pass --diagnostic-runtime to run on ${process.versions.node}.`);
    return 2;
  }

  // Verify exact frozen baseline replay for both reference scenarios before perturbing copies.
  const frozenMatrix = require('../g3_results_summary.json').matrix[architecture];
  for (const id of ['CORE_01_Level60s', 'HOLD_05_Light12kgBrisk']) {
    const frozen = frozenMatrix.find(row => row.scenario === id);
    const { summary } = evaluateRun(architecture, scById[id], canonicalDt);
    assert.deepEqual(JSON.parse(JSON.stringify(summary)), frozen, `Frozen replay mismatch on ${id}.`);
  }

  const inputFiles = ['g3_physics.js', 'g3_scenarios.json', 'g3_runner.js', 'g3_results_summary.json'];
  const inputSha256 = Object.fromEntries(inputFiles.map(file => [
    file, createHash('sha256').update(readFileSync(path.join(root, file))).digest('hex'),
  ]));

  const report = {
    architecture,
    pinnedNode: pinned,
    diagnosticRuntime: Boolean(values['diagnostic-runtime']),
    runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
    inputSha256,
    limits: {
      tier1MaxInvWposW: specDoc.thresholds.normal.maxInvWposW,
      tier1MaxEerrPct: specDoc.thresholds.normal.maxEerrPct,
      hold05MinExtGndPct: scById['HOLD_05_Light12kgBrisk'].minExtGndPct,
    },
    interventions,
    decomposition: {
      CORE_01_Level60s: decomposeScenario('CORE_01_Level60s'),
      HOLD_05_Light12kgBrisk: decomposeScenario('HOLD_05_Light12kgBrisk'),
    },
    timestepLadder: runTimestepLadder(),
    crossScenarioAudit: runCrossScenarioAudit(),
  };
  console.log(JSON.stringify(report, null, 2));
  return 0;
}

process.exitCode = main();
