#!/usr/bin/env node
'use strict';

// Read-only comparison. A successful run records failures as evidence. It does
// not approve a release or change the solver, grading rules, or archived data.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { evaluateRun } = require('../g3_runner');
const { scenarios } = require('../g3_scenarios.json');
const frozen = require('../g3_results_summary.json').matrix.G3_RegenDist;
const { overrides } = require('./v4_candidate');

function compare() {
  const pinned = readFileSync(join(__dirname, '..', '.nvmrc'), 'utf8').trim();
  assert.equal(process.versions.node, pinned, 'Use Node ' + pinned + ' for the frozen comparison');
  assert.equal(process.platform, 'linux');
  assert.equal(process.arch, 'x64');
  assert.equal(scenarios.length, 14);
  const rows = [];
  for (const sc of scenarios) {
    const run = params => evaluateRun('G3_RegenDist', sc, 0.0005, params).summary;
    const baseline = run(null);
    // JSON canonicalizes signed zero, as in the repository's frozen archive.
    assert.deepEqual(JSON.parse(JSON.stringify(baseline)), frozen.find(r => r.scenario === sc.id));
    const dual = overrides(sc);
    const preset = { '8a': overrides(sc, '8a'), '8b': overrides(sc, '8b') };
    const selected = Object.keys(preset).find(key => isDeepStrictEqual(dual, preset[key]));
    assert.ok(selected, 'Dual trim must select one complete preset before running');
    const fixed = { '8a': run(preset['8a']), '8b': run(preset['8b']) };
    const podShiftMm = (sc.extra?.dist_pod_trim_x ?? 0) * 1000;
    const nominalAftMm = dual.pack_com_aft_offset * 1000;
    const effectiveAftMm = Math.max(-20, nominalAftMm - podShiftMm);
    rows.push({ id: sc.id, durationS: sc.duration, selected, nominalAftMm, podShiftMm,
      effectiveAftMm, baseline, ...fixed, dual: fixed[selected] });
  }
  return rows;
}

function score(rows) {
  const byId = Object.fromEntries(rows.map(row => [row.id, row.dual]));
  const level = [byId.CORE_01_Level60s, byId.CORE_02_Level5min];
  const all = rows.map(row => row.dual);
  const gates = [];
  function check(label, value, op, target) {
    assert.ok(Number.isFinite(value), label);
    gates.push({ label, value, op, target, passed: op === '<=' ? value <= target : value >= target });
  }
  check('Dry mass (kg)', Math.max(...all.map(r => r.dryMassKg)), '<=', 4);
  for (const r of level) {
    check(r.scenario + ' W+ (W)', r.invWposW, '<=', 27);
    check(r.scenario + ' external support (%)', r.meanExtGndPct, '>=', 98.6);
    check(r.scenario + ' mean L5/S1 (N)', r.meanL5S1N, '<=', 500);
  }
  check('35 kg W+ (W)', byId.HOLD_04_Heavy35kg.invWposW, '<=', 42);
  check('+10 deg external support (%)', byId.CORE_04_Uphill10.meanExtGndPct, '>=', 87.9);
  check('Wet descent external support (%)', byId.HOLD_03_WetMudDesc22.meanExtGndPct, '>=', 78);
  check('Canonical scenarios passed', all.filter(r => r.passed).length, '>=', 14);
  check('Collisions', all.reduce((n, r) => n + r.collObs + r.collHuman + r.collArmPod, 0), '<=', 0);
  check('Force while detached', Math.max(...all.map(r => r.forceWhileDetached)), '<=', 0);
  return gates;
}

function main() {
  const rows = compare();
  const gates = score(rows);
  const runtime = { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch };
  const pending = ['Rough trails >=99/100', 'Slip patches >=48/50', 'Zero unintended loaded releases'];
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ runtime, dtMs: 0.5, rows, gates, pending }, null, 2));
    return;
  }
  console.log(runtime);
  console.table(rows.map(row => ({
    scenario: row.id, seconds: row.durationS, trimMm: row.nominalAftMm, effectiveMm: row.effectiveAftMm,
    '3.1 W+': row.baseline.invWposW, '8a W+': row['8a'].invWposW, '8b W+': row['8b'].invWposW,
    'dual W+': row.dual.invWposW, 'ext %': row.dual.meanExtGndPct, 'L5/S1 N': row.dual.meanL5S1N,
    dual: row.dual.passed ? 'PASS' : row.dual.fails.join(', '),
  })));
  console.table(gates);
  console.log('Separate audits required:', pending.join(', '));
}

if (require.main === module) main();
module.exports = { compare, score };
