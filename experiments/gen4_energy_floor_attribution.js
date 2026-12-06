#!/usr/bin/env node
'use strict';

/**
 * TerraBeest Generation 4 Research — Causal Energy-Floor Attribution & Passive Concept Screen.
 *
 * Strictly read-only against g3_physics.js, g3_scenarios.json, and archived verification data.
 * Decomposes Gen 3.1 (G3_RegenDist, 4.180 kg) positive and negative mechanical work on
 * CORE_01_Level60s (38.8 W) and HOLD_04_Heavy35kg (48.4 W) by:
 *   1. Interface (hip, chest, yaw/roll, bootL+R, handL+R),
 *   2. Gait phase (swing vs stance),
 *   3. Axis (fore-aft x, lateral y, vertical z for torso), and
 *   4. Physical dissipation sink vs recirculating negative-to-positive work (W-).
 *
 * Then screens isolated passive Generation 4 mechanical levers across Core & Holdout scenarios
 * and computes estimated whole-body metabolic impact via tools/metabolic_estimator.js.
 */

const fs = require('node:fs');
const path = require('node:path');
const TB = require(path.join(__dirname, '..', 'g3_physics.js'));
const { evaluateRun } = require(path.join(__dirname, '..', 'g3_runner.js'));
const { estimateScenario } = require(path.join(__dirname, '..', 'tools', 'metabolic_estimator.js'));

const specDoc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'g3_scenarios.json'), 'utf8'));
const scById = Object.fromEntries(specDoc.scenarios.map(s => [s.id, s]));

function decomposeScenario(scId, durationOverride = null, paramOv = {}, dt = 0.0005) {
  const sc = JSON.parse(JSON.stringify(scById[scId]));
  if (durationOverride !== null) sc.duration = durationOverride;
  const { world, planner } = TB.buildScenarioFromSpec(sc);
  const ov = Object.assign({}, sc.extra || {}, { cam_notch: sc.camNotch }, paramOv);
  const params = TB.presetArch('G3_RegenDist', ov);
  const sim = new TB.TerraBeestG3Sim(params, world, planner);

  // Intercept planner.command cleanly without mutating physics
  let curCmd = null;
  const origCmd = planner.command.bind(planner);
  planner.command = (...args) => {
    curCmd = origCmd(...args);
    return curCmd;
  };

  const T = sc.duration;
  const N = Math.round(T / dt);
  const acc = {
    bootSwingPos: 0, bootSwingNeg: 0, bootStancePos: 0, bootStanceNeg: 0,
    handSwingPos: 0, handSwingNeg: 0, handStancePos: 0, handStanceNeg: 0,
    hipXPos: 0, hipXNeg: 0, hipYPos: 0, hipYNeg: 0, hipZPos: 0, hipZNeg: 0,
    chestXPos: 0, chestXNeg: 0, chestYPos: 0, chestYNeg: 0, chestZPos: 0, chestZNeg: 0,
    torsoRotPos: 0, torsoRotNeg: 0,
  };

  let prevSt = { p: sim.st.p.slice(), v: sim.st.v.slice(), w: sim.st.w.slice(), cVel: sim.st.cVel.map(v => v.slice()) };

  for (let k = 0; k < N; k++) {
    const vOld = sim.st.v.slice();
    const wOld = sim.st.w.slice();
    const cvOld = sim.st.cVel.map(v => v.slice());
    const tel = sim.step(dt, true);
    if (!tel || !tel.engaged || !curCmd) continue;

    const vm = TB.scale3(TB.add3(vOld, sim.st.v), 0.5);
    const wm = TB.scale3(TB.add3(wOld, sim.st.w), 0.5);
    const hipR = TB.sub3(tel.hipPos, tel.p);
    const chR = TB.sub3(tel.chestFramePos, tel.p);
    const vHip = TB.add3(vm, TB.cross3(wm, hipR));
    const vCh = TB.add3(vm, TB.cross3(wm, chR));

    const addSigned = (pk, nk, pwr) => { if (pwr >= 0) acc[pk] += pwr * dt; else acc[nk] += (-pwr) * dt; };
    addSigned('hipXPos', 'hipXNeg', tel.Fhip[0] * vHip[0]);
    addSigned('hipYPos', 'hipYNeg', tel.Fhip[1] * vHip[1]);
    addSigned('hipZPos', 'hipZNeg', tel.Fhip[2] * vHip[2]);
    addSigned('chestXPos', 'chestXNeg', tel.Fchest[0] * vCh[0]);
    addSigned('chestYPos', 'chestYNeg', tel.Fchest[1] * vCh[1]);
    addSigned('chestZPos', 'chestZNeg', tel.Fchest[2] * vCh[2]);
    addSigned('torsoRotPos', 'torsoRotNeg', tel.pwr.torsoRot);

    for (let i = 0; i < 2; i++) {
      const vbm = TB.scale3(TB.add3(cvOld[i], sim.st.cVel[i]), 0.5);
      const pb = TB.dot3(tel.Fboot[i], vbm);
      if (curCmd.inSwing[i]) addSigned('bootSwingPos', 'bootSwingNeg', pb);
      else addSigned('bootStancePos', 'bootStanceNeg', pb);
    }
    for (let pi = 0; pi < 2; pi++) {
      const i = pi + 2;
      const vTipMid = TB.scale3(TB.add3(cvOld[i], sim.st.cVel[i]), 0.5);
      const aPosI = tel.aPos[i];
      const vGimMid = TB.add3(vm, TB.cross3(wm, TB.sub3(aPosI, tel.p)));
      const u = TB.scale3(TB.sub3(aPosI, tel.cPos[i]), 1 / Math.max(1e-6, tel.strutL[i]));
      const fg = TB.clamp(params.pole_grip_dist / tel.strutL[i], 0.15, 0.65);
      const fh = tel.Fhand[pi];
      const fhAx = TB.dot3(fh, u);
      const fhLat = TB.sub3(fh, TB.scale3(u, fhAx));
      const fTip = TB.add3(TB.scale3(u, fhAx), TB.scale3(fhLat, fg));
      const fGim = TB.scale3(fhLat, 1 - fg);
      const ph = TB.dot3(fTip, vTipMid) + TB.dot3(fGim, vGimMid);
      if (curCmd.inSwing[i]) addSigned('handSwingPos', 'handSwingNeg', ph);
      else addSigned('handStancePos', 'handStanceNeg', ph);
    }
    prevSt = { p: tel.p };
  }

  const st = sim.st;
  const Wpos = (st.W_torso_pos + st.W_torso_rot_pos + st.W_pos.bootL + st.W_pos.bootR + st.W_pos.handL + st.W_pos.handR) / T;
  const Wneg = (st.W_torso_neg + st.W_torso_rot_neg + st.W_neg.bootL + st.W_neg.bootR + st.W_neg.handL + st.W_neg.handR) / T;
  const toW = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, +(v / T).toFixed(2)]));
  return {
    scenario: scId,
    durationS: T,
    WposW: +Wpos.toFixed(2),
    WnegW: +Wneg.toFixed(2),
    NetW: +(Wpos - Wneg).toFixed(2),
    recirculatingFloorGapW: +Wneg.toFixed(2),
    exactInterfaceW: {
      torsoTransPos: +(st.W_torso_pos / T).toFixed(2),
      torsoTransNeg: +(st.W_torso_neg / T).toFixed(2),
      torsoRotPos: +(st.W_torso_rot_pos / T).toFixed(2),
      torsoRotNeg: +(st.W_torso_rot_neg / T).toFixed(2),
      bootPos: +((st.W_pos.bootL + st.W_pos.bootR) / T).toFixed(2),
      bootNeg: +((st.W_neg.bootL + st.W_neg.bootR) / T).toFixed(2),
      handPos: +((st.W_pos.handL + st.W_pos.handR) / T).toFixed(2),
      handNeg: +((st.W_neg.handL + st.W_neg.handR) / T).toFixed(2),
    },
    phaseAndAxisW: toW(acc),
    dissipationSinksW: {
      impact: +(st.E_impact / T).toFixed(2),
      mechDamp: +(st.E_mech_damp / T).toFixed(2),
      clutchSlip: +(st.E_slip / T).toFixed(2),
      sheaveHyst: +(st.E_hyst / T).toFixed(2),
      gndFric: +(st.E_gnd_fric / T).toFixed(2),
      camFric: +(st.E_cam_fric / T).toFixed(2),
      totalDiss: +((st.E_impact + st.E_mech_damp + st.E_slip + st.E_hyst + st.E_gnd_fric + st.E_cam_fric) / T).toFixed(2),
    },
  };
}

function evalLever(label, paramOv) {
  const scLvl = Object.assign({}, scById.CORE_01_Level60s, { duration: 20.0, minRouteDistM: 18.5 });
  const rLvl = evaluateRun('G3_RegenDist', scLvl, 0.0005, paramOv).summary;
  const rH4 = evaluateRun('G3_RegenDist', scById.HOLD_04_Heavy35kg, 0.0005, paramOv).summary;
  const rH5 = evaluateRun('G3_RegenDist', scById.HOLD_05_Light12kgBrisk, 0.0005, paramOv).summary;
  const rDn = evaluateRun('G3_RegenDist', scById.CORE_05_Downhill20, 0.0005, paramOv).summary;
  const rUp = evaluateRun('G3_RegenDist', scById.CORE_04_Uphill10, 0.0005, paramOv).summary;
  const rLog = evaluateRun('G3_RegenDist', scById.CORE_07_Log45cm, 0.0005, paramOv).summary;

  const metLvl = estimateScenario(rLvl, scLvl);
  const metH4 = estimateScenario(rH4, scById.HOLD_04_Heavy35kg);

  return {
    label,
    lvl_Wpos: rLvl.invWposW,
    lvl_Wneg: rLvl.invWnegW,
    lvl_Net: rLvl.netWorkW,
    lvl_ext: rLvl.meanExtGndPct,
    lvl_L5: rLvl.meanL5S1N,
    lvl_metGapW: metLvl.tbVsConvPackW,
    h4_Wpos: rH4.invWposW,
    h4_metGapW: metH4.tbVsConvPackW,
    h5_Wpos: rH5.invWposW,
    all6Pass: rLvl.passed && rH4.passed && rH5.passed && rDn.passed && rUp.passed && rLog.passed,
    fails: [
      !rLvl.passed ? `LVL:${rLvl.fails.join('|')}` : null,
      !rH4.passed ? `H4:${rH4.fails.join('|')}` : null,
      !rH5.passed ? `H5:${rH5.fails.join('|')}` : null,
      !rDn.passed ? `DN:${rDn.fails.join('|')}` : null,
      !rUp.passed ? `UP:${rUp.fails.join('|')}` : null,
      !rLog.passed ? `LOG:${rLog.fails.join('|')}` : null,
    ].filter(Boolean),
  };
}

function main() {
  const jsonOnly = process.argv.includes('--json');

  const decompLvl = decomposeScenario('CORE_01_Level60s', 20.0);
  const decompH4 = decomposeScenario('HOLD_04_Heavy35kg', 20.0);

  const probes = [
    ['0. Gen 3.1 Baseline (4.18 kg)', {}],
    ['G4-1a. Softer Heel Pad (ground_k=12k, c=25)', { ground_k: 12000, ground_c: 25 }],
    ['G4-1b. Low-Loss Heel Pad (ground_k=22k, c=15)', { ground_c: 15 }],
    ['G4-2a. Softer R1 Rocker (regen_k=7500, c=3)', { regen_k: 7500, regen_c: 3.0 }],
    ['G4-2b. Stiffer R1 Rocker (regen_k=15000, c=3)', { regen_k: 15000, regen_c: 3.0 }],
    ['G4-3.  Wider Fore-Aft Torso Glide (hip_free_x=0.08, k=80)', { hip_free_x: 0.080, hip_k_x_soft: 80.0, hip_c_x_soft: 2.5, chest_free_xy: 0.040, chest_k_soft: 60.0 }],
    ['G4-4a. Compliant Boot/Hand Swing Guidance (k=420/320)', { boot_k_xy: 420.0, boot_c_xy: 7.0, hand_swing_k: 320.0, hand_swing_c: 6.5 }],
    ['G4-4b. Lower Pilot Release Thresholds (boot=4N, pole=1.5N)', { boot_lift_thresh: 4.0, boot_lift_span: 4.0, pole_lift_thresh: 1.5, pole_lift_span: 2.0 }],
    ['G4-5.  Low-Loss Ceramic/Coil Cartridge (c_ser=8, hyst=0.012)', { c_series: 8.0, sheave_hysteresis: 0.012 }],
    ['G4-6.  Zero-Aft Symmetrized CoM (pack_com_aft=0.00m)', { pack_com_aft_offset: 0.000 }],
    ['G4-7.  Pole Pendulum Hairspring (k=1.8, c=0.12) [Control]', { use_pole_pend_spring: true, k_pole_pend: 1.8, c_pole_pend: 0.12 }],
    ['G4-8a. Winning Passive Combo (G4-1b + G4-2a + G4-4b)', {
      ground_c: 15.0, regen_k: 7500.0, regen_c: 3.0,
      boot_lift_thresh: 4.0, boot_lift_span: 4.0, pole_lift_thresh: 1.5, pole_lift_span: 2.0,
    }],
    ['G4-8b. Winning Passive Combo + Mild CoM Trim (aft=0.015m)', {
      ground_c: 15.0, regen_k: 7500.0, regen_c: 3.0,
      boot_lift_thresh: 4.0, boot_lift_span: 4.0, pole_lift_thresh: 1.5, pole_lift_span: 2.0,
      pack_com_aft_offset: 0.015,
    }],
  ];

  const screen = probes.map(([lbl, ov]) => evalLever(lbl, ov));

  // Verify best passive candidate across all 14 scenarios + multi-timestep convergence (0.500 -> 0.125 ms)
  const bestOv = probes[probes.length - 1][1];
  const full14 = specDoc.scenarios.map(sc => {
    const r = evaluateRun('G3_RegenDist', sc, 0.0005, bestOv).summary;
    return { id: sc.id, ext: r.meanExtGndPct, Wpos: r.invWposW, Wneg: r.invWnegW, L5: r.meanL5S1N, coll: r.collObs + r.collHuman + r.collArmPod, Eerr: r.maxEerrPct, passed: r.passed, fails: r.fails };
  });
  const dtCheck = [];
  for (const sid of ['CORE_01_Level60s', 'CORE_05_Downhill20', 'HOLD_04_Heavy35kg', 'HOLD_05_Light12kgBrisk']) {
    for (const dt of [0.0005, 0.00025, 0.000125]) {
      const sc = JSON.parse(JSON.stringify(scById[sid]));
      if (sid === 'CORE_01_Level60s') { sc.duration = 15.0; sc.minRouteDistM = 14.0; }
      const r = evaluateRun('G3_RegenDist', sc, dt, bestOv).summary;
      dtCheck.push({ scenario: sid, dtMs: +(dt * 1000).toFixed(3), ext: r.meanExtGndPct, Wpos: r.invWposW, Wneg: r.invWnegW, L5: r.meanL5S1N, coll: r.collObs + r.collHuman + r.collArmPod, Eerr: r.maxEerrPct, passed: r.passed });
    }
  }

  const out = {
    runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
    decompositions: { CORE_01_Level60s: decompLvl, HOLD_04_Heavy35kg: decompH4 },
    conceptScreen: screen,
    bestCandidate14Scenarios: full14,
    bestCandidateDtCheck: dtCheck,
  };

  if (jsonOnly) {
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  console.log('=== TerraBeest Gen 4 Research — Causal Energy-Floor Attribution (Gen 3.1 Baseline) ===');
  console.log(`Runtime: Node ${out.runtime.node}, V8 ${out.runtime.v8}, ${out.runtime.platform}/${out.runtime.arch}\n`);

  for (const d of [decompLvl, decompH4]) {
    console.log(`[${d.scenario} (${d.durationS}s)] W+=${d.WposW}W | W-=${d.WnegW}W | Net=${d.NetW}W | Sinks=${d.dissipationSinksW.totalDiss}W`);
    console.log(`  Interfaces (W): torsoTrans=+${d.exactInterfaceW.torsoTransPos}/-${d.exactInterfaceW.torsoTransNeg}, torsoRot=+${d.exactInterfaceW.torsoRotPos}/-${d.exactInterfaceW.torsoRotNeg}, boot=+${d.exactInterfaceW.bootPos}/-${d.exactInterfaceW.bootNeg}, hand=+${d.exactInterfaceW.handPos}/-${d.exactInterfaceW.handNeg}`);
    const p = d.phaseAndAxisW;
    console.log(`  Phase/Axis (W): bootSwing=+${p.bootSwingPos}/-${p.bootSwingNeg}, bootStance=+${p.bootStancePos}/-${p.bootStanceNeg}, handSwing=+${p.handSwingPos}/-${p.handSwingNeg}, handStance=+${p.handStancePos}/-${p.handStanceNeg}`);
    console.log(`                  hip(x/y/z)=+${p.hipXPos}/${p.hipYPos}/${p.hipZPos} (-${p.hipXNeg}/${p.hipYNeg}/${p.hipZNeg}), chest(x/y/z)=+${p.chestXPos}/${p.chestYPos}/${p.chestZPos} (-${p.chestXNeg}/${p.chestYNeg}/${p.chestZNeg})`);
    console.log(`  Sinks (W):      impact=${d.dissipationSinksW.impact}, mechDamp=${d.dissipationSinksW.mechDamp}, slip=${d.dissipationSinksW.clutchSlip}, hyst=${d.dissipationSinksW.sheaveHyst}, gndFric=${d.dissipationSinksW.gndFric}, cam=${d.dissipationSinksW.camFric}\n`);
  }

  console.log('=== Isolated & Combined Passive Gen 4 Concept Screen (6-Scenario Cross-Audit) ===');
  console.log('Concept                                                    | Lvl W+/W- (Net) | Ext% | L5  | MetGap | H4 W+ (Gap) | H5 W+ | 6-Scen');
  console.log('-'.repeat(134));
  for (const s of screen) {
    console.log(
      `${s.label.padEnd(58)} | ${String(s.lvl_Wpos).padStart(4)}/${String(s.lvl_Wneg).padStart(4)} (${String(s.lvl_Net).padStart(4)}) | ` +
      `${String(s.lvl_ext).padStart(4)} | ${String(s.lvl_L5).padStart(3)} | ${(s.lvl_metGapW >= 0 ? '+' : '') + s.lvl_metGapW.toFixed(1).padStart(5)}W | ` +
      `${String(s.h4_Wpos).padStart(4)} (${(s.h4_metGapW >= 0 ? '+' : '') + s.h4_metGapW.toFixed(1).padStart(5)}) | ` +
      `${String(s.h5_Wpos).padStart(5)} | ${s.all6Pass ? 'PASS' : 'FAIL ' + s.fails.join(',')}`
    );
  }

  console.log('\n=== Best Passive Candidate (G4-8b) Full 14-Scenario Check (Incl. 300s Endurance) ===');
  const nPass14 = full14.filter(r => r.passed).length;
  console.log(`  Scorecard: ${nPass14}/14 PASS`);
  for (const r of full14) {
    console.log(`  ${r.id.padEnd(24)} | ext=${String(r.ext).padStart(5)}% W+=${String(r.Wpos).padStart(5)}W W-=${String(r.Wneg).padStart(5)}W L5=${String(r.L5).padStart(4)}N coll=${r.coll} E=${r.Eerr}% | ${r.passed ? 'PASS' : 'FAIL ' + r.fails.join(',')}`);
  }

  console.log('\n=== Best Combined Concept Multi-Timestep Check (0.500 -> 0.125 ms) ===');
  for (const r of dtCheck) {
    console.log(`  ${r.scenario.padEnd(20)} dt=${r.dtMs.toFixed(3)}ms | ext=${r.ext}% W+=${r.Wpos}W W-=${r.Wneg}W L5=${r.L5}N coll=${r.coll} E=${r.Eerr}% pass=${r.passed}`);
  }
}

if (require.main === module) main();
module.exports = { decomposeScenario, evalLever };
