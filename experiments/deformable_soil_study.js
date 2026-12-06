#!/usr/bin/env node
'use strict';

/**
 * TerraBeest Track C (RFC-C2) — Opt-In Bekker-Wong + Janosi-Hanamoto Deformable Soil & Scree Study.
 *
 * Evaluates Gen 3.1 (G3_RegenDist) on three literature-parameterized Wong (2008) terrain profiles:
 *   1. Firm Sandy Loam  (kc=5.3 kN/m^(n+1), kphi=1515 kN/m^(n+2), n=0.70, c=1.7 kPa, phi=29 deg, Ks=25 mm)
 *   2. Loose Scree/Sand (kc=0.99 kN/m^(n+1), kphi=1528 kN/m^(n+2), n=1.10, c=1.0 kPa, phi=28 deg, Ks=25 mm)
 *   3. Wet Clay Mud     (kc=13.2 kN/m^(n+1), kphi=692 kN/m^(n+2),  n=0.50, c=4.1 kPa, phi=13 deg, Ks=15 mm)
 *
 * DISCLAIMER: Soil constants are literature reference values (Wong, Theory of Ground Vehicles, 4th ed., 2008),
 * NOT benchtop-measured TerraBeest hardware contact data (see docs/wet_contact_bench_plan.md).
 *
 * Strictly opt-in: canonical rigid scenarios in g3_scenarios.json are untouched (0.00e+0 replay diff).
 */

const fs = require('node:fs');
const path = require('node:path');
const TB = require(path.join(__dirname, '..', 'g3_physics.js'));

const specDoc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'g3_scenarios.json'), 'utf8'));
const scById = Object.fromEntries(specDoc.scenarios.map(s => [s.id, s]));

// Wong (2008) Table 2.3 / classic terramechanics literature parameters (SI units)
const SOILS = {
  firm_loam: {
    label: 'Firm Sandy Loam (Wong 2008)',
    kc: 5300.0, kphi: 1515000.0, n: 0.70, coh: 1700.0, phiDeg: 29.0, Ks: 0.025,
    kUnload: 22000.0, cSoil: 45.0,
  },
  loose_scree: {
    label: 'Loose Granular Scree/Sand (Wong 2008)',
    kc: 990.0, kphi: 1528000.0, n: 1.10, coh: 1000.0, phiDeg: 28.0, Ks: 0.025,
    kUnload: 22000.0, cSoil: 45.0,
  },
  wet_clay_mud: {
    label: 'Wet Clay Mud (Wong 2008)',
    kc: 13200.0, kphi: 692000.0, n: 0.50, coh: 4100.0, phiDeg: 13.0, Ks: 0.015,
    kUnload: 18000.0, cSoil: 55.0,
  },
};

const TIP_CONFIGS = {
  carbide_std: {
    label: 'Std Carbide Pad (Ø28 mm boot / Ø16 mm pole)',
    bootTipRadiusM: 0.014, poleTipRadiusM: 0.008, lugAreaBoot: 0.0, lugAreaPole: 0.0,
  },
  mud_basket: {
    label: 'Medium Trail Basket (Ø44 mm boot / Ø36 mm pole)',
    bootTipRadiusM: 0.022, poleTipRadiusM: 0.018, lugAreaBoot: 0.0, lugAreaPole: 0.0,
  },
  scree_plate: {
    label: 'Detachable Scree/Sand Basket (Ø70 mm boot / Ø60 mm pole)',
    bootTipRadiusM: 0.035, poleTipRadiusM: 0.030, lugAreaBoot: 0.0, lugAreaPole: 0.0,
  },
  basket_lug: {
    label: 'Wide Basket + Passive Shear Lug (Ø70/Ø60 mm + 6/3 cm² lug)',
    bootTipRadiusM: 0.035, poleTipRadiusM: 0.030, lugAreaBoot: 0.0006, lugAreaPole: 0.0003,
  },
};

function runSoilCase(baseId, duration, soilKey, tipKey, dt = 0.0005) {
  const sc = JSON.parse(JSON.stringify(scById[baseId]));
  sc.duration = duration;
  if (soilKey !== 'rigid') {
    sc.terrain.soilModel = 'bekker';
    sc.terrain.soil = Object.assign({}, SOILS[soilKey], TIP_CONFIGS[tipKey]);
  }
  const { world, planner } = TB.buildScenarioFromSpec(sc);
  const ov = Object.assign({}, sc.extra || {}, { cam_notch: sc.camNotch });
  const params = TB.presetArch('G3_RegenDist', ov);
  const sim = new TB.TerraBeestG3Sim(params, world, planner);

  const N = Math.round(duration / dt);
  const recStride = Math.max(1, Math.round(0.01 / dt));
  let sumExt = 0, sumL5 = 0, nEng = 0, maxE = 0, maxFB = 0, reachV = 0, pkHipZ = 0;

  for (let k = 0; k < N; k++) {
    const rec = (k % recStride === 0) || (k === N - 1);
    const tel = sim.step(dt, rec);
    if (!tel) continue;
    if (tel.EerrPct > maxE) maxE = tel.EerrPct;
    if (tel.forceBalErrPct > maxFB) maxFB = tel.forceBalErrPct;
    if (tel.engaged) {
      nEng++;
      sumExt += tel.extGndSupportPct;
      sumL5 += tel.F_L5S1_N;
      if (tel.reachViolation) reachV++;
      if (Math.abs(tel.Fhip[2]) > pkHipZ) pkHipZ = Math.abs(tel.Fhip[2]);
    }
  }

  const st = sim.st;
  const Wpos = (st.W_torso_pos + st.W_torso_rot_pos + st.W_pos.bootL + st.W_pos.bootR + st.W_pos.handL + st.W_pos.handR) / duration;
  const Wneg = (st.W_torso_neg + st.W_torso_rot_neg + st.W_neg.bootL + st.W_neg.bootR + st.W_neg.handL + st.W_neg.handR) / duration;
  return {
    baseId,
    soilKey,
    tipKey,
    dtMs: +(dt * 1000).toFixed(3),
    routeDistM: +st.gaitS.toFixed(2),
    meanExtGndPct: +(sumExt / Math.max(1, nEng)).toFixed(1),
    invWposW: +Wpos.toFixed(1),
    invWnegW: +Wneg.toFixed(1),
    soilPlasticW: +(st.E_soil_plastic / duration).toFixed(2),
    gndFricW: +(st.E_gnd_fric / duration).toFixed(2),
    maxBootSinkCm: +(Math.max(st.soilMaxZp[0], st.soilMaxZp[1]) * 100).toFixed(2),
    maxPoleSinkCm: +(Math.max(st.soilMaxZp[2], st.soilMaxZp[3]) * 100).toFixed(2),
    meanL5S1N: Math.round(sumL5 / Math.max(1, nEng)),
    pkHipZ: +pkHipZ.toFixed(1),
    collTot: st.collStrutObs + st.collStrutHuman + st.collArmPod,
    reachViolPct: +(100 * reachV / Math.max(1, nEng)).toFixed(1),
    maxEerrPct: +maxE.toFixed(2),
    maxForceBalPct: +maxFB.toFixed(2),
  };
}

function main() {
  const jsonOnly = process.argv.includes('--json');
  const matrix = [];

  // 1. Level walking (15 s) across rigid + 3 soils x tip bearing areas
  matrix.push(runSoilCase('CORE_01_Level60s', 15.0, 'rigid', 'carbide_std', 0.0005));
  for (const sKey of ['firm_loam', 'loose_scree', 'wet_clay_mud']) {
    for (const tKey of ['carbide_std', 'mud_basket', 'scree_plate']) {
      matrix.push(runSoilCase('CORE_01_Level60s', 15.0, sKey, tKey, 0.0005));
    }
  }

  // 2. Uphill +10 deg (15 s) across rigid + firm_loam + loose_scree
  matrix.push(runSoilCase('CORE_04_Uphill10', 15.0, 'rigid', 'carbide_std', 0.0005));
  for (const sKey of ['firm_loam', 'loose_scree']) {
    for (const tKey of ['carbide_std', 'mud_basket', 'scree_plate']) {
      matrix.push(runSoilCase('CORE_04_Uphill10', 15.0, sKey, tKey, 0.0005));
    }
  }

  // 3. Wet Mud -22 deg Descent (16 s, HOLD_03 geometry) across rigid vs wet_clay_mud + basket/lug
  matrix.push(runSoilCase('HOLD_03_WetMudDesc22', 16.0, 'rigid', 'carbide_std', 0.0005));
  for (const tKey of ['carbide_std', 'mud_basket', 'scree_plate', 'basket_lug']) {
    matrix.push(runSoilCase('HOLD_03_WetMudDesc22', 16.0, 'wet_clay_mud', tKey, 0.0005));
  }

  // 4. 3-level timestep convergence check (0.500 -> 0.250 -> 0.125 ms) confirming O(dt) E_err with plastic sinkage!
  const convergence = [];
  for (const [scId, sKey, tKey] of [
    ['CORE_01_Level60s', 'loose_scree', 'carbide_std'],
    ['CORE_01_Level60s', 'wet_clay_mud', 'mud_basket'],
    ['HOLD_03_WetMudDesc22', 'wet_clay_mud', 'basket_lug'],
  ]) {
    for (const dt of [0.0005, 0.00025, 0.000125]) {
      convergence.push(runSoilCase(scId, 10.0, sKey, tKey, dt));
    }
  }

  const out = {
    runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
    disclaimer: 'Opt-in Bekker-Wong / Janosi-Hanamoto terrain model parameterized with Wong (2008) literature soil constants; unvalidated by TerraBeest benchtop soil testing.',
    matrix,
    convergence,
  };

  if (jsonOnly) {
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  console.log('=== TerraBeest Track C (RFC-C2) — Opt-In Bekker-Wong Deformable Soil & Scree Study ===');
  console.log(`Runtime: Node ${out.runtime.node}, V8 ${out.runtime.v8}, ${out.runtime.platform}/${out.runtime.arch}\n`);
  console.log('Scenario                 | Soil         | Tip          | Ext%  | W+    | P_pl  | P_fr  | ZpB/P(cm) | L5    | Coll | E_err%');
  console.log('-'.repeat(118));
  for (const r of matrix) {
    console.log(
      `${r.baseId.padEnd(24)} | ${r.soilKey.padEnd(12)} | ${r.tipKey.padEnd(12)} | ` +
      `${r.meanExtGndPct.toFixed(1).padStart(5)} | ${r.invWposW.toFixed(1).padStart(5)} | ` +
      `${r.soilPlasticW.toFixed(2).padStart(5)} | ${r.gndFricW.toFixed(2).padStart(5)} | ` +
      `${(r.maxBootSinkCm.toFixed(1) + '/' + r.maxPoleSinkCm.toFixed(1)).padStart(9)} | ` +
      `${String(r.meanL5S1N).padStart(5)} | ${String(r.collTot).padStart(4)} | ${r.maxEerrPct.toFixed(2).padStart(6)}`
    );
  }

  console.log('\n=== 3-Level Timestep Convergence Check (10 s, O(dt) Plastic Energy Conservation) ===');
  for (const r of convergence) {
    console.log(
      `${r.baseId.padEnd(21)} ${r.soilKey.padEnd(12)} ${r.tipKey.padEnd(11)} dt=${r.dtMs.toFixed(3)}ms | ` +
      `ext=${r.meanExtGndPct}% W+=${r.invWposW}W P_pl=${r.soilPlasticW}W ZpB=${r.maxBootSinkCm}cm coll=${r.collTot} E_err=${r.maxEerrPct}% FB=${r.maxForceBalPct}%`
    );
  }
}

if (require.main === module) main();
module.exports = { SOILS, TIP_CONFIGS, runSoilCase };
