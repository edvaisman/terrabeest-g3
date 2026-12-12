#!/usr/bin/env node
'use strict';
// Isolate the effect of the rocker, pack position, rigid-pad damping and pilot
// settings on the canonical +10° climb and a second, unscored +7° incline.
const assert = require('node:assert/strict');
const {evaluateRun} = require('../g3_runner');
const {scenarios} = require('../g3_scenarios.json');
const {overrides} = require('./v4_candidate');
assert.equal(process.version, 'v22.22.0');
const ref = scenarios.find(sc => sc.id === 'CORE_04_Uphill10');
const groups = [
  ['ground_c'],
  ['regen_k','regen_c'],
  ['boot_lift_thresh','boot_lift_span','pole_lift_thresh','pole_lift_span']
];
for (const grade of [10, 7]) {
  const sc = grade === 10 ? ref : {...ref, id:'PROBE_Up7', split:'probe', name:'Unscored +7 deg',
    short:'+7 deg', terrain:{...ref.terrain, gradeDeg:grade}};
  for (const mode of ['8a','8b']) {
    const proposal = overrides(sc, mode);
    function report(label, params) {
      const r = evaluateRun('G3_RegenDist', sc, 0.0005, params).summary;
      console.log(JSON.stringify({ grade, mode, label, params, support:r.meanExtGndPct,
        W:r.invWposW, hip:r.meanHipUpN, L5:r.meanL5S1N, energyErr:r.maxEerrPct,
        forceErr:r.maxForceBalPct, detached:r.forceWhileDetached,
        collisions:r.collObs+r.collHuman+r.collArmPod, route:r.routeDistM,
        flags:grade === 10 ? r.fails : null }));
    }
    for (let mask = 0; mask <= 7; mask++) {
      const params = {pack_com_aft_offset:proposal.pack_com_aft_offset};
      groups.forEach((keys,i) => {
        if (mask & (1 << i)) for (const k of keys) params[k] = proposal[k];
      });
      if (mask === 7) assert.deepEqual(params,proposal);
      const label = ['D','R','P'].filter((_,i) => mask & (1 << i)).join('') || '-';
      report(label, params);
    }
    if (mode === '8a') {
      report('restore stiffness', {...proposal, regen_k:11000});
      report('restore damping', {...proposal, regen_c:6});
    }
  }
}
