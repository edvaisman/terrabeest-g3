#!/usr/bin/env node
'use strict';

// Unscored matched descents. Geometry is selected before walking and never
// depends on patch position, route ID, simulated forces or benchmark results.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const { probe, descent } = require('./gen4_terrain_stability');
const { overrides } = require('./v4_candidate');

const reference = 'stock + trim';
const split = { boot_stirrup_aft: -0.030, boot_pivot_x: -0.005 };
const wide = { ...split, boot_pivot_y: 0.260 };
const geometry = {
  [reference]: {},
  heel: { boot_stirrup_aft: -0.050 },
  pivot: { boot_pivot_x: 0.015, boot_pivot_y: 0.260 },
  split, wide, lowLoss: { ...wide, ground_c: 15 },
};

function designChanges(spec, design) {
  assert.ok(Object.hasOwn(geometry, design), 'unknown descent geometry');
  // Take only the pack position from RFC #23. Leave the stock 7/3 N pilots,
  // 11 kN/m R1 and existing pod shift intact in every case.
  const { pack_com_aft_offset } = overrides(spec);
  return { pack_com_aft_offset, ...(spec.camNotch === 0 ? geometry[design] : {}) };
}

function routes() {
  const earlier = descent(-15, true);
  earlier.id += '_early';
  earlier.terrain.iceZone = [3.7, 4.1];
  return [
    descent(-12, false), descent(-15, false), descent(-18, false),
    descent(-20, false), descent(-15, false, 32),
    descent(-12, true), descent(-15, true), descent(-18, true),
    descent(-15, true, 32), earlier,
  ];
}

function measure(spec, design, dt) {
  let unloaded = 0, current = 0, longest = 0, detached = 0;
  const row = probe(spec, 'gen31', designChanges(spec, design), dt, t => {
    // A light contact at ≤15 N is below the bench study's loaded-contact cutoff.
    if (t.gFn.every(force => force <= 15)) {
      unloaded++;
      longest = Math.max(longest, ++current);
    } else current = 0;
    if (!t.bootAttached.every(Boolean) || !t.handAttached.every(Boolean)) detached++;
  });
  return { ...row, design, unloadedMs: unloaded * row.dtMs,
    longestUnloadedMs: longest * row.dtMs, unattachedMs: detached * row.dtMs };
}

function run() {
  const cases = routes();
  assert.equal(new Set(cases.map(s => s.id)).size, cases.length);
  const rows = [];
  for (const spec of cases) {
    for (const design of Object.keys(geometry)) rows.push(measure(spec, design, 0.0005));
    for (const design of [reference, 'split', 'wide']) rows.push(measure(spec, design, 0.00025));
  }
  const inputSHA256 = {};
  for (const file of ['../g3_physics.js', './gen4_terrain_stability.js', './v4_candidate.js', './gen4_descent_geometry.js']) {
    inputSHA256[file] = createHash('sha256').update(readFileSync(require.resolve(file))).digest('hex');
  }
  return {
    runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
    inputSHA256, geometry, cases, rows,
  };
}

if (require.main === module) {
  assert.equal(process.versions.node, readFileSync(join(__dirname, '..', '.nvmrc'), 'utf8').trim());
  console.log(JSON.stringify(run(), null, 2));
}

module.exports = { routes, designChanges, measure };
