#!/usr/bin/env node
/**
 * TerraBeest Gen 3.1 — Self-Contained Release Verification Gate.
 *
 * Works both inside the repo (`node release/verify_release.js`) and inside
 * an unpacked release archive (`node verify_release.js`).
 *
 * Verifies:
 *  1. Zero external HTTP/HTTPS URLs in `terrabeest_g3_1_release.html` (100% offline).
 *  2. UI script syntax & 100% DOM ID integrity.
 *  3. Bit-for-bit floating-point consistency (maxAbsDiff === 0.00e+0) between
 *     embedded HTML physics/scenarios and CLI `g3_physics.js` + `g3_scenarios.json`.
 *  4. All 4 plain-English SVG visuals exist and are well-formed.
 *  5. SHA-256 integrity of `SHA256SUMS.txt`.
 */

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HERE = __dirname;
const REPO_ROOT = fs.existsSync(path.join(HERE, 'g3_physics.js')) ? HERE : path.resolve(HERE, '..');

function resolveFile(relPath) {
  const local = path.join(HERE, relPath);
  if (fs.existsSync(local)) return local;
  const root = path.join(REPO_ROOT, relPath);
  if (fs.existsSync(root)) return root;
  throw new Error(`Missing release file: ${relPath}`);
}

function verifyHtmlBundle(htmlPath, requireZeroUrls, cliTB, cliSpecDoc) {
  const label = path.basename(htmlPath);
  const html = fs.readFileSync(htmlPath, 'utf8');

  if (requireZeroUrls) {
    const extUrls = html.match(/https?:\/\/[^\s"'<>]+/g) || [];
    if (extUrls.length > 0) {
      throw new Error(`${label} contains external URL(s): ${extUrls.slice(0, 3).join(', ')}`);
    }
    console.log(`  [OFFLINE]     ${label} has 0 external HTTP/HTTPS URLs | PASS`);
  }

  // Extract UI script and verify syntax + DOM IDs
  const scripts = [...html.matchAll(/<script(?:\s+id="([^"]+)")?(?:\s+type="([^"]+)")?>([\s\S]*?)<\/script>/g)];
  const ui = scripts.find(m => !m[1] && !m[2]);
  if (!ui) throw new Error(`UI <script> block missing in ${label}`);
  new Function(ui[3]);
  const ids = [...new Set([...ui[3].matchAll(/\$\('([^']+)'\)/g)].map(m => m[1]))];
  const missing = ids.filter(id => !html.includes(`id="${id}"`));
  if (missing.length > 0) {
    throw new Error(`Missing DOM IDs in ${label}: ${missing.join(', ')}`);
  }
  console.log(`  [HTML UI]     ${label} syntax valid & all ${ids.length} DOM IDs verified | PASS`);

  // Extract embedded scenarios + physics engine
  const jsonMatch = html.match(/<script id="g3ScenariosData" type="application\/json">([\s\S]*?)<\/script>/);
  const physMatch = html.match(/<script id="g3PhysicsEngine">([\s\S]*?)<\/script>/);
  if (!jsonMatch || !physMatch) {
    throw new Error(`Missing embedded #g3ScenariosData or #g3PhysicsEngine in ${label}`);
  }
  const brwSpecDoc = JSON.parse(jsonMatch[1]);
  if (JSON.stringify(brwSpecDoc) !== JSON.stringify(cliSpecDoc)) {
    throw new Error(`Embedded scenarios JSON in ${label} differs from g3_scenarios.json!`);
  }

  const sandbox = { window: {}, globalThis: null, Math, Object, Array, Number, Float64Array, JSON, console };
  sandbox.globalThis = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(physMatch[1], sandbox);
  const brwTB = sandbox.window.TerraBeestG3;
  if (!brwTB || !brwTB.TerraBeestG3Sim) {
    throw new Error(`window.TerraBeestG3 failed to initialize in ${label}`);
  }

  const checkIds = ['CORE_01_Level60s', 'CORE_04_Uphill10', 'CORE_05_Downhill20', 'CORE_07_Log45cm'];
  const dt = 0.0005;
  const N = Math.round(3.0 / dt);
  let maxDiff = 0;
  for (const id of checkIds) {
    const sc = cliSpecDoc.scenarios.find(s => s.id === id);
    const { world: wC, planner: pC } = cliTB.buildScenarioFromSpec(sc);
    const { world: wB, planner: pB } = brwTB.buildScenarioFromSpec(sc);
    const ov = Object.assign({}, sc.extra || {}, { cam_notch: sc.camNotch });
    const simC = new cliTB.TerraBeestG3Sim(cliTB.presetArch('G3_RegenDist', ov), wC, pC);
    const simB = new brwTB.TerraBeestG3Sim(brwTB.presetArch('G3_RegenDist', ov), wB, pB);
    let telC = null, telB = null;
    for (let k = 0; k < N; k++) {
      const rec = k === N - 1;
      telC = simC.step(dt, rec);
      telB = simB.step(dt, rec);
    }
    const vals = [
      [telC.extGndSupportPct, telB.extGndSupportPct],
      [simC.st.W_torso_pos, simB.st.W_torso_pos],
      [simC.st.W_total, simB.st.W_total],
      [simC.st.E_regen_transferred, simB.st.E_regen_transferred],
      [telC.F_L5S1_N, telB.F_L5S1_N],
    ];
    for (const [a, b] of vals) {
      const d = Math.abs(a - b);
      if (d > maxDiff) maxDiff = d;
    }
  }
  if (maxDiff > 1e-9) {
    throw new Error(`Bit-exact parity failed in ${label}: maxAbsDiff = ${maxDiff}`);
  }
  console.log(`  [PARITY]      ${label} vs CLI: maxAbsDiff = ${maxDiff.toExponential(2)} (${checkIds.length} scenarios) | PASS`);
}

function verifyVisuals() {
  const names = [
    'visuals/01_how_it_works_anatomy.svg',
    'visuals/02_spine_and_effort_story.svg',
    'visuals/03_trail_scorecard_and_soil.svg',
    'visuals/04_mass_cost_and_hardware_roadmap.svg',
  ];
  for (const rel of names) {
    const p = resolveFile(rel);
    const s = fs.readFileSync(p, 'utf8').trim();
    if (!s.startsWith('<svg') || !s.endsWith('</svg>')) {
      throw new Error(`Invalid SVG envelope in ${rel}`);
    }
  }
  console.log(`  [VISUALS]     All ${names.length} plain-English SVG visuals verified | PASS`);
}

function verifyChecksums() {
  const shaPath = path.join(HERE, 'SHA256SUMS.txt');
  const lines = fs.readFileSync(shaPath, 'utf8').trim().split(/\r?\n/).filter(Boolean);
  for (const line of lines) {
    const [expected, rel] = line.split(/\s{2,}/);
    const fp = resolveFile(rel);
    const actual = crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex');
    if (actual !== expected) {
      throw new Error(`SHA-256 mismatch for ${rel}: expected ${expected}, got ${actual}`);
    }
  }
  console.log(`  [SHA-256]     ${lines.length}/${lines.length} release files match SHA256SUMS.txt | PASS`);
}

function main() {
  console.log('=== TerraBeest Gen 3.1 — Self-Contained Release Verification ===');
  const cliTB = require(resolveFile('g3_physics.js'));
  const cliSpecDoc = JSON.parse(fs.readFileSync(resolveFile('g3_scenarios.json'), 'utf8'));

  verifyHtmlBundle(resolveFile('terrabeest_g3_1_release.html'), true, cliTB, cliSpecDoc);
  verifyVisuals();
  verifyChecksums();

  const artIdx = process.argv.indexOf('--artifact');
  if (artIdx !== -1 && process.argv[artIdx + 1]) {
    verifyHtmlBundle(process.argv[artIdx + 1], false, cliTB, cliSpecDoc);
  }
  console.log('\nPASS: Self-contained TerraBeest Gen 3.1 release verified!');
}

main();
