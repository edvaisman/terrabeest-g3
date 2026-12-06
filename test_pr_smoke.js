#!/usr/bin/env node
/**
 * TerraBeest Generation 3 — Fast Deterministic PR Smoke & Physical Validity Gate (< 20 s).
 *
 * Executed automatically in GitHub Actions CI on every Pull Request and push to main.
 * Verifies:
 * 1. Independent Python analytical output invariants (g3_analytical.json mass conservation & < 5.0 kg).
 * 2. G3_RegenDist passes all 7 fast Core Strict Benchmarks (CORE_01 shortened to 15 s + CORE_03..08 full)
 *    with 0.0% reachViolation, 0 detached forces, 0/0/0 collisions, and <= 0.5% momentum residual.
 * 3. terrabeest_g3_sim.html UI script parses cleanly and every $('id') DOM reference exists.
 */

const fs = require('fs');
const path = require('path');
const TB = require(path.join(__dirname, 'g3_physics.js'));
const { evaluateRun } = require(path.join(__dirname, 'g3_runner.js'));
const specDoc = JSON.parse(fs.readFileSync(path.join(__dirname, 'g3_scenarios.json'), 'utf8'));
const scById = Object.fromEntries(specDoc.scenarios.map(s => [s.id, s]));

function checkAnalytical() {
  const anaPath = path.join(__dirname, 'g3_analytical.json');
  const ana = JSON.parse(fs.readFileSync(anaPath, 'utf8'));
  const bom = ana.gen3_bom;
  if (!bom || bom.total_dry_mass_kg >= 5.0) {
    throw new Error(`BOM dry mass check failed: ${bom && bom.total_dry_mass_kg} kg >= 5.0 kg`);
  }
  const errG = bom.distal_inertia_derivation && bom.distal_inertia_derivation.mass_conservation_err_g;
  if (errG !== 0) {
    throw new Error(`Distal inertia mass conservation error != 0 g: ${errG}`);
  }
  // Verify exact capstan rated hold/slip parity between g3_analysis.py and g3_physics.js
  const pDry = TB.presetArch('G3_RegenDist', {});
  const wFlat = TB.createWorldFromSpec({ type: 'flat' });
  const simDry = new TB.TerraBeestG3Sim(pDry, wFlat, TB.createGaitPlanner({ type: 'straight' }, wFlat));
  const dryCap = ana.cam_yoke_capstan.capstan_envelope.find(r => r.regime === 'Dry');
  const jsHold = +(pDry.tail_spring_force * simDry.capstanGainS).toFixed(1);
  const jsSlip = +(pDry.tail_spring_force * simDry.capstanGainK).toFixed(1);
  if (!dryCap || dryCap.Vgroove_hold_N !== jsHold || dryCap.Vgroove_slip_N !== jsSlip) {
    throw new Error(`Capstan gain cap mismatch: Python=${dryCap && dryCap.Vgroove_hold_N}/${dryCap && dryCap.Vgroove_slip_N} N vs JS=${jsHold}/${jsSlip} N`);
  }
  console.log(`  [ANALYTICAL] BOM=${bom.total_dry_mass_kg} kg (<5.0 kg) | I/L^2 mass err=${errG} g | Capstan=${jsHold}/${jsSlip} N | Ti yoke SF=${ana.cam_yoke_capstan.ti_yoke_consistent.ti_yield_SF}x | PASS`);
}

function checkHtmlUi() {
  const html = fs.readFileSync(path.join(__dirname, 'terrabeest_g3_sim.html'), 'utf8');
  const scripts = [...html.matchAll(/<script(?:\s+id="([^"]+)")?(?:\s+type="([^"]+)")?>([\s\S]*?)<\/script>/g)];
  const ui = scripts.find(m => !m[1] && !m[2]);
  if (!ui) throw new Error('UI <script> block missing in terrabeest_g3_sim.html');
  new Function(ui[3]);
  const ids = [...new Set([...ui[3].matchAll(/\$\('([^']+)'\)/g)].map(m => m[1]))];
  const missing = ids.filter(id => !html.includes(`id="${id}"`));
  if (missing.length > 0) throw new Error(`Missing DOM IDs in terrabeest_g3_sim.html: ${missing.join(', ')}`);
  console.log(`  [HTML UI]    Syntax valid & all ${ids.length} DOM IDs verified | PASS`);
}

function checkCoreSmoke() {
  const ids = [
    'CORE_01_Level60s',
    'CORE_03_VarSpeed',
    'CORE_04_Uphill10',
    'CORE_05_Downhill20',
    'CORE_06_CrossSlope20',
    'CORE_07_Log45cm',
    'CORE_08_Rock45cm',
  ];
  let failures = 0;
  for (const id of ids) {
    const sc = JSON.parse(JSON.stringify(scById[id]));
    if (id === 'CORE_01_Level60s') {
      sc.duration = 15.0;
      sc.minRouteDistM = 14.0;
    }
    const { summary: r } = evaluateRun('G3_RegenDist', sc, 0.0005);
    const coll = `${r.collObs}/${r.collHuman}/${r.collArmPod}`;
    const status = r.passed ? 'PASS' : `FAIL [${r.fails.join(', ')}]`;
    console.log(
      `  [CORE SMOKE] ${id.padEnd(21)} | ext=${String(r.meanExtGndPct).padStart(5)}% W+=${String(r.invWposW).padStart(5)}W L5=${String(r.meanL5S1N).padStart(4)}N | rch=${r.reachViolPct}% detF=${r.forceWhileDetached} coll=${coll} FB=${r.maxForceBalPct}% E=${r.maxEerrPct}% | ${status}`
    );
    if (!r.passed) failures++;
  }
  if (failures > 0) {
    throw new Error(`${failures}/${ids.length} Core smoke benchmarks failed!`);
  }
}

function main() {
  const t0 = Date.now();
  console.log('=== TerraBeest Generation 3 — PR Smoke & Physical Validity Gate ===');
  checkAnalytical();
  checkHtmlUi();
  checkCoreSmoke();
  console.log(`\nPASS: All PR smoke, analytical, HTML UI & physical validity invariants passed in ${((Date.now() - t0) / 1000).toFixed(1)}s!`);
}

main();
