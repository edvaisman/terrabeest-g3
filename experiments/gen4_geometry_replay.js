#!/usr/bin/env node
'use strict';

// Full reference suite for the two predeclared geometries. Keep rocker,
// damping, pilots, human model and friction at Gen 3.1 settings. Cost and
// mass of the additional adjustment mechanism are unresolved.
const assert = require('node:assert/strict');
const { isDeepStrictEqual } = require('node:util');
const { scenarios } = require('../g3_scenarios.json');
const { evaluateRun } = require('../g3_runner');
const { designChanges } = require('./gen4_descent_geometry');

function replay(sc, dt) {
  const ref = designChanges(sc, 'stock + trim');
  const geometry = designChanges(sc, 'split');
  const run = params => evaluateRun('G3_RegenDist', sc, dt, params).summary;
  const stock = run(ref);
  const split = isDeepStrictEqual(ref, geometry) ? stock : run(geometry);
  assert.equal(stock.dryMassKg, 4.18);
  assert.equal(split.dryMassKg, stock.dryMassKg);
  assert.equal(split.scenario, sc.id);
  return { id: sc.id, cam: sc.camNotch, mm: 1000 * ref.pack_com_aft_offset, stock, split };
}

if (require.main === module) {
  assert.equal(process.version, 'v22.22.0');
  const refine = process.argv.includes('--refine');
  for (const sc of scenarios) {
    if (refine && sc.camNotch !== 0) continue;
    for (const dt of (refine ? [0.00025, 0.000125] : [0.0005])) {
      const row = replay(sc, dt);
      if (refine) row.dtMs = dt * 1000;
      console.log(JSON.stringify(row));
    }
  }
}
