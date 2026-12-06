#!/usr/bin/env node
/**
 * TerraBeest Generation 3 — 6-Step Cumulative Energy-Reduction Waterfall Script.
 *
 * Independently reproduces g3_waterfall.json, isolating the I/L^2 distributed-tube inertia
 * modeling correction (Step 1) from every genuine Gen 3 mechanical innovation (Steps 2-6)
 * across 20 s of steady-state level walking at dt = 0.5 ms.
 */

const fs = require('fs');
const path = require('path');
const { evaluateRun } = require(path.join(__dirname, 'g3_runner.js'));
const scData = JSON.parse(fs.readFileSync(path.join(__dirname, 'g3_scenarios.json'), 'utf8'));

function main() {
  const scLvl = JSON.parse(JSON.stringify(scData.scenarios.find(s => s.id === 'CORE_01_Level60s')));
  scLvl.duration = 20.0;
  scLvl.minRouteDistM = 18.0;
  const scG2 = JSON.parse(JSON.stringify(scLvl));
  scG2.hiker.poleFwd = 0.14;

  const steps = [
    ['0. Gen 2 Baseline (lumped 0.20/0.265, pFwd=0.14)', 'G2_Audit', scG2, { frame_central_mass: 3.48, distal_boot_mass: 0.20, distal_pole_mass: 0.265 }],
    ['1. + Exact Distributed-Tube I/L^2 Inertia',        'G2_Audit', scG2, {}],
    ['2. + Symmetric Pole & Hip Sweep (pFwd=0.04)',      'G2_Audit', scLvl, {}],
    ['3. + Self-Gated Notch 1 + Low-Loss Cartridges',    'G2_Audit', scLvl, { cam_self_gate_level: true, c_series: 18, sheave_hysteresis: 0.025, ground_c: 45 }],
    ['4. + Smart Variable-Compliance + Free Grip',       'G3_P2_Float', scLvl, {}],
    ['5. + Distributed Pelvic-Saddle Hybrid (R0)',       'G3_P3_Dist', scLvl, {}],
    ['6. + R1 Cross-Coupled Rocker Regen (Gen 3.0)',     'G3_RegenDist', scLvl, { frame_central_mass: 4.04, distal_boot_mass: 0.115, distal_pole_mass: 0.105, boot_pivot_y: 0.240, pole_grip_dist: 0.33 }],
    ['7. + Tapered CFRP & 0.36m Grip (Gen 3.1 4.18kg)',  'G3_RegenDist', scLvl, {}],
  ];

  const wf = [];
  for (const [label, arch, sc, ov] of steps) {
    const { summary: r } = evaluateRun(arch, sc, 0.0005, ov);
    const s = r.energySinksW, w = r.workByInterfaceW;
    wf.push({
      label, ext: r.meanExtGndPct, Wpos: r.invWposW, Wneg: r.invWnegW, Net: r.netWorkW,
      L5: r.meanL5S1N, lum: r.pkLumbarNm,
      T: w.torsoTransPos, R: w.torsoRotPos, B: w.bootPos, H: w.handPos,
      slip: s.clutchSlip, damp: s.mechDamp, imp: s.impact,
      fric: s.groundFric, hyst: s.sheaveHyst, cam: s.camFric,
      regen: s.regenTransferred, Eerr: r.maxEerrPct,
    });
    console.log(
      `${label.padEnd(48)} | ext=${String(r.meanExtGndPct).padStart(5)}% W+=${String(r.invWposW).padStart(5)}W Net=${String(r.netWorkW).padStart(5)}W | slp=${String(s.clutchSlip).padStart(5)} dmp=${String(s.mechDamp).padStart(5)} imp=${String(s.impact).padStart(5)} reg=${String(s.regenTransferred).padStart(5)} L5=${r.meanL5S1N}`
    );
  }
  const outPath = path.join(__dirname, 'g3_waterfall.json');
  fs.writeFileSync(outPath, JSON.stringify(wf, null, 2));
  console.log(`\nSaved ${outPath}.`);
}

if (require.main === module) main();
