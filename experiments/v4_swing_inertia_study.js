#!/usr/bin/env node
'use strict';

/**
 * [Antigravity] TerraBeest v4 — AG-2 Stage-1: Lower-Inertia Swing, Take-Up Reel &
 * Reconciled Mass/Trim Causal Study (read-only).
 *
 * Uses the EXACT reconciled AG-4 BOM & I/L^2 solver inputs (3.76241 kg:
 * frame_central_mass = 3.44641, distal_boot_mass = 0.098, distal_pole_mass = 0.060,
 * mass_conservation_err_g = 0.0) from PR #33, paired with AG-3's constant-rate R1
 * stiffness (PR #32).
 *
 * Strict physical constraints honored from Codex #25/#27/#28:
 *   - Original 7.0 / 3.0 N pilot thresholds & 6.0 / 3.5 N spans preserved.
 *   - Original ground_c = 45.0 N*s/m preserved.
 *   - Original human gait controller gains (boot_k_xy, hand_swing_k, etc.) preserved.
 *   - Pre-departure physical trim rule (payload >= 30 kg || grade >= 5 deg -> 30 mm,
 *     else 10 mm); no scenario-ID overrides.
 *   - Zero mutations to g3_physics.js, g3_scenarios.json, holdouts, or manifests.
 *
 * Usage:
 *   node experiments/v4_swing_inertia_study.js [--quick] [--mc] [--json out.json]
 */

const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const TB = require(path.join(ROOT, 'g3_physics.js'));
const { evaluateRun } = require(path.join(ROOT, 'g3_runner.js'));
const { estimateScenario } = require(path.join(ROOT, 'tools', 'metabolic_estimator.js'));
const specDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'g3_scenarios.json'), 'utf8'));
const scById = Object.fromEntries(specDoc.scenarios.map((s) => [s.id, s]));

const ARCH = 'G3_RegenDist';
const DT = 0.0005;

// Exact AG-4 reconciled dry mass & I/L^2 inputs (tools/v4_mass_budget.py, 0.000 g err)
const AG4_MASS = Object.freeze({
  frame_central_mass: 3.44641,
  distal_boot_mass: 0.098,
  distal_pole_mass: 0.060,
});

// Physical pre-departure trim & Notch-1 R1 selector (no scenario-ID or verdict logic)
function buildOverrides(mode, sc) {
  const payload = (sc.extra && sc.extra.payload_mass != null) ? sc.extra.payload_mass : 25.0;
  const grade = (sc.terrain && sc.terrain.gradeDeg != null) ? sc.terrain.gradeDeg : 0.0;
  const heavyOrClimb = (payload >= 30.0 || grade >= 5.0);
  const trim10_30 = { pack_com_aft_offset: heavyOrClimb ? 0.030 : 0.010 };
  const softGlide = { hip_k_x_soft: 120.0, chest_k_soft: 70.0, hip_c_x_soft: 3.0, chest_c_soft: 3.0 };

  switch (mode) {
    case 'G3_baseline':
      return {};
    case 'AG2_mass_IL2':
      return { ...AG4_MASS };
    case 'AG2_reel_05N':
      return { takeup_reel_force: 0.5 };
    case 'AG2_trim_10_30':
      return { ...trim10_30 };
    case 'AG2_glide_soft':
      return { ...softGlide };
    case 'G4_LightSwing_11k':
      return { ...AG4_MASS, takeup_reel_force: 0.5, ...trim10_30, ...softGlide };
    case 'G4_LightSwing_9kN1': {
      const ov = { ...AG4_MASS, takeup_reel_force: 0.5, ...trim10_30, ...softGlide };
      if (sc.camNotch === 1) ov.regen_k = 9000.0;
      return ov;
    }
    default:
      throw new RangeError(`Unknown AG-2 mode: ${mode}`);
  }
}

// Read-only loaded-stance pilot episode counter (matches #27 observer rule: pilotAlpha <= 0.85, F_gnd > 15 N, locked stance)
function runWithPilotObserver(sc, ov, dt = DT) {
  const OrigSim = TB.TerraBeestG3Sim;
  let loadedBootCmd = 0, loadedBootSlip = 0, loadedBootFree = 0;
  let loadedPoleCmd = 0, loadedPoleSlip = 0, loadedPoleFree = 0;
  const prevAlpha = [1, 1, 1, 1];
  const inEp = [false, false, false, false];
  const epSlip = [false, false, false, false];
  const epFree = [false, false, false, false];

  const origStep = OrigSim.prototype.step;
  OrigSim.prototype.step = function observedStep(stepDt, rec) {
    const tel = origStep.call(this, stepDt, true);
    if (tel && tel.engaged) {
      const alphaDesc = (tel.deltaZ_cm / 100.0 > this.P.descent_deadband)
        ? Math.pow(1 - Math.min(1, Math.max(0, (tel.deltaZ_cm / 100.0 - this.P.descent_deadband) / this.P.descent_full_stroke)), this.P.descent_valve_exp || 1.0)
        : 1.0;
      for (let i = 0; i < 4; i++) {
        const a = this.st.pilotAlpha[i];
        const attached = i < 2 ? this.st.bootAttached[i] : this.st.handAttached[i - 2];
        const fz = (tel.Ftips && tel.Ftips[i]) ? tel.Ftips[i][2] : (tel.gndFz ? tel.gndFz[i] : 0);
        const stName = tel.strutState ? tel.strutState[i] : '';
        const eligible = attached && alphaDesc > 0.85 && fz > 15.0;
        if (!inEp[i] && prevAlpha[i] > 0.85 && a <= 0.85 && eligible) {
          inEp[i] = true; epSlip[i] = false; epFree[i] = false;
          if (i < 2) loadedBootCmd++; else loadedPoleCmd++;
        }
        if (inEp[i]) {
          if (a > 0.85 || !eligible) {
            inEp[i] = false;
          } else {
            if (stName === 'SLIP' && !epSlip[i]) { epSlip[i] = true; if (i < 2) loadedBootSlip++; else loadedPoleSlip++; }
            if (stName === 'FREE' && !epFree[i]) { epFree[i] = true; if (i < 2) loadedBootFree++; else loadedPoleFree++; }
          }
        }
        prevAlpha[i] = a;
      }
    }
    return rec ? tel : null;
  };
  let out;
  try {
    out = evaluateRun(ARCH, sc, dt, ov).summary;
  } finally {
    OrigSim.prototype.step = origStep;
  }
  return {
    summary: out,
    pilotObs: { loadedBootCmd, loadedBootSlip, loadedBootFree, loadedPoleCmd, loadedPoleSlip, loadedPoleFree },
  };
}

function summarize(mode, sc, dt = DT, observePilots = false) {
  const ov = buildOverrides(mode, sc);
  const t0 = Date.now();
  const { summary: r, pilotObs } = observePilots
    ? runWithPilotObserver(sc, ov, dt)
    : { summary: evaluateRun(ARCH, sc, dt, ov).summary, pilotObs: null };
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
    maxEerrPct: r.maxEerrPct, maxForceBalPct: r.maxForceBalPct,
    forceWhileDetached: r.forceWhileDetached, reachViolPct: r.reachViolPct,
    coll: [r.collObs, r.collHuman, r.collArmPod],
    workByInterfaceW: r.workByInterfaceW,
    energySinksW: r.energySinksW,
    metGapW: (met && met.tbVsConvPackW != null) ? met.tbVsConvPackW : null,
    metBreakevenWposW: (met && met.breakevenWposForConvParityW != null) ? met.breakevenWposForConvParityW : null,
    pilotObs,
    wallSec: +((Date.now() - t0) / 1000).toFixed(2),
  };
}

function runQuickMcCheck(mode, nRough = 25, nSlipPerGrade = 5) {
  // Deterministic Mulberry32 matching experiments/mc_robustness.js seed 0x54423331
  const { runCampaignA, runCampaignB } = loadMcHelpers();
  const customRun = (arch, scSpec, dt) => {
    const ov = buildOverrides(mode, scSpec);
    // Preserve any MC-drawn perturbation around the selected nominal offset/mass
    const merged = { ...ov };
    if (scSpec.extra && scSpec.extra.pack_com_aft_offset != null && ov.pack_com_aft_offset != null) {
      merged.pack_com_aft_offset = ov.pack_com_aft_offset + (scSpec.extra.pack_com_aft_offset - 0.030);
    }
    return evaluateRun(arch, scSpec, dt, merged);
  };
  const A = runCampaignA(nRough, 0x54423331, customRun);
  const B = runCampaignB([nSlipPerGrade, nSlipPerGrade, nSlipPerGrade], 0x54423331, customRun);
  return {
    mode,
    rough: { n: A.nTrials, physValid: A.physValidPassed, tierPass: A.tierPassed, zeroColl: A.zeroCollisionCount, failCounts: A.failCounts },
    slip: {
      n: B.nTrials, passed: B.passed, zeroColl: B.zeroCollisionCount,
      byProfile: Object.fromEntries(Object.entries(B.byProfile).map(([k, v]) => [k, { passed: v.passed, n: v.nTrials, zeroColl: v.zeroCollisionCount, failCounts: v.failCounts }])),
    },
  };
}

function loadMcHelpers() {
  // Read-only in-memory loader against main's mc_robustness.js (zero file edits; supports customRun injection)
  let src = fs.readFileSync(path.join(ROOT, 'experiments', 'mc_robustness.js'), 'utf8').replace(/^#![^\n]*\n/, '');
  src = src
    .replace('if (require.main === module) main();', '')
    .replace('function runCampaignA(nTrials, seed) {', 'function runCampaignA(nTrials, seed, run = evaluateRun) {')
    .replace('function runCampaignB(counts, seed) {', 'function runCampaignB(counts, seed, run = evaluateRun) {')
    .replaceAll("evaluateRun('G3_RegenDist', scSpec, 0.0005)", "run('G3_RegenDist', scSpec, 0.0005)");
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__dirname', '__filename',
    src + '\nmodule.exports = { runCampaignA, runCampaignB };');
  fn(require, mod, mod.exports, path.join(ROOT, 'experiments'), path.join(ROOT, 'experiments', 'mc_robustness.js'));
  return mod.exports;
}

function main() {
  const args = process.argv.slice(2);
  const QUICK = args.includes('--quick');
  const RUN_MC = args.includes('--mc');
  const jsonIdx = args.indexOf('--json');
  const JSON_OUT = jsonIdx >= 0 ? args[jsonIdx + 1] : null;

  // Part A: Isolated single-factor screen (6 key scenarios)
  const isoIds = ['CORE_01_Level60s', 'HOLD_04_Heavy35kg', 'CORE_04_Uphill10', 'CORE_05_Downhill20', 'CORE_07_Log45cm', 'HOLD_05_Light12kgBrisk'];
  const isoModes = ['G3_baseline', 'AG2_mass_IL2', 'AG2_reel_05N', 'AG2_trim_10_30', 'AG2_glide_soft', 'G4_LightSwing_11k', 'G4_LightSwing_9kN1'];
  const isolation = [];
  for (const m of isoModes) {
    for (const id of isoIds) {
      const sc = JSON.parse(JSON.stringify(scById[id]));
      if (QUICK && id === 'CORE_01_Level60s') sc.duration = 20.0;
      const row = summarize(m, sc, DT, false);
      isolation.push(row);
      process.stderr.write(`[ISO] ${m.padEnd(20)} ${id.padEnd(23)} W+=${String(row.invWposW).padStart(5)} ext=${String(row.meanExtGndPct).padStart(5)}% L5=${row.meanL5S1N} ${row.passed ? 'PASS' : 'FAIL ' + row.fails.join(',')} (${row.wallSec}s)\n`);
    }
  }

  // Part B: Full 14-scenario scorecard for G4_LightSwing_11k and G4_LightSwing_9kN1 (unless --quick)
  const full14 = [];
  if (!QUICK) {
    for (const m of ['G4_LightSwing_11k', 'G4_LightSwing_9kN1']) {
      for (const sc of specDoc.scenarios) {
        const row = summarize(m, sc, DT, true);
        full14.push(row);
        process.stderr.write(`[14]  ${m.padEnd(20)} ${sc.id.padEnd(23)} W+=${String(row.invWposW).padStart(5)} ext=${String(row.meanExtGndPct).padStart(5)}% L5=${row.meanL5S1N} coll=${row.coll.join('/')} ${row.passed ? 'PASS' : 'FAIL ' + row.fails.join(',')} (${row.wallSec}s)\n`);
      }
    }
  }

  // Part C: 3-timestep convergence on G4_LightSwing_11k (0.500 / 0.250 / 0.125 ms)
  const convergence = [];
  if (!QUICK) {
    for (const id of ['CORE_01_Level60s', 'CORE_04_Uphill10', 'CORE_05_Downhill20', 'HOLD_04_Heavy35kg']) {
      for (const dt of [0.0005, 0.00025, 0.000125]) {
        const sc = JSON.parse(JSON.stringify(scById[id]));
        if (id === 'CORE_01_Level60s') sc.duration = 15.0;
        const row = summarize('G4_LightSwing_11k', sc, dt, false);
        convergence.push(row);
        process.stderr.write(`[DT]  ${id.padEnd(20)} dt=${(dt * 1000).toFixed(3)}ms W+=${row.invWposW} ext=${row.meanExtGndPct}% Eerr=${row.maxEerrPct}% coll=${row.coll.join('/')} (${row.wallSec}s)\n`);
      }
    }
  }

  // Part D: Optional paired MC rough/slip check (requires PR #27 optional runner or mc_robustness)
  let mc = null;
  if (RUN_MC) {
    mc = [runQuickMcCheck('G3_baseline', 20, 5), runQuickMcCheck('G4_LightSwing_11k', 20, 5)];
  }

  const out = {
    study: 'AG-2 lower-inertia swing, take-up reel & reconciled mass/trim study (Stage-1, read-only)',
    runtime: { node: process.version, v8: process.versions.v8, platform: `${process.platform}/${process.arch}` },
    baseCommit: 'ed17f19', arch: ARCH, dt: DT, quick: QUICK,
    ag4MassInputs: AG4_MASS,
    preservedDefaults: { boot_lift_thresh: 7.0, pole_lift_thresh: 3.0, ground_c: 45.0, boot_k_xy: 950.0, hand_swing_k: 560.0 },
    isolation, full14, convergence, mc,
  };
  const txt = JSON.stringify(out, null, 2);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, txt + '\n'); else process.stdout.write(txt + '\n');
}

if (require.main === module) main();
module.exports = { AG4_MASS, buildOverrides, summarize, runQuickMcCheck };
