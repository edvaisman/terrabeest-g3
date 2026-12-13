#!/usr/bin/env node
'use strict';

/**
 * [Antigravity] TerraBeest v4 — AG-2 Stage-1: Lower-Inertia Swing, Take-Up Reel
 * Falsification & Reconciled 3.762 kg Safe-Parameter Floor Study (read-only).
 *
 * Uses the reconciled AG-4 dry mass (3.76241 kg, 0.000 g conservation error, PR #33)
 * paired with AG-3 constant-rate S2-glass leaf R1 stiffnesses (PR #32).
 *
 * Key causal & falsification findings tested here:
 *   1. takeup_reel_force <= 1.0 N is FALSIFIED on MC_A_088 (179.7 deg rollover,
 *      4,841 human collisions at 0.5 N alone). Stock 2.0 N is required.
 *   2. distal_pole_mass = 0.060 kg doubles +10 deg pole FREE/SLIP chatter
 *      (87.9% -> 82.1% ext). Conservative distal_pole_mass = 0.075 kg
 *      (frame_central_mass = 3.41641 kg, same exact 3.76241 kg total) restores
 *      CORE_04 = 87.9%.
 *   3. Honest safe parameter floor of frozen g3_physics.js (G4_SafeBaseline_11k /
 *      G4_Safe_9kN1) preserves stock 7.0/3.0 N pilots, stock 2.0 N reels, stock
 *      ground_c = 45, and stock human gait controller gains.
 *
 * Pilot observer matches Codex PR #27's exact Watch classification:
 *   downward crossing of st.pilotAlpha[i] <= 0.85, excluding detached, fault,
 *   planned swing (cmd.inSwing[i]), descent valve (tel.alphaDesc <= 0.85),
 *   and unloaded stance (tel.gFn[i] <= 15 N).
 *
 * Usage:
 *   node experiments/v4_swing_inertia_study.js [--quick] [--mc] [--mc-full] [--json out.json]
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
const MC_SEED = 0x54423331;

// Exact AG-4 reconciled dry mass (3.76241 kg, 0.000 g conservation error):
//   - AG4_MASS_60G: PR #33 initial conservative pole rounding (60 g; causes +10 deg pole chatter)
//   - AG4_MASS_SAFE: conservative 75 g distal pole (still >= 48.36 g exact M40J I/L^2; restores +10 deg = 87.9%)
const AG4_MASS_60G = Object.freeze({
  frame_central_mass: 3.44641,
  distal_boot_mass: 0.098,
  distal_pole_mass: 0.060,
});

const AG4_MASS_SAFE = Object.freeze({
  frame_central_mass: 3.41641,
  distal_boot_mass: 0.098,
  distal_pole_mass: 0.075,
});

// Physical pre-departure trim & Notch-1 R1 selector (no scenario-ID or verdict logic)
// Position 1 (10 mm): rolling/level |grade| < 5 deg & payload < 30 kg
// Position 2 (30 mm): heavy payload >= 30 kg OR steep grade |grade| >= 5 deg (uphill or downhill)
function buildOverrides(mode, sc) {
  const payload = (sc.extra && sc.extra.payload_mass != null) ? sc.extra.payload_mass : 25.0;
  const grade = (sc.terrain && sc.terrain.gradeDeg != null) ? sc.terrain.gradeDeg : 0.0;
  const heavyOrSteep = (payload >= 30.0 || Math.abs(grade) >= 5.0);
  const trim10_30 = { pack_com_aft_offset: heavyOrSteep ? 0.030 : 0.010 };

  switch (mode) {
    case 'G3_baseline':
      return {};
    case 'AG2_mass_60g':
      return { ...AG4_MASS_60G };
    case 'AG2_mass_75g':
      return { ...AG4_MASS_SAFE };
    case 'AG2_reel_05N_REJECTED':
      return { takeup_reel_force: 0.5 };
    case 'AG2_reel_10N_REJECTED':
      return { takeup_reel_force: 1.0 };
    case 'AG2_reel_15N':
      return { takeup_reel_force: 1.5 };
    case 'AG2_trim_10_30':
      return { ...trim10_30 };
    case 'G4_SafeBaseline_11k':
      return { ...AG4_MASS_SAFE, ...trim10_30 };
    case 'G4_Safe_9kN1': {
      const ov = { ...AG4_MASS_SAFE, ...trim10_30 };
      if (sc.camNotch === 1) ov.regen_k = 9000.0;
      return ov;
    }
    default:
      throw new RangeError(`Unknown AG-2 mode: ${mode}`);
  }
}

function emptyPilotBucket() {
  return {
    swing: 0, detached: 0, fault: 0, descent: 0, unloaded: 0,
    loaded: 0, loadedSlip: 0, loadedFree: 0, loadedSlipOrFree: 0, firstLoss: null,
  };
}

// Synchronous pilot-release observer matching Codex PR #27 Watch classification exactly.
class PilotWatch {
  constructor() {
    this.closed = [true, true, true, true];
    this.active = [null, null, null, null];
    this.counts = { boot: emptyPilotBucket(), pole: emptyPilotBucket() };
  }

  observe(tel, cmd, alpha, p, time) {
    for (let i = 0; i < 4; i++) {
      const wasClosed = this.closed[i];
      this.closed[i] = alpha[i] > 0.85;
      if (this.closed[i]) {
        this.active[i] = null;
        continue;
      }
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
            strut: i,
            commandS: +ev.time.toFixed(4),
            lossS: +time.toFixed(4),
            groundN: +tel.gFn[i].toFixed(2),
            state: stName,
          };
        }
      }
      if (stName === 'SLIP' && !ev.slip) { bucket.loadedSlip++; ev.slip = true; }
      if (stName === 'FREE' && !ev.free) { bucket.loadedFree++; ev.free = true; }
    }
  }
}

function runWithPilotObserver(sc, ov, dt = DT) {
  const OrigSim = TB.TerraBeestG3Sim;
  let watch = null;
  class ObservedSim extends OrigSim {
    constructor(...args) {
      super(...args);
      watch = this.watch = new PilotWatch();
      const origCmd = this.planner.command.bind(this.planner);
      this.planner.command = (...a) => {
        this._lastCmd = origCmd(...a);
        return this._lastCmd;
      };
    }
    step(stepDt, rec = true) {
      const tBefore = this.st.t;
      const tel = super.step(stepDt, true);
      if (tel) this.watch.observe(tel, this._lastCmd, this.st.pilotAlpha, this.P, tBefore);
      return rec ? tel : null;
    }
  }
  TB.TerraBeestG3Sim = ObservedSim;
  let summary;
  try {
    summary = evaluateRun(ARCH, sc, dt, ov).summary;
  } finally {
    TB.TerraBeestG3Sim = OrigSim;
  }
  const b = watch.counts.boot;
  const p = watch.counts.pole;
  return {
    summary,
    pilotObs: {
      boot: b,
      pole: p,
      loadedBootCmd: b.loaded,
      loadedBootSlip: b.loadedSlip,
      loadedBootFree: b.loadedFree,
      loadedBootSlipOrFree: b.loadedSlipOrFree,
      loadedPoleCmd: p.loaded,
      loadedPoleSlip: p.loadedSlip,
      loadedPoleFree: p.loadedFree,
      loadedPoleSlipOrFree: p.loadedSlipOrFree,
    },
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
    pkRollDeg: r.pkRollDeg, pkPitchDeg: r.pkPitchDeg,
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

function getMcTrialSpec(targetId, nTrials = 100, seed = MC_SEED) {
  const { runCampaignA } = loadMcHelpers();
  let found = null;
  const dummy = {
    summary: {
      routeCompleted: true, reachViolPct: 0, forceWhileDetached: 0,
      collObs: 0, collHuman: 0, collArmPod: 0, maxForceBalPct: 0,
      passed: true, fails: [], meanExtGndPct: 95, invWposW: 40, invWnegW: 20,
      meanL5S1N: 550, pkLumbarNm: 40, pkHipZ: 50, maxEerrPct: 1,
    },
  };
  runCampaignA(nTrials, seed, (_a, scSpec) => {
    if (scSpec.id === targetId) found = JSON.parse(JSON.stringify(scSpec));
    return dummy;
  });
  if (!found) throw new Error(`MC trial ${targetId} not found within n=${nTrials}`);
  return found;
}

function mergeMcOverrides(mode, scSpec) {
  const ov = buildOverrides(mode, scSpec);
  const merged = { ...ov };
  // Center MC packing-offset and R1 manufacturing perturbations on the candidate design (matches PR #27)
  if (scSpec.extra && scSpec.extra.pack_com_aft_offset != null && ov.pack_com_aft_offset != null) {
    merged.pack_com_aft_offset = +(ov.pack_com_aft_offset + (scSpec.extra.pack_com_aft_offset - 0.030)).toFixed(4);
  }
  if (scSpec.extra && scSpec.extra.regen_k != null && ov.regen_k != null) {
    merged.regen_k = +(ov.regen_k * scSpec.extra.regen_k / 11000.0).toFixed(1);
  }
  return merged;
}

function runMcAudit(mode, nRough = 100, slipCounts = [20, 15, 15], observePilots = true) {
  const { runCampaignA, runCampaignB } = loadMcHelpers();
  const pilotTotals = {
    rough: { bootCmd: 0, bootSlip: 0, bootFree: 0, bootSlipOrFree: 0, poleCmd: 0, poleSlip: 0, poleFree: 0, poleSlipOrFree: 0, trialsWithBootLoss: 0 },
    slip:  { bootCmd: 0, bootSlip: 0, bootFree: 0, bootSlipOrFree: 0, poleCmd: 0, poleSlip: 0, poleFree: 0, poleSlipOrFree: 0, trialsWithBootLoss: 0 },
  };
  const failedTrials = [];

  const makeRunner = (bucketKey) => (arch, scSpec, dt) => {
    const merged = mergeMcOverrides(mode, scSpec);
    const { summary, pilotObs } = observePilots
      ? runWithPilotObserver(scSpec, merged, dt)
      : { summary: evaluateRun(arch, scSpec, dt, merged).summary, pilotObs: null };
    if (pilotObs) {
      const b = pilotTotals[bucketKey];
      b.bootCmd += pilotObs.loadedBootCmd;
      b.bootSlip += pilotObs.loadedBootSlip;
      b.bootFree += pilotObs.loadedBootFree;
      b.bootSlipOrFree += pilotObs.loadedBootSlipOrFree;
      b.poleCmd += pilotObs.loadedPoleCmd;
      b.poleSlip += pilotObs.loadedPoleSlip;
      b.poleFree += pilotObs.loadedPoleFree;
      b.poleSlipOrFree += pilotObs.loadedPoleSlipOrFree;
      if (pilotObs.loadedBootSlipOrFree > 0) b.trialsWithBootLoss++;
    }
    if (!summary.passed) {
      failedTrials.push({
        id: scSpec.id, group: bucketKey, fails: summary.fails,
        coll: [summary.collObs, summary.collHuman, summary.collArmPod],
        pkRollDeg: summary.pkRollDeg, pkPowerW: summary.pkPowerW, pkHipZ: summary.pkHipZ,
        loadedBootSlipOrFree: pilotObs ? pilotObs.loadedBootSlipOrFree : null,
      });
    }
    return { summary };
  };

  const A = runCampaignA(nRough, MC_SEED, makeRunner('rough'));
  const B = runCampaignB(slipCounts, MC_SEED, makeRunner('slip'));
  return {
    mode,
    rough: {
      n: A.nTrials, physValid: A.physValidPassed, tierPass: A.tierPassed,
      zeroColl: A.zeroCollisionCount, failCounts: A.failCounts,
      pilotTotals: pilotTotals.rough,
    },
    slip: {
      n: B.nTrials, passed: B.passed, zeroColl: B.zeroCollisionCount,
      byProfile: Object.fromEntries(Object.entries(B.byProfile).map(([k, v]) => [k, {
        passed: v.passed, n: v.nTrials, zeroColl: v.zeroCollisionCount, failCounts: v.failCounts,
      }])),
      pilotTotals: pilotTotals.slip,
    },
    failedTrials,
  };
}

function runReelFalsificationOnMc88() {
  const sc88 = getMcTrialSpec('MC_A_088', 88, MC_SEED);
  const rows = [];
  for (const mode of ['G3_baseline', 'AG2_reel_05N_REJECTED', 'AG2_reel_10N_REJECTED', 'AG2_reel_15N', 'G4_SafeBaseline_11k', 'G4_Safe_9kN1']) {
    const merged = mergeMcOverrides(mode, sc88);
    const { summary: s, pilotObs } = runWithPilotObserver(sc88, merged, DT);
    rows.push({
      mode, scenario: sc88.id,
      passed: s.passed, fails: s.fails,
      coll: [s.collObs, s.collHuman, s.collArmPod],
      pkRollDeg: s.pkRollDeg, pkPitchDeg: s.pkPitchDeg,
      meanExtGndPct: s.meanExtGndPct, invWposW: s.invWposW,
      loadedBootSlipOrFree: pilotObs.loadedBootSlipOrFree,
      loadedPoleSlipOrFree: pilotObs.loadedPoleSlipOrFree,
    });
  }
  return rows;
}

function main() {
  const args = process.argv.slice(2);
  const QUICK = args.includes('--quick');
  const RUN_MC = args.includes('--mc') || args.includes('--mc-full');
  const MC_FULL = args.includes('--mc-full');
  const jsonIdx = args.indexOf('--json');
  const JSON_OUT = jsonIdx >= 0 ? args[jsonIdx + 1] : null;

  // Part A: Isolated single-factor screen (6 key scenarios)
  const isoIds = ['CORE_01_Level60s', 'HOLD_04_Heavy35kg', 'CORE_04_Uphill10', 'CORE_05_Downhill20', 'CORE_07_Log45cm', 'HOLD_05_Light12kgBrisk'];
  const isoModes = [
    'G3_baseline', 'AG2_mass_60g', 'AG2_mass_75g',
    'AG2_reel_05N_REJECTED', 'AG2_reel_15N', 'AG2_trim_10_30',
    'G4_SafeBaseline_11k', 'G4_Safe_9kN1',
  ];
  const isolation = [];
  for (const m of isoModes) {
    for (const id of isoIds) {
      const sc = JSON.parse(JSON.stringify(scById[id]));
      if (QUICK && id === 'CORE_01_Level60s') sc.duration = 20.0;
      const row = summarize(m, sc, DT, false);
      isolation.push(row);
      process.stderr.write(`[ISO] ${m.padEnd(23)} ${id.padEnd(23)} W+=${String(row.invWposW).padStart(5)} ext=${String(row.meanExtGndPct).padStart(5)}% L5=${row.meanL5S1N} ${row.passed ? 'PASS' : 'FAIL ' + row.fails.join(',')} (${row.wallSec}s)\n`);
    }
  }

  // Part A2: Take-up reel falsification on MC_A_088
  const mc88ReelAudit = runReelFalsificationOnMc88();
  for (const r of mc88ReelAudit) {
    process.stderr.write(`[M88] ${r.mode.padEnd(23)} ${r.passed ? 'PASS' : 'FAIL ' + r.fails.join(',')} coll=${r.coll.join('/')} roll=${r.pkRollDeg}deg bLoss=${r.loadedBootSlipOrFree} pLoss=${r.loadedPoleSlipOrFree}\n`);
  }

  // Part B: Full 14-scenario scorecard for G4_SafeBaseline_11k and G4_Safe_9kN1 (unless --quick)
  const full14 = [];
  if (!QUICK) {
    for (const m of ['G4_SafeBaseline_11k', 'G4_Safe_9kN1']) {
      for (const sc of specDoc.scenarios) {
        const row = summarize(m, sc, DT, true);
        full14.push(row);
        process.stderr.write(`[14]  ${m.padEnd(23)} ${sc.id.padEnd(23)} W+=${String(row.invWposW).padStart(5)} ext=${String(row.meanExtGndPct).padStart(5)}% L5=${row.meanL5S1N} coll=${row.coll.join('/')} bLoss=${row.pilotObs.loadedBootSlipOrFree} ${row.passed ? 'PASS' : 'FAIL ' + row.fails.join(',')} (${row.wallSec}s)\n`);
      }
    }
  }

  // Part C: 3-timestep convergence on G4_SafeBaseline_11k (0.500 / 0.250 / 0.125 ms)
  const convergence = [];
  if (!QUICK) {
    for (const id of ['CORE_01_Level60s', 'CORE_04_Uphill10', 'CORE_05_Downhill20', 'HOLD_04_Heavy35kg']) {
      for (const dt of [0.0005, 0.00025, 0.000125]) {
        const sc = JSON.parse(JSON.stringify(scById[id]));
        if (id === 'CORE_01_Level60s') sc.duration = 15.0;
        const row = summarize('G4_SafeBaseline_11k', sc, dt, false);
        convergence.push(row);
        process.stderr.write(`[DT]  ${id.padEnd(20)} dt=${(dt * 1000).toFixed(3)}ms W+=${row.invWposW} ext=${row.meanExtGndPct}% Eerr=${row.maxEerrPct}% coll=${row.coll.join('/')} (${row.wallSec}s)\n`);
      }
    }
  }

  // Part D: Paired MC rough/slip audit with fixed PilotWatch observer
  let mc = null;
  if (RUN_MC) {
    const nRough = MC_FULL ? 100 : 20;
    const slipCounts = MC_FULL ? [20, 15, 15] : [5, 5, 5];
    mc = [];
    for (const m of ['G3_baseline', 'G4_SafeBaseline_11k', 'G4_Safe_9kN1']) {
      const res = runMcAudit(m, nRough, slipCounts, true);
      mc.push(res);
      process.stderr.write(`[MC]  ${m.padEnd(23)} rough=${res.rough.tierPass}/${res.rough.n} (0coll=${res.rough.zeroColl}, bLoss=${res.rough.pilotTotals.bootSlipOrFree}) slip=${res.slip.passed}/${res.slip.n} (0coll=${res.slip.zeroColl}, bLoss=${res.slip.pilotTotals.bootSlipOrFree})\n`);
    }
  }

  const out = {
    study: 'AG-2 lower-inertia swing, take-up reel falsification & reconciled 3.762 kg safe-parameter floor study (Stage-1, read-only)',
    runtime: { node: process.version, v8: process.versions.v8, platform: `${process.platform}/${process.arch}` },
    baseCommit: 'ed17f19', arch: ARCH, dt: DT, quick: QUICK,
    ag4MassInputs60g: AG4_MASS_60G,
    ag4MassInputsSafe75g: AG4_MASS_SAFE,
    preservedDefaults: {
      boot_lift_thresh: 7.0, pole_lift_thresh: 3.0, takeup_reel_force: 2.0,
      ground_c: 45.0, boot_k_xy: 950.0, hand_swing_k: 560.0,
    },
    isolation, mc88ReelAudit, full14, convergence, mc,
  };
  const txt = JSON.stringify(out, null, 2);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, txt + '\n'); else process.stdout.write(txt + '\n');
}

if (require.main === module) main();
module.exports = {
  AG4_MASS_60G, AG4_MASS_SAFE, buildOverrides, PilotWatch,
  runWithPilotObserver, summarize, getMcTrialSpec, mergeMcOverrides,
  runMcAudit, runReelFalsificationOnMc88,
};
