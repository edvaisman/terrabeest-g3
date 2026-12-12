#!/usr/bin/env node
/**
 * [Antigravity] Fault-injection tests for tools/verify_v4_plan.js (zero dependencies, read-only).
 * Every fault is injected in memory through the verifier's readFile/exists hooks; no file is written.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { verifyV4Plan, canonicalJson } = require('./verify_v4_plan.js');

const ROOT = path.resolve(__dirname, '..');
const real = (rel, enc) => fs.readFileSync(path.join(ROOT, rel), enc);

/** Build a readFile hook that patches one file's content. */
function patched(relTarget, mutate) {
  return (rel, enc) => {
    if (rel === relTarget) {
      const out = mutate(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
      return enc ? out : Buffer.from(out, 'utf8');
    }
    return real(rel, enc);
  };
}
const patchJson = (relTarget, fn) => patched(relTarget, (txt) => { const o = JSON.parse(txt); fn(o); return JSON.stringify(o, null, 2); });
const failedNames = (res) => res.checks.filter((c) => !c.ok).map((c) => c.name);

let n = 0;
let failures = 0;
function test(name, fn) {
  n++;
  try { fn(); console.log(`  PASS  ${name}`); } catch (e) { failures++; console.log(`  FAIL  ${name}\n        ${e.message}`); }
}

console.log(`[Antigravity] test_verify_v4_plan — node ${process.version}`);

test('clean repository passes all checks', () => {
  const r = verifyV4Plan();
  assert.strictEqual(r.pass, true, failedNames(r).join('; '));
  assert.ok(r.total >= 60, `only ${r.total} checks`);
});

test('weakened target (27 W -> 31 W) is rejected', () => {
  const r = verifyV4Plan({ readFile: patchJson('docs/v4_goal_targets.json', (g) => { g.gates.find((x) => x.id === 'level60_Wpos_W').target = 31.0; }) });
  assert.strictEqual(r.pass, false);
  assert.ok(failedNames(r).some((s) => s.startsWith('level60_Wpos_W target locked')));
});

test('flipped comparison operator is rejected', () => {
  const r = verifyV4Plan({ readFile: patchJson('docs/v4_goal_targets.json', (g) => { g.gates.find((x) => x.id === 'dry_mass_kg').op = '>='; }) });
  assert.ok(failedNames(r).some((s) => s.startsWith('dry_mass_kg target locked')));
});

test('dropped gate is rejected', () => {
  const r = verifyV4Plan({ readFile: patchJson('docs/v4_goal_targets.json', (g) => { g.gates = g.gates.filter((x) => x.id !== 'mc_slip_pass'); }) });
  assert.ok(failedNames(r).includes('gate set equals locked #6 table'));
});

test('tampered baseline in goal JSON (38.8 -> 36.0 W) is rejected', () => {
  const r = verifyV4Plan({ readFile: patchJson('docs/v4_goal_targets.json', (g) => { g.gates.find((x) => x.id === 'level60_Wpos_W').baseline = 36.0; }) });
  assert.ok(failedNames(r).includes('level60_Wpos_W baseline matches live source'));
});

test('drift in canonical results (HOLD_04 48.4 -> 47.0 W) is detected', () => {
  const r = verifyV4Plan({ readFile: patchJson('g3_results_summary.json', (s) => { s.matrix.G3_RegenDist.find((x) => x.scenario === 'HOLD_04_Heavy35kg').invWposW = 47.0; }) });
  assert.ok(failedNames(r).includes('heavy35_Wpos_W baseline matches live source'));
  assert.ok(failedNames(r).some((s) => s.startsWith('MANIFEST_SHA256.txt')), 'manifest must also catch the edit');
});

test('weakened holdout threshold (HOLD_03 78% -> 40%) is detected', () => {
  const r = verifyV4Plan({ readFile: patchJson('g3_scenarios.json', (s) => { s.scenarios.find((x) => x.id === 'HOLD_03_WetMudDesc22').minExtGndPct = 40.0; }) });
  assert.ok(failedNames(r).includes('holdout definitions unchanged'));
});

test('weakened tier threshold (strenuous pkHipZ 380 -> 450 N) is detected', () => {
  const r = verifyV4Plan({ readFile: patchJson('g3_scenarios.json', (s) => { s.thresholds.strenuous.maxPkHipZN = 450.0; }) });
  assert.ok(failedNames(r).includes('tier thresholds unchanged'));
});

test('edit to a Sites release file is detected', () => {
  const r = verifyV4Plan({ readFile: patched('release/DESIGN_REVIEW.md', (t) => t + '\n<!-- edit -->\n') });
  assert.ok(failedNames(r).some((s) => s.startsWith('release/SHA256SUMS.txt')));
});

test('ownership swap (Sites -> antigravity) is rejected', () => {
  const r = verifyV4Plan({ readFile: patchJson('docs/v4_goal_targets.json', (g) => { g.ownership.sites_publishing = 'antigravity'; }) });
  assert.ok(failedNames(r).includes('Sites publishing owned by Codex'));
});

test('claiming physical rig results without bench evidence is rejected', () => {
  const r = verifyV4Plan({ readFile: patchJson('docs/v4_goal_targets.json', (g) => { g.epistemic_status.physical_rigs_executed = 2; }) });
  assert.ok(failedNames(r).includes('physical rigs executed claim matches on-disk evidence'));
});

test('bench evidence on disk while claiming 0 rigs is rejected', () => {
  const r = verifyV4Plan({ exists: (rel) => rel === 'bench_data' || fs.existsSync(path.join(ROOT, rel)) });
  assert.ok(failedNames(r).includes('physical rigs executed claim matches on-disk evidence'));
});

test('plan doc missing a gate id is rejected', () => {
  const r = verifyV4Plan({ readFile: patched('docs/v4_development_plan.md', (t) => t.split('`heavy35_Wpos_W`').join('heavy35')) });
  assert.ok(failedNames(r).includes('plan mentions heavy35_Wpos_W'));
});

test('malformed goal JSON fails closed', () => {
  const r = verifyV4Plan({ readFile: patched('docs/v4_goal_targets.json', () => '{ not json') });
  assert.strictEqual(r.pass, false);
});

test('canonicalJson is key-order independent', () => {
  assert.strictEqual(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] }), canonicalJson({ a: [2, { c: 4, d: 3 }], b: 1 }));
});

test('verifier performs zero writes', () => {
  const orig = { writeFileSync: fs.writeFileSync, writeFile: fs.writeFile, appendFileSync: fs.appendFileSync, mkdirSync: fs.mkdirSync, unlinkSync: fs.unlinkSync };
  let writes = 0;
  for (const k of Object.keys(orig)) fs[k] = () => { writes++; };
  try { verifyV4Plan(); } finally { Object.assign(fs, orig); }
  assert.strictEqual(writes, 0);
});

console.log(`\n${failures === 0 ? 'PASS' : 'FAIL'}: ${n - failures}/${n} tests`);
process.exit(failures === 0 ? 0 : 1);
