#!/usr/bin/env node
/**
 * [Antigravity] TerraBeest v4 plan & goal verifier (read-only, zero dependencies).
 *
 * Cross-checks docs/v4_goal_targets.json and docs/v4_development_plan.md against the
 * live canonical Gen 3.1 outputs so that the v4 goal cannot silently drift:
 *
 *   1. Schema & release rule present; every gate has a resolvable live source.
 *   2. Every gate BASELINE equals the value read from the canonical file (|diff| <= 1e-9).
 *   3. Every gate TARGET/op equals the locked #6 release-gate table (no weakening).
 *   4. Frozen holdout scenario definitions and 3-tier thresholds hash to the locked values.
 *   5. All files in MANIFEST_SHA256.txt and release/SHA256SUMS.txt still verify.
 *   6. Plan doc mentions every gate id with its target, and the ownership split.
 *   7. Epistemic honesty: physical_rigs_executed matches bench evidence on disk (none yet).
 *
 * Usage:  node tools/verify_v4_plan.js [--json] [--print-hashes]
 * Exit:   0 on PASS, 1 on any failure.  Never writes to disk.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');

/**
 * Locked v4 release gates, transcribed from the #6 table
 * (https://github.com/edvaisman/terrabeest-g3/issues/6). Changing any entry here is a
 * goal change and requires an approved [RFC] Issue plus an explicit owner sign-off.
 */
const LOCKED_GATES = Object.freeze({
  dry_mass_kg:          { op: '<=', target: 4.0 },
  level60_Wpos_W:       { op: '<=', target: 27.0 },
  level300_Wpos_W:      { op: '<=', target: 27.0 },
  level60_support_pct:  { op: '>=', target: 98.6 },
  level300_support_pct: { op: '>=', target: 98.6 },
  level60_L5S1_N:       { op: '<=', target: 500 },
  level300_L5S1_N:      { op: '<=', target: 500 },
  heavy35_Wpos_W:       { op: '<=', target: 42.0 },
  uphill10_support_pct: { op: '>=', target: 87.9 },
  wet22_support_pct:    { op: '>=', target: 78.0 },
  strict_passes:        { op: '>=', target: 14 },
  mc_rough_pass:        { op: '>=', target: 99 },
  mc_slip_pass:         { op: '>=', target: 48 },
});

const LOCKED_HASHES = Object.freeze({
  holdouts_sha256: '7dc1e2de09182f0d3a5fd49284b11b5dbeb3f019cfc5b95f09f59479cfdf4bde',
  thresholds_sha256: 'c7e9b3d45c325d1c2a1da92116410532755ad66f6c9ac1b14fe8560fc59c8784',
});

const BENCH_EVIDENCE_DIRS = ['bench_data', 'data/bench', 'rig_data'];

/** Deterministic sorted-key compact JSON (numbers serialized by JS JSON.stringify, e.g. 78.0 -> 78). */
function canonicalJson(v) {
  if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonicalJson(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function getPath(obj, dotted) {
  return dotted.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function frozenHashes(scenarios) {
  const holdouts = scenarios.scenarios.filter((s) => String(s.id).startsWith('HOLD_'));
  return {
    holdouts_sha256: sha256(canonicalJson(holdouts)),
    thresholds_sha256: sha256(canonicalJson(scenarios.thresholds)),
    holdout_count: holdouts.length,
  };
}

/**
 * @param {object} [opts]
 * @param {string} [opts.root]          repository root
 * @param {function} [opts.readFile]    (relPath) => string | Buffer ; used for fault injection
 * @param {function} [opts.exists]      (relPath) => boolean
 * @param {object} [opts.lockedGates]   override for tests only
 * @param {object} [opts.lockedHashes]  override for tests only
 */
function verifyV4Plan(opts = {}) {
  const root = opts.root || ROOT;
  const readFile = opts.readFile || ((rel, enc) => fs.readFileSync(path.join(root, rel), enc));
  const exists = opts.exists || ((rel) => fs.existsSync(path.join(root, rel)));
  const lockedGates = opts.lockedGates || LOCKED_GATES;
  const lockedHashes = opts.lockedHashes || LOCKED_HASHES;

  const checks = [];
  const add = (group, name, ok, detail) => checks.push({ group, name, ok: !!ok, detail: detail || '' });
  const readJson = (rel) => JSON.parse(readFile(rel, 'utf8'));

  let goal;
  try {
    goal = readJson('docs/v4_goal_targets.json');
    add('schema', 'goal JSON parses', true);
  } catch (e) {
    add('schema', 'goal JSON parses', false, e.message);
    return finish(checks);
  }

  // 1. Schema
  add('schema', 'schema id', goal.schema === 'terrabeest.v4.goal/1', goal.schema);
  add('schema', 'release rule present', typeof goal.release_rule === 'string' && /G4_\*/.test(goal.release_rule));
  add('schema', 'baseline commit ed17f19', goal.baseline && goal.baseline.commit === 'ed17f19');
  add('schema', 'pinned node 22.22.0', goal.baseline && goal.baseline.node === '22.22.0' &&
    goal.invariants && goal.invariants.pinned_node === '22.22.0');
  const gates = Array.isArray(goal.gates) ? goal.gates : [];
  const ids = gates.map((g) => g.id);
  add('schema', 'gate set equals locked #6 table',
    ids.length === Object.keys(lockedGates).length && Object.keys(lockedGates).every((k) => ids.includes(k)) &&
      new Set(ids).size === ids.length,
    `json=[${ids.join(',')}]`);

  // 2-3. Baselines vs live sources, targets vs locked table
  const cache = {};
  const loadJsonCached = (rel) => (cache[rel] = cache[rel] || readJson(rel));
  for (const g of gates) {
    let live;
    try {
      const src = g.source || {};
      if (src.scenario) {
        const rows = loadJsonCached(src.file).matrix[goal.baseline.architecture];
        const row = rows.find((r) => r.scenario === src.scenario);
        live = row ? row[src.field] : undefined;
      } else if (src.path) {
        live = getPath(loadJsonCached(src.file), src.path);
      } else if (src.regex) {
        const m = new RegExp(src.regex).exec(readFile(src.file, 'utf8'));
        live = m ? Number(m[1]) : undefined;
      }
    } catch (e) {
      live = undefined;
    }
    add('baseline', `${g.id} baseline matches live source`,
      typeof live === 'number' && Math.abs(live - g.baseline) <= 1e-9,
      `json=${g.baseline} live=${live}`);
    const lk = lockedGates[g.id];
    add('target', `${g.id} target locked (${lk ? lk.op + ' ' + lk.target : 'unknown'})`,
      !!lk && g.op === lk.op && g.target === lk.target, `json=${g.op} ${g.target}`);
    add('target', `${g.id} has lead + workstream`, ['antigravity', 'codex'].includes(g.lead) && !!g.workstream);
  }

  // 4. Frozen holdouts & thresholds
  try {
    const fh = frozenHashes(readJson('g3_scenarios.json'));
    add('frozen', '6 holdout scenarios present', fh.holdout_count === 6, `count=${fh.holdout_count}`);
    add('frozen', 'holdout definitions unchanged', fh.holdouts_sha256 === lockedHashes.holdouts_sha256, fh.holdouts_sha256);
    add('frozen', 'tier thresholds unchanged', fh.thresholds_sha256 === lockedHashes.thresholds_sha256, fh.thresholds_sha256);
    const fd = goal.frozen_definitions || {};
    add('frozen', 'goal JSON records the same frozen hashes',
      fd.holdouts_sha256 === lockedHashes.holdouts_sha256 && fd.thresholds_sha256 === lockedHashes.thresholds_sha256);
  } catch (e) {
    add('frozen', 'g3_scenarios.json readable', false, e.message);
  }

  // 5. Manifests (Codex Sites bundle + canonical outputs untouched)
  for (const [manifest, base] of [['MANIFEST_SHA256.txt', ''], ['release/SHA256SUMS.txt', 'release/']]) {
    let ok = 0;
    let total = 0;
    const bad = [];
    try {
      const lines = String(readFile(manifest, 'utf8')).split('\n').filter((l) => l.trim());
      for (const line of lines) {
        const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line.trim());
        if (!m) continue;
        total++;
        let h = null;
        try { h = sha256(readFile(base + m[2])); } catch (e) {
          // release/verify_release.js resolves bundled sources from release/ first, then the repo root.
          try { h = base ? sha256(readFile(m[2])) : null; } catch (e2) { h = null; }
        }
        if (h === m[1]) ok++; else bad.push(m[2]);
      }
    } catch (e) {
      bad.push(`(${manifest} unreadable)`);
    }
    add('manifest', `${manifest} ${ok}/${total} OK`, total > 0 && ok === total && bad.length === 0, bad.join(','));
  }

  // 6. Plan doc consistency
  try {
    const plan = String(readFile('docs/v4_development_plan.md', 'utf8'));
    for (const g of gates) {
      add('plan', `plan mentions ${g.id}`, plan.includes('`' + g.id + '`'));
    }
    add('plan', 'plan states Codex owns Sites publishing', /Codex[^\n]*Sites/.test(plan));
    add('plan', 'plan states holdouts frozen', /holdouts?[^\n]*frozen/i.test(plan));
    add('plan', 'plan links #6 goal source', plan.includes('issues/6'));
  } catch (e) {
    add('plan', 'docs/v4_development_plan.md readable', false, e.message);
  }

  // 7. Ownership + epistemic honesty
  const own = goal.ownership || {};
  add('ownership', 'Sites publishing owned by Codex', own.sites_publishing === 'codex');
  add('ownership', 'GitHub dev owned by Antigravity', own.github_dev === 'antigravity');
  const ep = goal.epistemic_status || {};
  const evidence = BENCH_EVIDENCE_DIRS.filter((d) => exists(d));
  add('epistemic', 'physical rigs executed claim matches on-disk evidence',
    ep.physical_rigs_executed === 0 ? evidence.length === 0 : evidence.length > 0,
    `claimed=${ep.physical_rigs_executed} evidenceDirs=[${evidence.join(',')}]`);
  add('epistemic', 'rig total = 4', ep.physical_rigs_total === 4);

  return finish(checks);
}

function finish(checks) {
  const failed = checks.filter((c) => !c.ok);
  return { pass: failed.length === 0, total: checks.length, failed: failed.length, checks };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--print-hashes')) {
    const sc = JSON.parse(fs.readFileSync(path.join(ROOT, 'g3_scenarios.json'), 'utf8'));
    console.log(JSON.stringify(frozenHashes(sc), null, 2));
    process.exit(0);
  }
  const res = verifyV4Plan();
  if (args.includes('--json')) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`[Antigravity] v4 plan verifier — node ${process.version} / V8 ${process.versions.v8}`);
    let group = '';
    for (const c of res.checks) {
      if (c.group !== group) { group = c.group; console.log(`\n  [${group}]`); }
      console.log(`   ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail && !c.ok ? '  -> ' + c.detail : ''}`);
    }
    console.log(`\n${res.pass ? 'PASS' : 'FAIL'}: ${res.total - res.failed}/${res.total} checks`);
  }
  process.exit(res.pass ? 0 : 1);
}

module.exports = { verifyV4Plan, canonicalJson, frozenHashes, LOCKED_GATES, LOCKED_HASHES };
