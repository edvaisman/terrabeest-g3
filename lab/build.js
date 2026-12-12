#!/usr/bin/env node
// Build a self-contained research tool without changing the signed Gen 3.1 release.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const base = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.resolve(base, file), 'utf8');

function fragment(source, from, until) {
  const start = source.indexOf(from);
  const end = source.indexOf(until, start + from.length);
  if (start === -1 || end === -1) throw Error(`Missing template section at ${from}`);
  return source.slice(start, end);
}

function replaceOnce(source, anchor, replacement) {
  const parts = source.split(anchor);
  if (parts.length !== 2) throw Error(`Expected one instance of ${anchor}`);
  return parts.join(replacement);
}

function build(candidatePath = 'experiments/v4_candidate.js') {
  const template = read('release/terrabeest_g3_1_release.html');
  const section = (from, to) => fragment(template, from, to);
  const css = section('<style>', '</style>') + '\n' + read('lab/style.css') + '\n</style>';
  const embeds = [
    ['g3ScenariosData', read('g3_scenarios.json')],
    ['g3PhysicsEngine', read('g3_physics.js')],
    ['v4Candidate', read(candidatePath)],
    ['v4Run', read('lab/run.js')],
  ];
  const manifest = {};
  const scripts = embeds.map(([id, source]) => {
    if (/<\/script/i.test(source)) throw Error(`Unsafe embed in ${id}`);
    manifest[id] = createHash('sha256').update(source).digest('hex');
    const type = id === 'g3ScenariosData' ? ' type="application/json"' : '';
    return `<script id="${id}"${type}>${source}</script>`;
  }).join('\n');

  // Reuse the standalone viewer's projector, force overlays, camera and charts.
  const viewer = [
    section('const TB = window.TerraBeestG3;', 'let playing = true;'),
    section('function populateScenarios()', 'function syncSlidersToScenario'),
    section('function updateSliderReadouts()', 'function currentOverrides'),
    section('function project3D(', 'function updateReadouts()'),
    section('for (const cv of [cvMain, cvCmp])', "$('btnJumpSim').addEventListener"),
    section('function downloadBlob(', "$('btnExportJson').addEventListener"),
  ].join('\n');
  const app = replaceOnce(read('lab/app.js'), '/* VIEWER */', viewer);
  const controls = section('<!-- Right Controls Column -->', '</section>');
  const panel = replaceOnce(controls, 'Seesaw Spring Stiffness', 'Primary spring stiffness');
  const header = section('<!-- Simulator Transport', '<!-- Physical Validity Audit Ribbon -->');
  const transport = replaceOnce(replaceOnce(header, 'Exact Same Physics as CLI Benchmark',
    'Simulation only'), 'Toggle Compare to watch Gen 3.1 side-by-side against Gen 2.',
    'Both views use the same physical clock.');
  const bench = section('<!-- Main Simulator Workbench -->', '<!-- Strip Charts -->');
  const audit = section('<!-- Physical Validity Audit Ribbon -->', '<!-- Main Simulator Workbench -->');

  const html = read('lab/template.html');
  const slots = { css, transport, bench, panel, audit, scripts, app, manifest: JSON.stringify(manifest) };
  return Object.entries(slots).reduce((page, [key, value]) =>
    replaceOnce(page, `<!-- ${key} -->`, value), html);
}

if (require.main === module) {
  const [, , output, candidate] = process.argv;
  if (!output || !output.endsWith('.html')) throw Error('Usage: node lab/build.js OUTPUT.html [candidate.js]');
  const html = build(candidate && path.resolve(candidate));
  fs.writeFileSync(output, html, { flag: 'wx' });
  console.log(`Unreleased comparison lab · ${Buffer.byteLength(html)} bytes · ${output}`);
}
module.exports = { build };
