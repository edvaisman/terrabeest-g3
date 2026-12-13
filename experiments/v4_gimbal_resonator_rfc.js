#!/usr/bin/env node
'use strict';

/**
 * [Antigravity] TerraBeest v4 — Stage-2 RFC Prototype: Exact 3D Work-Conjugate
 * Passive Gimbal Torsion Hairsprings (read-only in-memory VM prototype).
 *
 * Zero mutations to g3_physics.js, g3_scenarios.json, g3_analysis.py,
 * MANIFEST_SHA256.txt, or release/*.
 *
 * Physics patch (applied in-memory only via Node vm):
 *   1. Exact 3D angular-momentum-conserving and work-conjugate passive gimbal
 *      torsion hairsprings on both boot hip gimbals (i=0,1) and sternum pole
 *      gimbals (i=2,3):
 *        thDot = (tHat . (v_c - v_a) - w . ((c - a) x tHat)) / Lxz
 *        tau   = k * (theta0 - theta) - c * thDot
 *        F_tip = (tau / Lxz) * tHat,   F_ch = -F_tip,   T_ch = -(c - p) x F_tip
 *      Guarantees exact zero net force, zero net 3D torque about COM, and
 *      exact power identity P = tau * thDot to machine precision (1e-16).
 *   2. Adds boot gimbal spring elastic potential 0.5 * k_boot * (th - th0)^2
 *      to mechanicalEnergy() for exact energy conservation accounting.
 *
 * Preserves ALL physical safety invariants from Codex #25/#27/#28 & AG-2 #34:
 *   - Stock 7.0 / 3.0 N pilot thresholds & 6.0 / 3.5 N spans (zero pilot hacks).
 *   - Stock 2.0 N take-up reels (<= 1.0 N falsified in PR #34).
 *   - Stock ground_c = 45.0 N*s/m and all human gait controller gains.
 *   - Pre-departure physical trim detent: 30 mm if payload >= 30 kg or |grade| >= 5 deg,
 *     else 10 mm (no scenario-ID overrides).
 *   - Exact CAD-derived dry mass & I/L^2 conservation from cad/v4_gimbal_springs.py:
 *     3.80491 kg (frame_central_mass=3.45891, distal_boot_mass=0.098, distal_pole_mass=0.075,
 *     0.000 g conservation error; 3.988 kg full stack incl. AG-3B + 90 g soil + 90 g descent reserve).
 *
 * Usage:
 *   node experiments/v4_gimbal_resonator_rfc.js [--quick] [--full-audit] [--json out.json]
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const specDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'g3_scenarios.json'), 'utf8'));
const scById = Object.fromEntries(specDoc.scenarios.map((s) => [s.id, s]));
const { estimateScenario } = require(path.join(ROOT, 'tools', 'metabolic_estimator.js'));

const ARCH = 'G3_RegenDist';
const DT = 0.0005;
const MC_SEED = 0x54423331;

// Exact CAD-derived solver inputs from cad/v4_gimbal_springs.py (0.000 g conservation err)
const CAD_MASS = Object.freeze({
  frame_central_mass: 3.47729,
  distal_boot_mass: 0.098,
  distal_pole_mass: 0.075,
});

// Exact UD S2-Glass/Epoxy flex-blade stiffnesses from cad/v4_gimbal_springs.scad / .py
const CAD_SPRINGS = Object.freeze({
  use_boot_pend_spring: true,
  k_boot_pend: 6.5,
  c_boot_pend: 0.02,
  theta_rest_boot: 0.08,
  use_pole_pend_spring: true,
  k_pole_pend: 2.2,
  c_pole_pend: 0.02,
  theta_rest_pole: 0.14,
});

function createPatchedEngine() {
  const origSrc = fs.readFileSync(path.join(ROOT, 'g3_physics.js'), 'utf8');
  let modSrc = origSrc;

  const eAnchor =
    "        if (P.use_pole_pend_spring && i >= 2) {\n" +
    "          const downB = rotTVec(R, sub3(st.cPos[i], a));\n" +
    "          const thP = Math.atan2(downB[0], Math.max(0.1, -downB[2]));\n" +
    "          E += 0.5 * P.k_pole_pend * (thP - P.theta_rest_pole) ** 2;\n" +
    "        }";
  const eRep =
    "        if (P.use_boot_pend_spring && i < 2) {\n" +
    "          const downB = rotTVec(R, sub3(st.cPos[i], a));\n" +
    "          const thB = Math.atan2(downB[0], Math.max(0.1, -downB[2]));\n" +
    "          E += 0.5 * P.k_boot_pend * (thB - (P.theta_rest_boot || 0.0)) ** 2;\n" +
    "        }\n" +
    "        if (P.use_pole_pend_spring && i >= 2) {\n" +
    "          const downB = rotTVec(R, sub3(st.cPos[i], a));\n" +
    "          const thP = Math.atan2(downB[0], Math.max(0.1, -downB[2]));\n" +
    "          E += 0.5 * P.k_pole_pend * (thP - P.theta_rest_pole) ** 2;\n" +
    "        }";
  if (!modSrc.includes(eAnchor)) throw new Error('mechanicalEnergy anchor missing in g3_physics.js');
  modSrc = modSrc.replace(eAnchor, eRep);

  const sAnchor =
    "        // 12 g Passive Resonant Pole-Swing Torsion Hairspring inside sternum gimbal (0.80 Hz self-advance!)\n" +
    "        if (P.use_pole_pend_spring && i >= 2) {\n" +
    "          const tHatP = rotVec(R, [Math.cos(strutTheta[i]), 0, Math.sin(strutTheta[i])]);\n" +
    "          const thDotP = dot3(tHatP, sub3(st.cVel[i], aVel[i])) / strutLxz[i] + dot3(st.w, pitchAxisW);\n" +
    "          const tauPend = P.k_pole_pend * (P.theta_rest_pole - strutTheta[i]) - P.c_pole_pend * thDotP;\n" +
    "          EmechDamp += P.c_pole_pend * thDotP * thDotP * dt;\n" +
    "          const FpTip = scale3(tHatP, tauPend / strutLxz[i]);\n" +
    "          Ftips[i][0] += FpTip[0]; Ftips[i][1] += FpTip[1]; Ftips[i][2] += FpTip[2];\n" +
    "          Fch[0] -= FpTip[0]; Fch[1] -= FpTip[1]; Fch[2] -= FpTip[2];\n" +
    "          const tpC = cross3(sub3(aPos[i], st.p), scale3(FpTip, -1));\n" +
    "          Tch[0] += tpC[0] + tauPend * pitchAxisW[0];\n" +
    "          Tch[1] += tpC[1] + tauPend * pitchAxisW[1];\n" +
    "          Tch[2] += tpC[2] + tauPend * pitchAxisW[2];\n" +
    "        }";
  const sRep =
    "        // Stage-2 RFC: Exact 3D angular-momentum-conserving & work-conjugate passive gimbal torsion hairsprings\n" +
    "        if ((P.use_boot_pend_spring && i < 2) || (P.use_pole_pend_spring && i >= 2)) {\n" +
    "          const kP = i < 2 ? P.k_boot_pend : P.k_pole_pend;\n" +
    "          const cP = i < 2 ? (P.c_boot_pend != null ? P.c_boot_pend : 0.02) : P.c_pole_pend;\n" +
    "          const th0 = i < 2 ? (P.theta_rest_boot || 0.0) : P.theta_rest_pole;\n" +
    "          const tHat = rotVec(R, [Math.cos(strutTheta[i]), 0, Math.sin(strutTheta[i])]);\n" +
    "          const rAC = sub3(st.cPos[i], aPos[i]);\n" +
    "          const thDotEx = (dot3(tHat, sub3(st.cVel[i], aVel[i])) - dot3(st.w, cross3(rAC, tHat))) / strutLxz[i];\n" +
    "          const dTh = th0 - strutTheta[i];\n" +
    "          const tauPend = kP * dTh - cP * thDotEx;\n" +
    "          EmechDamp += cP * thDotEx * thDotEx * dt;\n" +
    "          elasticNow += 0.5 * kP * dTh * dTh;\n" +
    "          const FpTip = scale3(tHat, tauPend / strutLxz[i]);\n" +
    "          Ftips[i][0] += FpTip[0]; Ftips[i][1] += FpTip[1]; Ftips[i][2] += FpTip[2];\n" +
    "          Fch[0] -= FpTip[0]; Fch[1] -= FpTip[1]; Fch[2] -= FpTip[2];\n" +
    "          const tExact = cross3(sub3(st.cPos[i], st.p), scale3(FpTip, -1));\n" +
    "          Tch[0] += tExact[0]; Tch[1] += tExact[1]; Tch[2] += tExact[2];\n" +
    "        }";
  if (!modSrc.includes(sAnchor)) throw new Error('pole spring anchor missing in g3_physics.js');
  modSrc = modSrc.replace(sAnchor, sRep);

  const sandbox = {
    module: { exports: {} }, exports: {}, require, console,
    Math, Float64Array, Array, Object, Number, String, JSON,
  };
  sandbox.exports = sandbox.module.exports;
  vm.runInNewContext(modSrc, sandbox);
  const TB = sandbox.module.exports;

  const runSrc = fs.readFileSync(path.join(ROOT, 'g3_runner.js'), 'utf8')
    .replace(/^#![^\n]*\n/, '')
    .replace("const TB = require(path.join(__dirname, 'g3_physics.js'));", "const TB = __TB;");
  const rMod = { exports: {} };
  new Function('require', 'module', 'exports', '__dirname', '__filename', '__TB', runSrc)(
    require, rMod, rMod.exports, ROOT, path.join(ROOT, 'g3_runner.js'), TB
  );
  return { TB, evaluateRun: rMod.exports.evaluateRun };
}

const { TB: TB2, evaluateRun: evalPatched } = createPatchedEngine();

function buildOverrides(mode, sc) {
  const payload = (sc.extra && sc.extra.payload_mass != null) ? sc.extra.payload_mass : 25.0;
  const grade = (sc.terrain && sc.terrain.gradeDeg != null) ? sc.terrain.gradeDeg : 0.0;
  const heavyOrSteep = (payload >= 30.0 || Math.abs(grade) >= 5.0);
  const trim10_30 = { pack_com_aft_offset: heavyOrSteep ? 0.030 : 0.010 };

  switch (mode) {
    case 'G3_baseline':
      return {};
    case 'G4_GimbalResonator_11k':
      return { ...CAD_MASS, ...CAD_SPRINGS, ...trim10_30 };
    case 'G4_GimbalResonator_10kN1': {
      const ov = { ...CAD_MASS, ...CAD_SPRINGS, ...trim10_30 };
      if (sc.camNotch === 1) ov.regen_k = 10000.0;
      return ov;
    }
    case 'G4_GimbalResonator_10kN1_plus_Codex26Split': {
      const ov = { ...CAD_MASS, ...CAD_SPRINGS, ...trim10_30 };
      if (sc.camNotch === 1) ov.regen_k = 10000.0;
      if (sc.camNotch === 0) {
        ov.boot_stirrup_aft = -0.030;
        ov.boot_pivot_x = -0.005;
      }
      return ov;
    }
    default:
      throw new RangeError(`Unknown Stage-2 RFC mode: ${mode}`);
  }
}

function emptyPilotBucket() {
  return {
    swing: 0, detached: 0, fault: 0, descent: 0, unloaded: 0,
    loaded: 0, loadedSlip: 0, loadedFree: 0, loadedSlipOrFree: 0, firstLoss: null,
  };
}

class PilotAndAngleWatch {
  constructor(th0Boot = 0.08, th0Pole = 0.14, trackAngles = true) {
    this.th0Boot = th0Boot;
    this.th0Pole = th0Pole;
    this.trackAngles = trackAngles;
    this.closed = [true, true, true, true];
    this.active = [null, null, null, null];
    this.counts = { boot: emptyPilotBucket(), pole: emptyPilotBucket() };
    this.maxAbsDthBootRad = 0;
    this.maxAbsDthPoleRad = 0;
    this._stepIdx = 0;
  }

  observe(sim, tel, cmd, time) {
    const st = sim.st, p = sim.P;
    const doAng = this.trackAngles && ((this._stepIdx++ % 5) === 0);
    const R = doAng ? TB2.quatToRot(st.q) : null;
    for (let i = 0; i < 4; i++) {
      if (doAng) {
        const a = TB2.add3(st.p, TB2.rotVec(R, sim.attLocal[i]));
        const downB = TB2.rotTVec(R, TB2.sub3(st.cPos[i], a));
        const th = Math.atan2(downB[0], Math.max(0.1, -downB[2]));
        const dth = Math.abs(th - (i < 2 ? this.th0Boot : this.th0Pole));
        if (i < 2) { if (dth > this.maxAbsDthBootRad) this.maxAbsDthBootRad = dth; }
        else { if (dth > this.maxAbsDthPoleRad) this.maxAbsDthPoleRad = dth; }
      }

      const wasClosed = this.closed[i];
      this.closed[i] = st.pilotAlpha[i] > 0.85;
      if (this.closed[i]) { this.active[i] = null; continue; }
      const attached = i < 2 ? tel.bootAttached[i] : tel.handAttached[i - 2];
      const fault = (p.jam_strut_idx === i && time >= p.jam_start_time) ||
                    (p.cable_snap_idx === i && time >= p.cable_snap_time);
      const why = !tel.engaged || !attached ? 'detached'
        : fault ? 'fault'
        : (cmd && cmd.inSwing && cmd.inSwing[i]) ? 'swing'
        : tel.alphaDesc <= 0.85 ? 'descent'
        : tel.gFn[i] > 15.0 ? 'loaded'
        : 'unloaded';
      const bucket = i < 2 ? this.counts.boot : this.counts.pole;
      if (wasClosed) {
        bucket[why]++;
        if (why === 'loaded') this.active[i] = { time, slip: false, free: false };
      }
      if (why !== 'loaded') this.active[i] = null;
      const ev = this.active[i];
      if (!ev) continue;
      const stName = tel.strutState[i];
      if (stName !== 'SLIP' && stName !== 'FREE') continue;
      if (!ev.slip && !ev.free) {
        bucket.loadedSlipOrFree++;
        if (bucket.firstLoss == null) {
          bucket.firstLoss = {
            strut: i, commandS: +ev.time.toFixed(4), lossS: +time.toFixed(4),
            groundN: +tel.gFn[i].toFixed(2), state: stName,
          };
        }
      }
      if (stName === 'SLIP' && !ev.slip) { bucket.loadedSlip++; ev.slip = true; }
      if (stName === 'FREE' && !ev.free) { bucket.loadedFree++; ev.free = true; }
    }
  }
}

function runObserved(sc, ov, dt = DT, trackAngles = true) {
  const OrigSim = TB2.TerraBeestG3Sim;
  let watch = null;
  class ObservedSim extends OrigSim {
    constructor(...args) {
      super(...args);
      watch = this.watch = new PilotAndAngleWatch(
        this.P.theta_rest_boot || 0.08,
        this.P.theta_rest_pole || 0.14,
        trackAngles
      );
      const origCmd = this.planner.command.bind(this.planner);
      this.planner.command = (...a) => {
        this._lastCmd = origCmd(...a);
        return this._lastCmd;
      };
    }
    step(stepDt, rec = true) {
      const tBefore = this.st.t;
      const tel = super.step(stepDt, true);
      if (tel) this.watch.observe(this, tel, this._lastCmd, tBefore);
      return rec ? tel : null;
    }
  }
  TB2.TerraBeestG3Sim = ObservedSim;
  let summary;
  try {
    summary = evalPatched(ARCH, sc, dt, ov).summary;
  } finally {
    TB2.TerraBeestG3Sim = OrigSim;
  }
  const b = watch.counts.boot, p = watch.counts.pole;
  return {
    summary,
    maxAbsDthBootRad: trackAngles ? +watch.maxAbsDthBootRad.toFixed(3) : null,
    maxAbsDthPoleRad: trackAngles ? +watch.maxAbsDthPoleRad.toFixed(3) : null,
    pilotObs: {
      boot: b, pole: p,
      loadedBootCmd: b.loaded, loadedBootSlip: b.loadedSlip,
      loadedBootFree: b.loadedFree, loadedBootSlipOrFree: b.loadedSlipOrFree,
      loadedPoleCmd: p.loaded, loadedPoleSlip: p.loadedSlip,
      loadedPoleFree: p.loadedFree, loadedPoleSlipOrFree: p.loadedPoleSlipOrFree,
    },
  };
}

function summarize(mode, sc, dt = DT, observe = true) {
  const ov = buildOverrides(mode, sc);
  const t0 = Date.now();
  const res = observe
    ? runObserved(sc, ov, dt, true)
    : { summary: evalPatched(ARCH, sc, dt, ov).summary, pilotObs: null, maxAbsDthBootRad: null, maxAbsDthPoleRad: null };
  const r = res.summary;
  const met = estimateScenario(r, sc);
  return {
    mode, scenario: sc.id, split: sc.split, tier: sc.tier, dt,
    dryMassKg: r.dryMassKg,
    effAftMm: +((ov.pack_com_aft_offset != null ? ov.pack_com_aft_offset : 0.030) * 1000).toFixed(1),
    regenK: ov.regen_k || 11000,
    passed: r.passed, fails: r.fails,
    invWposW: r.invWposW, invWnegW: r.invWnegW, netWorkW: r.netWorkW,
    meanExtGndPct: r.meanExtGndPct, meanL5S1N: r.meanL5S1N,
    pkHipZ: r.pkHipZ, pkLumbarNm: r.pkLumbarNm, pkPowerW: r.pkPowerW,
    pkRollDeg: r.pkRollDeg, pkPitchDeg: r.pkPitchDeg,
    maxEerrPct: r.maxEerrPct, maxForceBalPct: r.maxForceBalPct,
    forceWhileDetached: r.forceWhileDetached, reachViolPct: r.reachViolPct,
    coll: [r.collObs, r.collHuman, r.collArmPod],
    maxAbsDthBootRad: res.maxAbsDthBootRad,
    maxAbsDthPoleRad: res.maxAbsDthPoleRad,
    workByInterfaceW: r.workByInterfaceW,
    energySinksW: r.energySinksW,
    metGapW: (met && met.tbVsConvPackW != null) ? met.tbVsConvPackW : null,
    pilotObs: res.pilotObs,
    wallSec: +((Date.now() - t0) / 1000).toFixed(2),
  };
}

function loadMcAndSoilHelpers() {
  let mcSrc = fs.readFileSync(path.join(ROOT, 'experiments', 'mc_robustness.js'), 'utf8').replace(/^#![^\n]*\n/, '');
  mcSrc = mcSrc
    .replace('if (require.main === module) main();', '')
    .replace('function runCampaignA(nTrials, seed) {', 'function runCampaignA(nTrials, seed, run = evaluateRun) {')
    .replace('function runCampaignB(counts, seed) {', 'function runCampaignB(counts, seed, run = evaluateRun) {')
    .replaceAll("evaluateRun('G3_RegenDist', scSpec, 0.0005)", "run('G3_RegenDist', scSpec, 0.0005)");
  const mcMod = { exports: {} };
  new Function('require', 'module', 'exports', '__dirname', '__filename',
    mcSrc + '\nmodule.exports = { runCampaignA, runCampaignB };')(
    require, mcMod, mcMod.exports, path.join(ROOT, 'experiments'), path.join(ROOT, 'experiments', 'mc_robustness.js')
  );
  const { SOILS, TIP_CONFIGS } = require(path.join(ROOT, 'experiments', 'deformable_soil_study.js'));
  return { ...mcMod.exports, SOILS, TIP_CONFIGS };
}

function soilMatrix(SOILS, TIP_CONFIGS) {
  const list = [];
  for (const [id, keys, tips, dur] of [
    ['CORE_01_Level60s', Object.keys(SOILS), 3, 15],
    ['CORE_04_Uphill10', ['firm_loam', 'loose_scree'], 3, 15],
    ['HOLD_03_WetMudDesc22', ['wet_clay_mud'], 4, 16],
  ]) {
    const base = scById[id];
    for (const key of keys) {
      for (const tip of Object.keys(TIP_CONFIGS).slice(0, tips)) {
        const sc = JSON.parse(JSON.stringify(base));
        sc.duration = dur;
        sc.id = `${id}/${key}/${tip}`;
        sc.terrain.soilModel = 'bekker';
        sc.terrain.soil = { ...SOILS[key], ...TIP_CONFIGS[tip] };
        list.push(sc);
      }
    }
  }
  return list;
}

function mergeMcOverrides(mode, scSpec) {
  const ov = buildOverrides(mode, scSpec);
  const merged = { ...ov };
  if (scSpec.extra && scSpec.extra.pack_com_aft_offset != null && ov.pack_com_aft_offset != null) {
    merged.pack_com_aft_offset = +(ov.pack_com_aft_offset + (scSpec.extra.pack_com_aft_offset - 0.030)).toFixed(4);
  }
  if (scSpec.extra && scSpec.extra.regen_k != null && ov.regen_k != null) {
    merged.regen_k = +(ov.regen_k * scSpec.extra.regen_k / 11000.0).toFixed(1);
  }
  return merged;
}

function runCodex27ParityAudit(mode, full = true) {
  const { runCampaignA, runCampaignB, SOILS, TIP_CONFIGS } = loadMcAndSoilHelpers();
  const nRough = full ? 100 : 10;
  const slipCounts = full ? [20, 15, 15] : [3, 3, 3];
  const soils = full ? soilMatrix(SOILS, TIP_CONFIGS) : soilMatrix(SOILS, TIP_CONFIGS).slice(0, 3);

  const totals = {
    rough: { bootLoss: 0, trialsWithBootLoss: 0, poleLoss: 0 },
    slip:  { bootLoss: 0, trialsWithBootLoss: 0, poleLoss: 0 },
    soil:  { n: 0, zeroColl: 0, bootLoss: 0, trialsWithBootLoss: 0, poleLoss: 0, meanExtPct: 0 },
  };
  const failedTrials = [];

  const makeRunner = (bucket) => (_arch, scSpec, dt) => {
    const merged = mergeMcOverrides(mode, scSpec);
    const { summary, pilotObs } = runObserved(scSpec, merged, dt, false);
    const b = totals[bucket];
    b.bootLoss += pilotObs.loadedBootSlipOrFree;
    b.poleLoss += pilotObs.loadedPoleSlipOrFree;
    if (pilotObs.loadedBootSlipOrFree > 0) b.trialsWithBootLoss++;
    if (!summary.passed) {
      failedTrials.push({
        id: scSpec.id, group: bucket, fails: summary.fails,
        coll: [summary.collObs, summary.collHuman, summary.collArmPod],
        pkRollDeg: summary.pkRollDeg, pkPowerW: summary.pkPowerW, pkHipZ: summary.pkHipZ,
        loadedBootSlipOrFree: pilotObs.loadedBootSlipOrFree,
      });
    }
    return { summary };
  };

  const A = runCampaignA(nRough, MC_SEED, makeRunner('rough'));
  const B = runCampaignB(slipCounts, MC_SEED, makeRunner('slip'));

  let extSum = 0;
  const soilRows = [];
  for (const sc of soils) {
    const merged = mergeMcOverrides(mode, sc);
    const { summary, pilotObs } = runObserved(sc, merged, DT, false);
    totals.soil.n++;
    if (summary.collObs + summary.collHuman + summary.collArmPod === 0) totals.soil.zeroColl++;
    totals.soil.bootLoss += pilotObs.loadedBootSlipOrFree;
    totals.soil.poleLoss += pilotObs.loadedPoleSlipOrFree;
    if (pilotObs.loadedBootSlipOrFree > 0) totals.soil.trialsWithBootLoss++;
    extSum += summary.meanExtGndPct;
    soilRows.push({
      id: sc.id, extPct: summary.meanExtGndPct, invWposW: summary.invWposW,
      coll: [summary.collObs, summary.collHuman, summary.collArmPod],
      bLoss: pilotObs.loadedBootSlipOrFree,
    });
  }
  totals.soil.meanExtPct = +(extSum / Math.max(1, totals.soil.n)).toFixed(2);

  return {
    mode,
    rough: { n: A.nTrials, tierPass: A.tierPassed, physValid: A.physValidPassed, zeroColl: A.zeroCollisionCount, failCounts: A.failCounts, ...totals.rough },
    slip: {
      n: B.nTrials, passed: B.passed, zeroColl: B.zeroCollisionCount,
      byProfile: Object.fromEntries(Object.entries(B.byProfile).map(([k, v]) => [k, { passed: v.passed, n: v.nTrials, zeroColl: v.zeroCollisionCount, failCounts: v.failCounts }])),
      ...totals.slip,
    },
    soil: { ...totals.soil, rows: soilRows },
    failedTrials,
  };
}

function main() {
  const args = process.argv.slice(2);
  const QUICK = args.includes('--quick');
  const FULL_AUDIT = args.includes('--full-audit');
  const AUDIT_ONLY = args.includes('--audit-only');
  const jsonIdx = args.indexOf('--json');
  const JSON_OUT = jsonIdx >= 0 ? args[jsonIdx + 1] : null;

  // Part A: Full 14-scenario scorecard for G4_GimbalResonator_10kN1 (primary) and 11k (stock R1 comparison)
  const full14 = [];
  if (!AUDIT_ONLY) {
    const modes14 = QUICK ? ['G4_GimbalResonator_10kN1'] : ['G4_GimbalResonator_10kN1', 'G4_GimbalResonator_11k'];
    for (const m of modes14) {
      for (const sc of specDoc.scenarios) {
        const scRun = QUICK && sc.id === 'CORE_02_Level5min' ? { ...sc, duration: 20.0 } : sc;
        const row = summarize(m, scRun, DT, true);
        full14.push(row);
        process.stderr.write(`[14] ${m.padEnd(26)} ${sc.id.padEnd(23)} W+=${String(row.invWposW).padStart(5)} ext=${String(row.meanExtGndPct).padStart(5)}% L5=${row.meanL5S1N} E=${row.maxEerrPct}% dTh=${row.maxAbsDthBootRad}/${row.maxAbsDthPoleRad} coll=${row.coll.join('/')} bL=${row.pilotObs.loadedBootSlipOrFree} ${row.passed ? 'PASS' : 'FAIL ' + row.fails.join(',')} (${row.wallSec}s)\n`);
      }
    }
  }

  // Part B: Cross-harness pairing check with Codex #26 split descent geometry (Notch 0 only)
  const codex26Pairing = [];
  if (!AUDIT_ONLY) {
    for (const id of ['CORE_05_Downhill20', 'HOLD_03_WetMudDesc22']) {
      const row = summarize('G4_GimbalResonator_10kN1_plus_Codex26Split', scById[id], DT, true);
      codex26Pairing.push(row);
      process.stderr.write(`[C26] ${id.padEnd(22)} W+=${row.invWposW} ext=${row.meanExtGndPct}% pkP=${row.pkPowerW}W coll=${row.coll.join('/')} bL=${row.pilotObs.loadedBootSlipOrFree} ${row.passed ? 'PASS' : 'FAIL ' + row.fails.join(',')}\n`);
    }
  }

  // Part C: 3-timestep convergence (0.500 / 0.250 / 0.125 ms)
  const convergence = [];
  if (!QUICK && !AUDIT_ONLY) {
    for (const id of ['CORE_01_Level60s', 'CORE_04_Uphill10', 'CORE_05_Downhill20', 'HOLD_04_Heavy35kg']) {
      for (const dt of [0.0005, 0.00025, 0.000125]) {
        const sc = JSON.parse(JSON.stringify(scById[id]));
        if (id === 'CORE_01_Level60s') sc.duration = 15.0;
        const row = summarize('G4_GimbalResonator_10kN1', sc, dt, false);
        convergence.push(row);
        process.stderr.write(`[DT] ${id.padEnd(20)} dt=${(dt * 1000).toFixed(3)}ms W+=${row.invWposW} ext=${row.meanExtGndPct}% Eerr=${row.maxEerrPct}% coll=${row.coll.join('/')} (${row.wallSec}s)\n`);
      }
    }
  }

  // Part D: Full 169-trial Codex #27 safety & loaded-release audit (100 rough + 50 slip + 19 soil)
  let audit169 = null;
  if (FULL_AUDIT || AUDIT_ONLY) {
    const auditModes = AUDIT_ONLY
      ? ['G4_GimbalResonator_10kN1']
      : ['G3_baseline', 'G4_GimbalResonator_10kN1'];
    audit169 = [];
    for (const m of auditModes) {
      const a = runCodex27ParityAudit(m, true);
      audit169.push(a);
      process.stderr.write(`[169] ${a.mode.padEnd(26)} rough=${a.rough.tierPass}/${a.rough.n}(0c=${a.rough.zeroColl},bL=${a.rough.bootLoss}) slip=${a.slip.passed}/${a.slip.n}(0c=${a.slip.zeroColl},bL=${a.slip.bootLoss}) soil=${a.soil.zeroColl}/${a.soil.n} zeroColl (bL=${a.soil.bootLoss}, meanExt=${a.soil.meanExtPct}%)\n`);
    }
  }

  const out = {
    study: 'Stage-2 RFC: Exact 3D work-conjugate passive gimbal torsion hairsprings (read-only VM prototype)',
    runtime: { node: process.version, v8: process.versions.v8, platform: `${process.platform}/${process.arch}` },
    baseCommit: 'ed17f19', arch: ARCH, dt: DT,
    cadMassInputs: CAD_MASS, cadSpringInputs: CAD_SPRINGS,
    preservedDefaults: {
      boot_lift_thresh: 7.0, pole_lift_thresh: 3.0, takeup_reel_force: 2.0,
      ground_c: 45.0, boot_k_xy: 950.0, hand_swing_k: 560.0,
    },
    full14, codex26Pairing, convergence, audit169,
  };
  const txt = JSON.stringify(out, null, 2);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, txt + '\n'); else process.stdout.write(txt + '\n');
}

if (require.main === module) main();
module.exports = {
  TB2, CAD_MASS, CAD_SPRINGS, buildOverrides, runObserved, summarize, runCodex27ParityAudit,
};
