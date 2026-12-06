#!/usr/bin/env node
/**
 * TerraBeest Generation 3 — Automated Benchmark, Holdout, Convergence & Sensitivity Runner.
 *
 * Uses the EXACT single-source-of-truth g3_physics.js and g3_scenarios.json shared with
 * terrabeest_g3_sim.html. Evaluates all 6 architectures across the 8 Core Strict Benchmarks
 * (including 60 s and 300 s 5-minute level walking) + 6 frozen independent Holdout scenarios,
 * 4-level Timestep Convergence, Parameter Sensitivity, and Full Level-Walking Energy Sankey.
 */

const fs = require('fs');
const path = require('path');
const TB = require(path.join(__dirname, 'g3_physics.js'));
const specDoc = require(path.join(__dirname, 'g3_scenarios.json'));

function evaluateRun(archName, scSpec, dt = 0.0005, paramOv = null, saveTrace = false) {
  const { world, planner } = TB.buildScenarioFromSpec(scSpec);
  const ov = Object.assign({}, scSpec.extra || {}, { cam_notch: scSpec.camNotch }, paramOv || {});
  const params = TB.presetArch(archName, ov);
  const sim = new TB.TerraBeestG3Sim(params, world, planner);

  const T = scSpec.duration;
  const N = Math.round(T / dt);
  const recStride = Math.max(1, Math.round(0.01 / dt)); // 100 Hz telemetry sampling
  const traceStride = Math.max(1, Math.round(0.20 / dt)); // 5 Hz raw trace archive if requested
  const trace = saveTrace ? [] : null;

  let sumExtGnd = 0, sumIntStrut = 0, sumHipUp = 0, sumHumDn = 0, sumL5 = 0, sumKnee = 0;
  let sumHipXY2 = 0, sumChXY2 = 0, sumHand2 = 0, sumBoot2 = 0, nEng = 0;
  let w0_60 = 0, c0_60 = 0, w60_180 = 0, c60_180 = 0, w180_300 = 0, c180_300 = 0;
  let reachViolCount = 0, maxHandGapCm = 0, maxBootGapCm = 0;
  let pkHipZ = 0, pkHipXY = 0, pkChestXY = 0, pkHand = 0, pkBoot = 0, pkPwr = 0;
  let pkLumbar = 0, pkSh = 0, pkL5 = 0, pkKnee = 0, pkYokeNm = 0, pkRoll = 0, pkPitch = 0;
  let minDZ = 0, maxDZ = 0, maxTemp = params.ambient_temp_C, maxEerr = 0, maxForceBal = 0;
  let postReleaseForce = 0, collapsed = false;

  for (let k = 0; k < N; k++) {
    const rec = (k % recStride === 0) || (k === N - 1);
    const tel = sim.step(dt, rec);
    if (!tel) continue;

    if (tel.EerrPct > maxEerr) maxEerr = tel.EerrPct;
    if (tel.forceBalErrPct > maxForceBal) maxForceBal = tel.forceBalErrPct;
    const tMax = Math.max(...tel.drumTempC);
    if (tMax > maxTemp) maxTemp = tMax;

    if (tel.engaged) {
      nEng++;
      sumExtGnd += tel.extGndSupportPct;
      sumIntStrut += tel.internalStrutPct;
      sumHipUp += tel.humanUpN;
      sumHumDn += tel.humanDnN;
      sumL5 += tel.F_L5S1_N;
      sumKnee += tel.F_knee_N;

      if (tel.t <= 60.0) { w0_60 += tel.extGndSupportPct; c0_60++; }
      else if (tel.t <= 180.0) { w60_180 += tel.extGndSupportPct; c60_180++; }
      else { w180_300 += tel.extGndSupportPct; c180_300++; }

      if (tel.reachViolation) reachViolCount++;
      if (tel.handGapCm > maxHandGapCm) maxHandGapCm = tel.handGapCm;
      if (tel.bootGapCm > maxBootGapCm) maxBootGapCm = tel.bootGapCm;

      const fhx = Math.hypot(tel.Fhip[0], tel.Fhip[1]);
      const fcx = Math.hypot(tel.Fchest[0], tel.Fchest[1]);
      const fh0 = TB.norm3(tel.Fhand[0]), fh1 = TB.norm3(tel.Fhand[1]);
      const fb0 = TB.norm3(tel.Fboot[0]), fb1 = TB.norm3(tel.Fboot[1]);
      sumHipXY2 += fhx * fhx; sumChXY2 += fcx * fcx;
      sumHand2 += 0.5 * (fh0 * fh0 + fh1 * fh1); sumBoot2 += 0.5 * (fb0 * fb0 + fb1 * fb1);

      if (Math.abs(tel.Fhip[2]) > pkHipZ) pkHipZ = Math.abs(tel.Fhip[2]);
      if (fhx > pkHipXY) pkHipXY = fhx;
      if (fcx > pkChestXY) pkChestXY = fcx;
      if (Math.max(fh0, fh1) > pkHand) pkHand = Math.max(fh0, fh1);
      if (Math.max(fb0, fb1) > pkBoot) pkBoot = Math.max(fb0, fb1);
      if (Math.abs(tel.pwr.total) > pkPwr) pkPwr = Math.abs(tel.pwr.total);
      if (tel.tauLumbar > pkLumbar) pkLumbar = tel.tauLumbar;
      if (tel.tauShPeak > pkSh) pkSh = tel.tauShPeak;
      if (tel.F_L5S1_N > pkL5) pkL5 = tel.F_L5S1_N;
      if (tel.F_knee_N > pkKnee) pkKnee = tel.F_knee_N;
      if (tel.pkYokeNm > pkYokeNm) pkYokeNm = tel.pkYokeNm;
      if (Math.abs(tel.roll) > pkRoll) pkRoll = Math.abs(tel.roll);
      if (Math.abs(tel.pitch) > pkPitch) pkPitch = Math.abs(tel.pitch);
      if (tel.deltaZ < minDZ) minDZ = tel.deltaZ;
      if (tel.deltaZ > maxDZ) maxDZ = tel.deltaZ;
      if (Math.abs(tel.roll) > 0.78 || Math.abs(tel.pitch) > 0.78 || tel.deltaZ < -0.16) collapsed = true;
    } else if (scSpec.isEject && tel.t > (params.release_time + 0.05)) {
      const fPost = TB.norm3(tel.Fhip) + TB.norm3(tel.Fchest);
      if (fPost > postReleaseForce) postReleaseForce = fPost;
    }

    if (saveTrace && (k % traceStride === 0)) {
      trace.push({
        t: +tel.t.toFixed(2), extGndPct: +tel.extGndSupportPct.toFixed(1),
        hipFzN: +tel.Fhip[2].toFixed(1), lumbarNm: +tel.tauLumbar.toFixed(1),
        L5N: +tel.F_L5S1_N.toFixed(0), pwrW: +tel.pwr.total.toFixed(1),
        tempC: +tMax.toFixed(1), EerrPct: +tel.EerrPct.toFixed(2),
      });
    }
  }

  const st = sim.st;
  const engT = scSpec.isEject ? Math.min(T, params.release_time) : T;
  const meanExtGndPct = nEng > 0 ? sumExtGnd / nEng : 0;
  const meanIntStrutPct = nEng > 0 ? sumIntStrut / nEng : 0;
  const reachViolPct = nEng > 0 ? (100 * reachViolCount / nEng) : 0;
  const invWposW = (st.W_torso_pos + st.W_torso_rot_pos + st.W_pos.bootL + st.W_pos.bootR + st.W_pos.handL + st.W_pos.handR) / engT;
  const invWnegW = (st.W_torso_neg + st.W_torso_rot_neg + st.W_neg.bootL + st.W_neg.bootR + st.W_neg.handL + st.W_neg.handR) / engT;
  const routeDistM = st.gaitS;
  const routeCompleted = routeDistM >= (scSpec.minRouteDistM || 0);

  // Evaluate against exact tier thresholds from g3_scenarios.json
  const tierLim = specDoc.thresholds[scSpec.tier] || specDoc.thresholds.strenuous;
  const minGndBar = scSpec.minExtGndPct !== undefined ? scSpec.minExtGndPct : tierLim.minExtGndPct;
  const fails = [];
  if (collapsed) fails.push('COLLAPSE');
  if (!routeCompleted) fails.push(`ROUTE(${routeDistM.toFixed(1)}<${scSpec.minRouteDistM}m)`);
  if (reachViolPct > tierLim.maxReachViolPct) fails.push(`REACH_VIOL(${reachViolPct.toFixed(1)}%)`);
  if (st.forceWhileDetached > tierLim.maxForceDetached) fails.push(`DETACH_FORCE(${st.forceWhileDetached})`);
  if (maxHandGapCm > tierLim.maxHandGapCm) fails.push(`HAND_GAP(${maxHandGapCm.toFixed(1)}cm)`);
  if (maxBootGapCm > tierLim.maxBootGapCm) fails.push(`BOOT_GAP(${maxBootGapCm.toFixed(1)}cm)`);
  if (st.collStrutObs > tierLim.maxCollObs) fails.push(`OBS_COLL(${st.collStrutObs})`);
  if (st.collStrutHuman > tierLim.maxCollHuman) fails.push(`HUMAN_COLL(${st.collStrutHuman})`);
  if (st.collArmPod > 0) fails.push(`ARM_POD_COLL(${st.collArmPod})`);
  if (meanExtGndPct < minGndBar) fails.push(`LOW_EXT_GND(${meanExtGndPct.toFixed(1)}%<${minGndBar}%)`);
  if (pkHipZ > tierLim.maxPkHipZN && !scSpec.isEject) fails.push(`PK_HIPZ(${pkHipZ.toFixed(0)}N)`);
  if (pkLumbar > tierLim.maxLumbarNm) fails.push(`LUMBAR(${pkLumbar.toFixed(0)}Nm)`);
  if (pkSh > tierLim.maxShoulderNm) fails.push(`SHOULDER(${pkSh.toFixed(0)}Nm)`);
  if (invWposW > tierLim.maxInvWposW) fails.push(`HIGH_W+(${invWposW.toFixed(1)}W>${tierLim.maxInvWposW}W)`);
  if (pkPwr > tierLim.maxPkPowerW) fails.push(`PK_PWR(${pkPwr.toFixed(0)}W)`);
  if (maxTemp > tierLim.maxDrumTempC) fails.push(`THERMAL(${maxTemp.toFixed(0)}C)`);
  if (maxEerr > tierLim.maxEerrPct && !scSpec.isEject) fails.push(`E_ERR(${maxEerr.toFixed(2)}%)`);
  if (maxForceBal > tierLim.maxForceBalPct && !scSpec.isEject) fails.push(`FBAL(${maxForceBal.toFixed(2)}%)`);
  if (scSpec.isEject && postReleaseForce > (tierLim.maxPostEjectForceN || 1.0)) fails.push(`EJECT_FAIL(${postReleaseForce.toFixed(1)}N)`);

  const summary = {
    arch: archName, scenario: scSpec.id, split: scSpec.split, tier: scSpec.tier,
    dryMassKg: +sim.dryMass.toFixed(3), passed: fails.length === 0, fails,
    routeDistM: +routeDistM.toFixed(2), routeCompleted,
    meanExtGndPct: +meanExtGndPct.toFixed(1), meanIntStrutPct: +meanIntStrutPct.toFixed(1),
    win0_60: c0_60 ? +(w0_60 / c0_60).toFixed(1) : null,
    win60_180: c60_180 ? +(w60_180 / c60_180).toFixed(1) : null,
    win180_300: c180_300 ? +(w180_300 / c180_300).toFixed(1) : null,
    reachViolPct: +reachViolPct.toFixed(2), forceWhileDetached: st.forceWhileDetached,
    detachEvents: st.detachEvents, maxHandGapCm: +maxHandGapCm.toFixed(2), maxBootGapCm: +maxBootGapCm.toFixed(2),
    meanHipUpN: +(sumHipUp / Math.max(1, nEng)).toFixed(1), meanHumDnN: +(sumHumDn / Math.max(1, nEng)).toFixed(1),
    pkHipZ: +pkHipZ.toFixed(1), pkHipXY: +pkHipXY.toFixed(1), pkChestXY: +pkChestXY.toFixed(1),
    rmsHipXY: +(nEng ? Math.sqrt(sumHipXY2 / nEng) : 0).toFixed(1),
    rmsChestXY: +(nEng ? Math.sqrt(sumChXY2 / nEng) : 0).toFixed(1),
    rmsHand: +(nEng ? Math.sqrt(sumHand2 / nEng) : 0).toFixed(1),
    rmsBoot: +(nEng ? Math.sqrt(sumBoot2 / nEng) : 0).toFixed(1),
    pkLumbarNm: +pkLumbar.toFixed(1), pkShoulderNm: +pkSh.toFixed(1),
    meanL5S1N: +(sumL5 / Math.max(1, nEng)).toFixed(0), pkL5S1N: +pkL5.toFixed(0),
    meanKneeN: +(sumKnee / Math.max(1, nEng)).toFixed(0), pkKneeN: +pkKnee.toFixed(0),
    pkYokeNm: +pkYokeNm.toFixed(1),
    invWposW: +invWposW.toFixed(1), invWnegW: +invWnegW.toFixed(1), netWorkW: +(st.W_total / engT).toFixed(1),
    pkPowerW: +pkPwr.toFixed(1),
    workByInterfaceW: {
      torsoTransPos: +(st.W_torso_pos / engT).toFixed(1), torsoTransNeg: +(st.W_torso_neg / engT).toFixed(1),
      torsoRotPos: +(st.W_torso_rot_pos / engT).toFixed(1), torsoRotNeg: +(st.W_torso_rot_neg / engT).toFixed(1),
      bootPos: +((st.W_pos.bootL + st.W_pos.bootR) / engT).toFixed(1), bootNeg: +((st.W_neg.bootL + st.W_neg.bootR) / engT).toFixed(1),
      handPos: +((st.W_pos.handL + st.W_pos.handR) / engT).toFixed(1), handNeg: +((st.W_neg.handL + st.W_neg.handR) / engT).toFixed(1),
    },
    energySinksW: {
      clutchSlip: +(st.E_slip / engT).toFixed(2), impact: +(st.E_impact / engT).toFixed(2),
      mechDamp: +(st.E_mech_damp / engT).toFixed(2), groundFric: +(st.E_gnd_fric / engT).toFixed(2),
      sheaveHyst: +(st.E_hyst / engT).toFixed(2), camFric: +(st.E_cam_fric / engT).toFixed(2),
      pneuSeal: +(st.E_pneu_seal / engT).toFixed(2),
      regenTransferred: +(st.E_regen_transferred / engT).toFixed(2),
      limbAccelKE: +(st.E_limb_ke_pos / engT).toFixed(2),
      elasticPeakJ: +st.E_elastic_peak.toFixed(2),
    },
    pkRollDeg: +(pkRoll * 180 / Math.PI).toFixed(1), pkPitchDeg: +(pkPitch * 180 / Math.PI).toFixed(1),
    minDZcm: +(minDZ * 100).toFixed(1), maxDZcm: +(maxDZ * 100).toFixed(1),
    maxTempC: +maxTemp.toFixed(1),
    collObs: st.collStrutObs, collHuman: st.collStrutHuman, collArmPod: st.collArmPod,
    maxEerrPct: +maxEerr.toFixed(2), maxForceBalPct: +maxForceBal.toFixed(3),
  };
  return { summary, trace };
}

function runConvergence(scLevel, scUp10) {
  const dts = [0.001, 0.0005, 0.00025, 0.000125];
  const sL = Object.assign({}, scLevel, { duration: 10.0, id: 'CONV_Level10s' });
  const sU = Object.assign({}, scUp10, { duration: 10.0, id: 'CONV_Up10s' });
  return dts.map(dt => {
    const rL = evaluateRun('G3_RegenDist', sL, dt).summary;
    const rU = evaluateRun('G3_RegenDist', sU, dt).summary;
    return {
      dt_ms: +(dt * 1000).toFixed(3),
      level_extGnd: rL.meanExtGndPct, level_Wpos: rL.invWposW, level_L5: rL.meanL5S1N, level_Eerr: rL.maxEerrPct, level_Fbal: rL.maxForceBalPct,
      up10_extGnd: rU.meanExtGndPct, up10_Wpos: rU.invWposW, up10_L5: rU.meanL5S1N, up10_Eerr: rU.maxEerrPct, up10_Fbal: rU.maxForceBalPct,
    };
  });
}

function runSensitivity(scLevel) {
  const sL = Object.assign({}, scLevel, { duration: 15.0, id: 'SENS_Level15s' });
  const cases = [
    { name: 'Nominal (25 kg, dry mu=0.16)', ov: {} },
    { name: 'Payload 15 kg (-40%)', ov: { payload_mass: 15.0 } },
    { name: 'Payload 35 kg (+40%)', ov: { payload_mass: 35.0 } },
    { name: 'Wet Capstan (mu_s=0.115)', ov: { capstan_mu_s: 0.115, capstan_mu_k: 0.097 } },
    { name: 'High Stiffness (+20%)', ov: { k_series: 81600, regen_k: 16800 } },
    { name: 'Low Stiffness (-20%)', ov: { k_series: 54400, regen_k: 11200 } },
    { name: 'High Sheave Hyst (5%)', ov: { sheave_hysteresis: 0.05 } },
    { name: 'CoM Shift +3 cm Aft (0.06 m)', ov: { pack_com_aft_offset: 0.060 } },
  ];
  return cases.map(c => {
    const r = evaluateRun('G3_RegenDist', sL, 0.0005, c.ov).summary;
    return {
      case: c.name, extGndPct: r.meanExtGndPct, invWposW: r.invWposW, invWnegW: r.invWnegW,
      meanL5N: r.meanL5S1N, pkLumbarNm: r.pkLumbarNm, reachViolPct: r.reachViolPct,
      collTot: r.collObs + r.collHuman + r.collArmPod, EerrPct: r.maxEerrPct,
    };
  });
}

function main() {
  const t0 = Date.now();
  const scenarios = specDoc.scenarios;
  const archs = ['G2_Audit', 'G3_P1_Rear', 'G3_P2_Float', 'G3_P3_Dist', 'G3_RegenDist', 'G3_P5_Pneu'];

  console.log('======================================================================================');
  console.log(' TERRABEEST GENERATION 3 — STRICT PHYSICAL VALIDITY & EFFICIENCY BENCHMARK SUITE');
  console.log('======================================================================================');

  const matrix = {};
  const rawTraces = {};
  const summaryByArch = {};

  for (const arch of archs) {
    matrix[arch] = [];
    rawTraces[arch] = {};
    let corePass = 0, coreTot = 0, holdPass = 0, holdTot = 0;
    let sumExt = 0, sumWpos = 0, sumL5 = 0, totColl = 0, maxE = 0, maxFB = 0;

    console.log(`\n--- Architecture: ${arch} ---`);
    for (const sc of scenarios) {
      // Run full 300 s (5-minute!) endurance on G3_RegenDist & G2_Audit; 60 s equivalent for intermediate ablations? No — run ALL 14 scenarios cleanly!
      const saveTr = (arch === 'G3_RegenDist' || arch === 'G2_Audit');
      const { summary: r, trace } = evaluateRun(arch, sc, 0.0005, null, saveTr);
      matrix[arch].push(r);
      if (saveTr) rawTraces[arch][sc.id] = trace;
      if (sc.split === 'core') { coreTot++; if (r.passed) corePass++; } else { holdTot++; if (r.passed) holdPass++; }
      sumExt += r.meanExtGndPct; sumWpos += r.invWposW; sumL5 += r.meanL5S1N;
      totColl += r.collObs + r.collHuman + r.collArmPod;
      if (r.maxEerrPct > maxE) maxE = r.maxEerrPct;
      if (r.maxForceBalPct > maxFB) maxFB = r.maxForceBalPct;

      const win = sc.id === 'CORE_02_Level5min' ? ` [0-1m:${r.win0_60}% 1-3m:${r.win60_180}% 3-5m:${r.win180_300}%]` : '';
      const tag = r.passed ? 'PASS' : `FAIL [${r.fails.join(', ')}]`;
      console.log(`  ${sc.id.padEnd(23)} | ext=${String(r.meanExtGndPct).padStart(5)}%${win} | W+=${String(r.invWposW).padStart(5)}W W-=${String(r.invWnegW).padStart(5)}W | L5=${String(r.meanL5S1N).padStart(4)}N lum=${String(r.pkLumbarNm).padStart(4)}Nm | rch=${r.reachViolPct}% gap=${r.maxHandGapCm}/${r.maxBootGapCm}cm | E=${r.maxEerrPct}% FB=${r.maxForceBalPct}% | ${tag}`);
    }
    const level60 = matrix[arch].find(x => x.scenario === 'CORE_01_Level60s');
    summaryByArch[arch] = {
      dryMassKg: matrix[arch][0].dryMassKg,
      corePass, coreTot, holdPass, holdTot, totalPass: corePass + holdPass, totalScenarios: coreTot + holdTot,
      level60_extGndPct: level60.meanExtGndPct, level60_invWposW: level60.invWposW,
      level60_invWnegW: level60.invWnegW, level60_meanL5N: level60.meanL5S1N,
      meanExtGndAll: +(sumExt / scenarios.length).toFixed(1),
      meanInvWposAll: +(sumWpos / scenarios.length).toFixed(1),
      meanL5All: +(sumL5 / scenarios.length).toFixed(0),
      totalCollisions: totColl, maxEerrPct: +maxE.toFixed(2), maxForceBalPct: +maxFB.toFixed(3),
    };
  }

  console.log('\n======================================================================================');
  console.log(' GENERATION 3 ARCHITECTURE SUMMARY SCORECARD');
  console.log('======================================================================================');
  for (const arch of archs) {
    const s = summaryByArch[arch];
    console.log(`${arch.padEnd(13)} | dry=${s.dryMassKg.toFixed(2)}kg | Core=${s.corePass}/${s.coreTot} Hold=${s.holdPass}/${s.holdTot} (${s.totalPass}/${s.totalScenarios}) | Lvl60: ext=${s.level60_extGndPct}% W+=${s.level60_invWposW}W L5=${s.level60_meanL5N}N | maxE=${s.maxEerrPct}% FB=${s.maxForceBalPct}%`);
  }

  console.log('\n--- Running 4-Level Timestep Convergence (G3_RegenDist) ---');
  const convergence = runConvergence(scenarios[0], scenarios[3]);
  for (const c of convergence) {
    console.log(`  dt=${String(c.dt_ms).padStart(5)}ms | Level: ext=${c.level_extGnd}% W+=${c.level_Wpos}W E=${c.level_Eerr}% FB=${c.level_Fbal}% | Up10: ext=${c.up10_extGnd}% W+=${c.up10_Wpos}W E=${c.up10_Eerr}%`);
  }

  console.log('\n--- Running Parameter Sensitivity Sweep (G3_RegenDist) ---');
  const sensitivity = runSensitivity(scenarios[0]);
  for (const s of sensitivity) {
    console.log(`  ${s.case.padEnd(32)} | ext=${s.extGndPct}% W+=${s.invWposW}W L5=${s.meanL5N}N lum=${s.pkLumbarNm}Nm coll=${s.collTot} E=${s.EerrPct}%`);
  }

  const runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  const summaryOut = {
    version: '3.0.0', generatedAt: new Date().toISOString(), runtimeSec,
    summaryByArch, matrix, convergence, sensitivity,
  };
  fs.writeFileSync(path.join(__dirname, 'g3_results_summary.json'), JSON.stringify(summaryOut, null, 2));
  fs.writeFileSync(path.join(__dirname, 'g3_results_raw.json'), JSON.stringify({ generatedAt: summaryOut.generatedAt, rawTraces }, null, 2));
  console.log(`\nSaved g3_results_summary.json and g3_results_raw.json in ${runtimeSec}s.`);
}

if (require.main === module) main();
module.exports = { evaluateRun, runConvergence, runSensitivity };
