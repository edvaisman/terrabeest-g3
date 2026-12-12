#!/usr/bin/env node
'use strict';

/**
 * [Antigravity] TerraBeest v4 — AG-3 Stage-1: Notch-Indexed R1 Rate, Travel & Bumper-Work Audit (read-only).
 *
 * Isolates two questions raised by #23, #25, #28 and #5:
 *   1. Does indexing R1 stiffness to the existing pre-set cam notch (softer at Notch 1, stock
 *      11,000 N/m on Notch 0/2/3) preserve +10 deg climb support (87.9%) and descent?
 *   2. What happens when R1 travel is opened (regen_max_q = 22 -> 30/35 mm) vs riding the
 *      +/-22 mm bumper (40,000 N/m + 120 N*s/m), and how much elastic energy & viscous
 *      dissipation does that bumper actually absorb (currently unlogged in g3_physics.js)?
 *
 * Strictly read-only against g3_physics.js, g3_scenarios.json, holdouts, and manifests.
 * Original 7/3 N pilot thresholds, ground_c = 45 N*s/m, and pack_com_aft_offset = 0.030 m
 * are preserved throughout. No scenario-ID logic enters the selector (keyed on sc.camNotch).
 *
 * Usage:
 *   node experiments/v4_r1_notch_rate.js [--quick] [--configs id1,id2] [--json out.json]
 */

const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const TB = require(path.join(ROOT, 'g3_physics.js'));
const { evaluateRun } = require(path.join(ROOT, 'g3_runner.js'));
const specDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'g3_scenarios.json'), 'utf8'));

const ARCH = 'G3_RegenDist';
const DT = 0.0005;
const K_STOCK = 11000.0;
const Q_STOCK = 0.022;
const K_BUMP = 40000.0;  // matches g3_physics.js line 1430
const C_BUMP = 120.0;    // matches g3_physics.js line 1430

const CONFIGS = [
  { id: 'G3_stock',     kSoft: K_STOCK, qMax: Q_STOCK, note: 'frozen Gen 3.1 reference' },
  { id: 'N1_k9000_q22', kSoft: 9000,    qMax: 0.022,   note: 'notch-1 moderate soft, stock +/-22 mm stop' },
  { id: 'N1_k7500_q22', kSoft: 7500,    qMax: 0.022,   note: 'notch-1 #25 rate, stock +/-22 mm stop' },
  { id: 'N1_k7500_q30', kSoft: 7500,    qMax: 0.030,   note: 'notch-1 #25 rate, opened +/-30 mm stop' },
  { id: 'N1_k6000_q30', kSoft: 6000,    qMax: 0.030,   note: 'notch-1 6,000 N/m, opened +/-30 mm stop' },
  { id: 'N1_k6000_q35', kSoft: 6000,    qMax: 0.035,   note: 'notch-1 6,000 N/m, opened +/-35 mm stop' },
  { id: 'N1_k5000_q35', kSoft: 5000,    qMax: 0.035,   note: 'notch-1 5,000 N/m, opened +/-35 mm stop' },
];

function notchOverrides(cfg, sc) {
  if (sc.camNotch === 1 && cfg.id !== 'G3_stock') return { regen_k: cfg.kSoft, regen_max_q: cfg.qMax };
  return {};
}

// --- Read-only R1 travel & bumper-work observer ---
const obs = { active: false, qMaxStop: Q_STOCK, n: 0, pairs: null };
function freshPair() {
  return {
    minM: 0, maxM: 0, peakM: 0, peakTimeS: 0,
    beyondSteps: 0, entries: 0, wasBeyond: false,
    bumpPeakForceN: 0, bumpPeakElasticJ: 0, bumpDampJ: 0,
  };
}

const origStep = TB.TerraBeestG3Sim.prototype.step;
TB.TerraBeestG3Sim.prototype.step = function wrappedStep(dt, rec) {
  let q0 = null, qd0 = null;
  if (obs.active && this.st && this.st.qRegen) {
    q0 = [this.st.qRegen[0], this.st.qRegen[1]];
    qd0 = [this.st.qRegenDot[0], this.st.qRegenDot[1]];
  }
  const tel = origStep.call(this, dt, rec);
  if (obs.active && q0 && this.st && this.st.qRegen) {
    obs.n++;
    const tNow = this.st.t;
    for (let pr = 0; pr < 2; pr++) {
      const stP = obs.pairs[pr];
      const q1 = this.st.qRegen[pr], qd1 = this.st.qRegenDot[pr];
      const qdMid = 0.5 * (qd0[pr] + qd1);
      if (q1 < stP.minM) stP.minM = q1;
      if (q1 > stP.maxM) stP.maxM = q1;
      const a1 = Math.abs(q1);
      if (a1 > stP.peakM) { stP.peakM = a1; stP.peakTimeS = tNow; }
      const a0 = Math.abs(q0[pr]);
      const beyond = a0 > obs.qMaxStop;
      if (beyond) {
        stP.beyondSteps++;
        if (!stP.wasBeyond) stP.entries++;
        const dq = a0 - obs.qMaxStop;
        const fEl = K_BUMP * dq;
        const fTot = Math.abs((q0[pr] > 0 ? 1 : -1) * fEl + C_BUMP * qd0[pr]);
        if (fTot > stP.bumpPeakForceN) stP.bumpPeakForceN = fTot;
        const eEl = 0.5 * K_BUMP * dq * dq;
        if (eEl > stP.bumpPeakElasticJ) stP.bumpPeakElasticJ = eEl;
        stP.bumpDampJ += C_BUMP * qdMid * qdMid * dt;
      }
      stP.wasBeyond = beyond;
    }
  }
  return tel;
};

function fmtPair(stP, steps, dur) {
  return {
    min_mm: +(stP.minM * 1000).toFixed(3),
    max_mm: +(stP.maxM * 1000).toFixed(3),
    peak_mm: +(stP.peakM * 1000).toFixed(3),
    peak_time_s: +stP.peakTimeS.toFixed(4),
    beyond_pct: +(100 * stP.beyondSteps / Math.max(1, steps)).toFixed(2),
    bumper_entries: stP.entries,
    bumper_peak_force_N: +stP.bumpPeakForceN.toFixed(1),
    bumper_peak_elastic_J: +stP.bumpPeakElasticJ.toFixed(3),
    bumper_damp_J: +stP.bumpDampJ.toFixed(3),
    bumper_damp_W: +(stP.bumpDampJ / Math.max(1e-6, dur)).toFixed(3),
  };
}

function runOne(cfg, sc, quick) {
  const s = JSON.parse(JSON.stringify(sc));
  if (quick && s.id === 'CORE_01_Level60s') s.duration = 20.0;
  const ov = notchOverrides(cfg, s);
  obs.active = true;
  obs.qMaxStop = ov.regen_max_q !== undefined ? ov.regen_max_q : Q_STOCK;
  obs.n = 0;
  obs.pairs = [freshPair(), freshPair()];
  const t0 = Date.now();
  const r = evaluateRun(ARCH, s, DT, ov).summary;
  obs.active = false;
  const boots = fmtPair(obs.pairs[0], obs.n, s.duration);
  const poles = fmtPair(obs.pairs[1], obs.n, s.duration);
  return {
    config: cfg.id, scenario: s.id, notch: s.camNotch, duration: s.duration,
    k_active_N_m: ov.regen_k || K_STOCK,
    q_stop_mm: +(obs.qMaxStop * 1000).toFixed(1),
    passed: r.passed, fails: r.fails,
    invWposW: r.invWposW, invWnegW: r.invWnegW,
    meanExtGndPct: r.meanExtGndPct, meanL5S1N: r.meanL5S1N,
    pkHipZ: r.pkHipZ, pkLumbarNm: r.pkLumbarNm, pkPowerW: r.pkPowerW,
    maxEerrPct: r.maxEerrPct, maxForceBalPct: r.maxForceBalPct,
    forceWhileDetached: r.forceWhileDetached, reachViolPct: r.reachViolPct,
    coll: [r.collObs, r.collHuman, r.collArmPod],
    boots, poles,
    bumper_damp_total_W: +(boots.bumper_damp_W + poles.bumper_damp_W).toFixed(3),
    wallSec: +((Date.now() - t0) / 1000).toFixed(2),
  };
}

function main() {
  const args = process.argv.slice(2);
  const QUICK = args.includes('--quick');
  const jsonIdx = args.indexOf('--json');
  const JSON_OUT = jsonIdx >= 0 ? args[jsonIdx + 1] : null;
  const cfgIdx = args.indexOf('--configs');
  const ONLY = cfgIdx >= 0 ? new Set(args[cfgIdx + 1].split(',')) : null;

  const scen = specDoc.scenarios.filter((s) => !QUICK ||
    ['CORE_01_Level60s', 'CORE_04_Uphill10', 'CORE_07_Log45cm', 'HOLD_04_Heavy35kg', 'HOLD_05_Light12kgBrisk', 'HOLD_06_JamEject'].includes(s.id));
  const cfgs = CONFIGS.filter((c) => !ONLY || ONLY.has(c.id));
  const rows = [];
  for (const cfg of cfgs) {
    for (const sc of scen) {
      if (cfg.id !== 'G3_stock' && sc.camNotch !== 1) continue;
      const row = runOne(cfg, sc, QUICK);
      rows.push(row);
      process.stderr.write(
        `${cfg.id.padEnd(13)} ${sc.id.padEnd(23)} W+=${String(row.invWposW).padStart(5)} ext=${String(row.meanExtGndPct).padStart(5)}% ` +
        `L5=${row.meanL5S1N} bPk=${row.boots.peak_mm.toFixed(2)} pPk=${row.poles.peak_mm.toFixed(2)} ` +
        `b>q=${row.boots.beyond_pct}% bmpW=${row.bumper_damp_total_W}W ${row.passed ? 'PASS' : 'FAIL ' + row.fails.join(',')} (${row.wallSec}s)\n`
      );
    }
  }
  const out = {
    study: 'AG-3 notch-indexed R1 rate, travel & bumper-work audit (Stage-1, read-only)',
    runtime: { node: process.version, v8: process.versions.v8, platform: `${process.platform}/${process.arch}` },
    baseCommit: 'ed17f19', arch: ARCH, dt: DT, quick: QUICK,
    retained: { boot_lift_thresh: 7.0, pole_lift_thresh: 3.0, ground_c: 45.0, pack_com_aft_offset: 0.030 },
    configs: cfgs, rows,
  };
  const txt = JSON.stringify(out, null, 2);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, txt + '\n'); else process.stdout.write(txt + '\n');
}

if (require.main === module) main();
module.exports = { CONFIGS, notchOverrides, runOne };
