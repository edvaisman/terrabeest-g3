#!/usr/bin/env node
'use strict';

// Reduce paired runs without recomputing the trajectories. Read NDJSON on stdin.
const fs = require('node:fs');
const assert = require('node:assert/strict');

function summarize(batches) {
  const base = batches.find(b => b.mode === 'baseline');
  assert.ok(base, 'Include a baseline batch.');
  const ids = base.rows.map(r => r.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(batches.map(b => b.mode)).size, batches.length);
  const summary = [];
  for (const batch of batches) {
    for (const key of ['node', 'v8', 'quick', 'seed', 'dt']) {
      assert.equal(batch[key], base[key], 'Mismatched ' + key);
    }
    assert.deepEqual(batch.rows.map(r => r.id), ids, 'Mismatched trial IDs');
    const groups = new Map();
    for (const [i, row] of batch.rows.entries()) {
      const ref = base.rows[i];
      assert.equal(ref.group, row.group);
      if (!groups.has(row.group)) groups.set(row.group, {
        mode: batch.mode, group: row.group, trials: 0, pass: row.group === 'soil' ? null : 0,
        loaded: 0, slip: 0, free: 0, either: 0, affected: 0, newCases: [], regressions: [],
      });
      const g = groups.get(row.group);
      g.trials++;
      if (row.passed) g.pass++;
      if (ref.passed && !row.passed) g.regressions.push(row.id);
      let losses = 0, prior = 0;
      for (const limb of ['boot', 'pole']) {
        const event = row.events[limb];
        g.loaded += event.loaded;
        g.slip += event.loadedSlip;
        g.free += event.loadedFree;
        losses += event.loadedSlipOrFree;
        prior += ref.events[limb].loadedSlipOrFree;
      }
      g.either += losses;
      if (losses > 0) g.affected++;
      if (losses && !prior) g.newCases.push(row.id);
    }
    summary.push(...groups.values());
  }
  return { quick: base.quick, seed: base.seed, summary };
}

if (require.main === module) {
  const batches = fs.readFileSync(0, 'utf8').trim().split(/\r?\n/).map(line => JSON.parse(line));
  console.log(JSON.stringify(summarize(batches), null, 2));
}
module.exports = { summarize };
