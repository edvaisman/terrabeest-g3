#!/usr/bin/env node
'use strict';

/**
 * TerraBeest Track C (RFC-C3) — Deterministic 100-Seed Monte Carlo Perturbation
 * & 50-Seed Unannounced Slip-Patch Recovery Robustness Harness.
 *
 * Strictly read-only against g3_physics.js, g3_scenarios.json, and archived JSON files.
 * Uses a fixed-seed Mulberry32 PRNG for byte-identical repeatability across runs.
 *
 * Usage:
 *   node experiments/mc_robustness.js            # Full 100 + 50 seed campaign (~25 s)
 *   node experiments/mc_robustness.js --quick    # Fast 10 + 6 seed smoke run (~3 s)
 *   node experiments/mc_robustness.js --json     # Emit machine-readable JSON only
 */

const path = require('node:path');
const { evaluateRun } = require(path.join(__dirname, '..', 'g3_runner.js'));
const { estimateScenario } = require(path.join(__dirname, '..', 'tools', 'metabolic_estimator.js'));

const args = new Set(process.argv.slice(2));
const quick = args.has('--quick');
const jsonOnly = args.has('--json');
const seedArg = process.argv.find(a => a.startsWith('--seed='));
const BASE_SEED = seedArg ? (parseInt(seedArg.split('=')[1], 0) >>> 0) : 0x54423331; // "TB31"

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function unif(rng, lo, hi) {
  return lo + (hi - lo) * rng();
}

function quantile(arr, q) {
  if (arr.length === 0) return NaN;
  const s = arr.slice().sort((a, b) => a - b);
  const idx = Math.max(0, Math.min(s.length - 1, Math.floor(q * (s.length - 1))));
  return s[idx];
}

function summarize(arr) {
  const s = arr.slice().sort((a, b) => a - b);
  const mean = s.reduce((acc, v) => acc + v, 0) / Math.max(1, s.length);
  return {
    min: +s[0].toFixed(2),
    p05: +quantile(s, 0.05).toFixed(2),
    p50: +quantile(s, 0.50).toFixed(2),
    mean: +mean.toFixed(2),
    p95: +quantile(s, 0.95).toFixed(2),
    max: +s[s.length - 1].toFixed(2),
  };
}

function averageRanks(values) {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array(values.length);
  for (let i = 0; i < indexed.length; ) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) j++;
    const avgRank = 0.5 * (i + j) + 1;
    for (let k = i; k <= j; k++) ranks[indexed[k].i] = avgRank;
    i = j + 1;
  }
  return ranks;
}

function spearman(xs, ys) {
  const rx = averageRanks(xs), ry = averageRanks(ys);
  const n = xs.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n;
  const my = ry.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = rx[i] - mx, dy = ry[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  return dx2 > 0 && dy2 > 0 ? +(num / Math.sqrt(dx2 * dy2)).toFixed(3) : 0;
}

function runCampaignA(nTrials, seed, run = evaluateRun) {
  const rng = mulberry32(seed);
  const trials = [];
  const duration = 12.0;

  for (let i = 0; i < nTrials; i++) {
    const payloadKg = +unif(rng, 12.0, 35.0).toFixed(2);
    const comAftM = +unif(rng, 0.000, 0.060).toFixed(4);
    const groundMu = +unif(rng, 0.612, 0.828).toFixed(3);
    const gradeDeg = +unif(rng, -8.0, 8.0).toFixed(2);
    const capScale = +unif(rng, 0.85, 1.15).toFixed(3);
    const stiffScale = +unif(rng, 0.85, 1.15).toFixed(3);
    const sheaveHyst = +unif(rng, 0.015, 0.050).toFixed(4);
    const speedScale = +unif(rng, 0.92, 1.08).toFixed(3);
    const amp1 = +unif(rng, 0.005, 0.035).toFixed(4);
    const amp2 = +unif(rng, 0.005, 0.020).toFixed(4);

    // Realistic hiker notch & trim selection for trail grade
    const camNotch = gradeDeg >= 5.0 ? 2 : (gradeDeg <= -6.0 ? 0 : 1);
    const trimX = gradeDeg >= 5.0 ? 0.045 : 0.0;
    const baseSpeed = Math.abs(gradeDeg) > 5.0 ? 0.84 : 0.96;
    const speed = +(baseSpeed * speedScale).toFixed(3);
    const stepFreq = +(1.54 * speedScale).toFixed(3);
    const poleFwd = gradeDeg <= -6.0 ? 0.16 : 0.04;
    const leanX = +Math.max(-0.02, Math.min(0.06, 0.02 + 0.004 * gradeDeg)).toFixed(3);
    const tier = (Math.abs(gradeDeg) <= 4.0 && payloadKg <= 28.0) ? 'normal' : 'strenuous';
    const minExtBar = tier === 'normal' ? 80.0 : 72.0;

    const scSpec = {
      id: `MC_A_${String(i + 1).padStart(3, '0')}`,
      split: 'mc_uncertainty',
      tier,
      name: `MC Campaign A Seed ${i + 1}`,
      duration,
      minRouteDistM: +(speed * duration * 0.82).toFixed(2),
      minExtGndPct: minExtBar,
      camNotch,
      terrain: { type: 'rough', gradeDeg, crossDeg: 0.0, mu: groundMu, amp1, amp2 },
      hiker: { type: 'straight', speed, stepFreq, duty: 0.62, footLift: 0.10, poleFwd, leanX },
      extra: {
        payload_mass: payloadKg,
        pack_com_aft_offset: comAftM,
        dist_pod_trim_x: trimX,
        capstan_mu_s: +(0.160 * capScale).toFixed(4),
        capstan_mu_k: +(0.135 * capScale).toFixed(4),
        k_series: +(52000.0 * stiffScale).toFixed(1),
        regen_k: +(11000.0 * stiffScale).toFixed(1),
        sheave_hysteresis: sheaveHyst,
      },
    };

    const { summary: r } = run('G3_RegenDist', scSpec, 0.0005);
    const met = estimateScenario(r, scSpec);
    const physValid = (
      r.routeCompleted &&
      r.reachViolPct === 0 &&
      r.forceWhileDetached === 0 &&
      r.collObs === 0 &&
      r.collHuman === 0 &&
      r.collArmPod === 0 &&
      r.maxForceBalPct <= 0.5
    );

    trials.push({
      trial: i + 1,
      tier,
      camNotch,
      inputs: { payloadKg, comAftM, groundMu, gradeDeg, capScale, stiffScale, sheaveHyst, speedScale, amp1, amp2 },
      passed: r.passed,
      physValid,
      fails: r.fails,
      meanExtGndPct: r.meanExtGndPct,
      invWposW: r.invWposW,
      invWnegW: r.invWnegW,
      meanL5S1N: r.meanL5S1N,
      pkLumbarNm: r.pkLumbarNm,
      pkHipZ: r.pkHipZ,
      reachViolPct: r.reachViolPct,
      collTot: r.collObs + r.collHuman + r.collArmPod,
      maxEerrPct: r.maxEerrPct,
      maxForceBalPct: r.maxForceBalPct,
      tbMetabolicNomW: met.tbMetabolicNomW,
      vo2TerraBeestMlKgMin: met.vo2TerraBeestMlKgMin,
      tbVsConvPackW: met.tbVsConvPackW,
    });
  }

  const failCounts = {};
  for (const t of trials) {
    for (const f of t.fails) {
      const tag = f.split('(')[0];
      failCounts[tag] = (failCounts[tag] || 0) + 1;
    }
  }

  const inputKeys = ['payloadKg', 'comAftM', 'groundMu', 'gradeDeg', 'capScale', 'stiffScale', 'sheaveHyst', 'speedScale', 'amp1'];
  const outputKeys = ['meanExtGndPct', 'invWposW', 'meanL5S1N', 'pkLumbarNm', 'maxEerrPct'];
  const correlations = {};
  for (const ok of outputKeys) {
    const ys = trials.map(t => t[ok]);
    correlations[ok] = Object.fromEntries(inputKeys.map(ik => [ik, spearman(trials.map(t => t.inputs[ik]), ys)]));
  }

  return {
    nTrials,
    tierPassed: trials.filter(t => t.passed).length,
    physValidPassed: trials.filter(t => t.physValid).length,
    zeroCollisionCount: trials.filter(t => t.collTot === 0).length,
    zeroReachViolCount: trials.filter(t => t.reachViolPct === 0).length,
    failCounts,
    stats: {
      meanExtGndPct: summarize(trials.map(t => t.meanExtGndPct)),
      invWposW: summarize(trials.map(t => t.invWposW)),
      invWnegW: summarize(trials.map(t => t.invWnegW)),
      meanL5S1N: summarize(trials.map(t => t.meanL5S1N)),
      pkLumbarNm: summarize(trials.map(t => t.pkLumbarNm)),
      pkHipZ: summarize(trials.map(t => t.pkHipZ)),
      maxEerrPct: summarize(trials.map(t => t.maxEerrPct)),
      tbMetabolicNomW: summarize(trials.map(t => t.tbMetabolicNomW)),
      vo2TerraBeestMlKgMin: summarize(trials.map(t => t.vo2TerraBeestMlKgMin)),
    },
    spearmanRankCorrelation: correlations,
    failingTrials: trials.filter(t => !t.passed).slice(0, 15),
  };
}

function runCampaignB(counts, seed, run = evaluateRun) {
  const rng = mulberry32(seed ^ 0xA5A55A5A);
  const profiles = [
    { label: 'level_0deg', n: counts[0], gradeDeg: 0.0, camNotch: 1, speed: 1.05, stepFreq: 1.60, poleFwd: 0.04, leanX: 0.02, trimX: 0.0, tier: 'strenuous', minExt: 75.0 },
    { label: 'uphill_10deg', n: counts[1], gradeDeg: 10.0, camNotch: 2, speed: 0.80, stepFreq: 1.50, poleFwd: 0.04, leanX: 0.06, trimX: 0.045, tier: 'strenuous', minExt: 68.0 },
    { label: 'downhill_15deg', n: counts[2], gradeDeg: -15.0, camNotch: 0, speed: 0.80, stepFreq: 1.55, poleFwd: 0.18, leanX: -0.02, trimX: 0.0, tier: 'strenuous', minExt: 75.0 },
  ];

  const byProfile = {};
  const allTrials = [];
  let idx = 0;

  for (const prof of profiles) {
    const rows = [];
    for (let k = 0; k < prof.n; k++) {
      idx++;
      const x0 = +unif(rng, 2.5, 6.5).toFixed(3);
      const patchLen = +unif(rng, 0.25, 0.45).toFixed(3);
      const payloadKg = +unif(rng, 15.0, 32.0).toFixed(2);
      const comAftM = +unif(rng, 0.010, 0.050).toFixed(4);
      const duration = 12.0;

      const scSpec = {
        id: `MC_B_${prof.label}_${String(k + 1).padStart(2, '0')}`,
        split: 'mc_slip_patch',
        tier: prof.tier,
        name: `Slip Patch ${prof.label} #${k + 1}`,
        duration,
        minRouteDistM: +(prof.speed * duration * 0.80).toFixed(2),
        minExtGndPct: prof.minExt,
        camNotch: prof.camNotch,
        terrain: { type: 'slope', gradeDeg: prof.gradeDeg, crossDeg: 0.0, mu: 0.72, iceZone: [x0, +(x0 + patchLen).toFixed(3)] },
        hiker: { type: 'straight', speed: prof.speed, stepFreq: prof.stepFreq, duty: 0.62, footLift: 0.10, poleFwd: prof.poleFwd, leanX: prof.leanX },
        extra: { payload_mass: payloadKg, pack_com_aft_offset: comAftM, dist_pod_trim_x: prof.trimX },
      };

      const { summary: r } = run('G3_RegenDist', scSpec, 0.0005);
      const row = {
        trial: idx,
        profile: prof.label,
        inputs: { x0, patchLen, payloadKg, comAftM },
        passed: r.passed,
        routeCompleted: r.routeCompleted,
        fails: r.fails,
        meanExtGndPct: r.meanExtGndPct,
        invWposW: r.invWposW,
        meanL5S1N: r.meanL5S1N,
        pkHipZ: r.pkHipZ,
        pkLumbarNm: r.pkLumbarNm,
        reachViolPct: r.reachViolPct,
        collTot: r.collObs + r.collHuman + r.collArmPod,
        maxEerrPct: r.maxEerrPct,
      };
      rows.push(row);
      allTrials.push(row);
    }

    const failCounts = {};
    for (const r of rows) {
      for (const f of r.fails) {
        const tag = f.split('(')[0];
        failCounts[tag] = (failCounts[tag] || 0) + 1;
      }
    }
    byProfile[prof.label] = {
      nTrials: rows.length,
      passed: rows.filter(r => r.passed).length,
      routeCompleted: rows.filter(r => r.routeCompleted).length,
      zeroCollisionCount: rows.filter(r => r.collTot === 0).length,
      zeroReachViolCount: rows.filter(r => r.reachViolPct === 0).length,
      failCounts,
      meanExtGndPct: summarize(rows.map(r => r.meanExtGndPct)),
      invWposW: summarize(rows.map(r => r.invWposW)),
      meanL5S1N: summarize(rows.map(r => r.meanL5S1N)),
      pkHipZ: summarize(rows.map(r => r.pkHipZ)),
      maxEerrPct: summarize(rows.map(r => r.maxEerrPct)),
      failingTrials: rows.filter(r => !r.passed).slice(0, 5),
    };
  }

  return {
    nTrials: allTrials.length,
    passed: allTrials.filter(r => r.passed).length,
    routeCompleted: allTrials.filter(r => r.routeCompleted).length,
    zeroCollisionCount: allTrials.filter(r => r.collTot === 0).length,
    zeroReachViolCount: allTrials.filter(r => r.reachViolPct === 0).length,
    byProfile,
  };
}

function main() {
  const nA = quick ? 10 : 100;
  const countsB = quick ? [2, 2, 2] : [20, 15, 15];

  const campaignA = runCampaignA(nA, BASE_SEED);
  const campaignB = runCampaignB(countsB, BASE_SEED);

  const report = {
    runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
    architecture: 'G3_RegenDist',
    seedHex: '0x' + BASE_SEED.toString(16).toUpperCase(),
    mode: quick ? 'quick' : 'full',
    campaignA_trailUncertainty: campaignA,
    campaignB_slipPatchRecovery: campaignB,
  };

  if (jsonOnly) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(`=== TerraBeest Gen 3.1 — Track C (RFC-C3) Deterministic Monte Carlo Robustness (${report.mode}, seed=${report.seedHex}) ===`);
  console.log(`Runtime: Node ${report.runtime.node}, V8 ${report.runtime.v8}, ${report.runtime.platform}/${report.runtime.arch}\n`);

  console.log(`[Campaign A: ${campaignA.nTrials}-Seed Multi-Factor Trail Uncertainty]`);
  console.log(`  Tier PASS: ${campaignA.tierPassed}/${campaignA.nTrials} | Physical Validity PASS: ${campaignA.physValidPassed}/${campaignA.nTrials} | Zero-Coll: ${campaignA.zeroCollisionCount}/${campaignA.nTrials} | Zero-ReachViol: ${campaignA.zeroReachViolCount}/${campaignA.nTrials}`);
  console.log(`  Fail histogram: ${JSON.stringify(campaignA.failCounts)}`);
  for (const [k, s] of Object.entries(campaignA.stats)) {
    console.log(`  ${k.padEnd(22)} min=${String(s.min).padStart(6)} p05=${String(s.p05).padStart(6)} p50=${String(s.p50).padStart(6)} p95=${String(s.p95).padStart(6)} max=${String(s.max).padStart(6)}`);
  }
  console.log('\n  Spearman Rank Correlations (inputs -> key outputs):');
  for (const [ok, map] of Object.entries(campaignA.spearmanRankCorrelation)) {
    const sorted = Object.entries(map).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4);
    console.log(`    ${ok.padEnd(15)}: ${sorted.map(([ik, r]) => `${ik}=${r >= 0 ? '+' : ''}${r.toFixed(3)}`).join(', ')}`);
  }

  console.log(`\n[Campaign B: ${campaignB.nTrials}-Seed Unannounced Loose-Rock/Ice Slip-Patch (mu=0.14) Recovery]`);
  console.log(`  Overall PASS: ${campaignB.passed}/${campaignB.nTrials} | Route Completed: ${campaignB.routeCompleted}/${campaignB.nTrials} | Zero-Coll: ${campaignB.zeroCollisionCount}/${campaignB.nTrials} | Zero-ReachViol: ${campaignB.zeroReachViolCount}/${campaignB.nTrials}`);
  for (const [lbl, p] of Object.entries(campaignB.byProfile)) {
    console.log(`  ${lbl.padEnd(16)}: PASS=${p.passed}/${p.nTrials} | ext p50=${p.meanExtGndPct.p50}% (min=${p.meanExtGndPct.min}%) | W+ p50=${p.invWposW.p50}W (p95=${p.invWposW.p95}W) | pkHipZ p95=${p.pkHipZ.p95}N | coll0=${p.zeroCollisionCount}/${p.nTrials} | fails=${JSON.stringify(p.failCounts)}`);
  }
}

if (require.main === module) main();
module.exports = { mulberry32, spearman, runCampaignA, runCampaignB };
