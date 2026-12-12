#!/usr/bin/env node
'use strict';
// Replay full-duration routes at three step sizes with the pre-walk detent fixed.
const assert = require('node:assert/strict');
const { scenarios } = require('../g3_scenarios.json');
const { evaluateRun } = require('../g3_runner');
const { overrides } = require('./v4_candidate');
assert.equal(process.versions.node, '22.22.0');
for (const i of [3,4,10,11,0]) {
  const sc = scenarios[i];
  const config = overrides(sc);
  for (const ms of [0.5, 0.25, 0.125]) {
    const r = evaluateRun('G3_RegenDist', sc, ms / 1000, config).summary;
    console.log(JSON.stringify({ id: sc.id, ms, support: r.meanExtGndPct, effort: r.invWposW,
      hip: r.pkHipZ, energy: r.maxEerrPct, force: r.maxForceBalPct,
      collisions: r.collObs + r.collHuman + r.collArmPod, passed: r.passed, fails: r.fails }));
  }
}
