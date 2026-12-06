#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { spawnSync } = require('node:child_process');
const { parseArgs } = require('node:util');

const root = path.resolve(__dirname, '..');
const sentinelRuns = [
  ['G3_RegenDist', 'CORE_01_Level60s'],
  ['G3_RegenDist', 'HOLD_05_Light12kgBrisk'],
  ['G3_P5_Pneu', 'CORE_05_Downhill20'],
];
const replayFiles = [
  ['g3_results_summary.json', ['generatedAt', 'runtimeSec']],
  ['g3_results_raw.json', ['generatedAt']],
  ['g3_waterfall.json', []],
];

function readJson(directory, file) {
  return JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
}

function display(value) {
  if (value === undefined) return '<missing>';
  if (typeof value === 'number') return String(value);
  const json = JSON.stringify(value);
  return json.length <= 160 ? json : `${json.slice(0, 157)}...`;
}

function compare(expected, actual, location, difference) {
  if ((typeof actual === 'number' && !Number.isFinite(actual)) ||
      (typeof expected === 'number' && !Number.isFinite(expected))) {
    difference(location, expected, actual, 'nonfinite value');
    return;
  }
  // JSON stores both signs of zero as 0. Compare live sentinel numbers on that basis.
  if (expected === actual) return;

  if (expected === null || actual === null || typeof expected !== 'object' ||
      typeof actual !== 'object' || Array.isArray(expected) !== Array.isArray(actual)) {
    difference(location, expected, actual, 'value or shape differs');
    return;
  }

  if (Array.isArray(expected)) {
    if (expected.length !== actual.length) {
      difference(`${location}.length`, expected.length, actual.length, 'array length differs');
    }
    for (let i = 0; i < Math.max(expected.length, actual.length); i++) {
      compare(expected[i], actual[i], `${location}[${i}]`, difference);
    }
    return;
  }

  for (const key of Object.keys(expected)) {
    const childLocation = `${location}.${key}`;
    if (Object.hasOwn(actual, key)) compare(expected[key], actual[key], childLocation, difference);
    else difference(childLocation, expected[key], undefined, 'missing field');
  }
  for (const key of Object.keys(actual)) {
    if (!Object.hasOwn(expected, key)) {
      difference(`${location}.${key}`, undefined, actual[key], 'unexpected field');
    }
  }
}

function check(label, expected, actual) {
  const detailLimit = 25;
  let count = 0;
  compare(expected, actual, label, (location, frozen, live, reason) => {
    count++;
    if (count <= detailLimit) {
      console.error(`Difference at ${location} (${reason}). Expected ${display(frozen)}, got ${display(live)}.`);
    }
  });
  if (!count) console.log(`[MATCH] ${label}`);
  else console.error(`[DIFF] ${label} has ${count} difference(s), showing ${Math.min(count, detailLimit)}.`);
  return count === 0;
}

function checkSentinels() {
  const { evaluateRun } = require('../g3_runner.js');
  const { scenarios } = readJson(root, 'g3_scenarios.json');
  const { matrix } = readJson(root, 'g3_results_summary.json');

  return sentinelRuns.map(([arch, id]) => {
    const scenario = scenarios.find(entry => entry.id === id);
    const frozen = matrix[arch]?.find(row => row.scenario === id);
    if (!scenario || !frozen) throw new Error(`Missing scenario or frozen row for ${arch}/${id}.`);
    const { summary } = evaluateRun(arch, scenario, 0.0005);
    return check(`${arch}/${id}`, frozen, summary);
  }).every(Boolean);
}

function runInCopy(directory, script) {
  console.log(`[REPLAY] ${script}`);
  const result = spawnSync(process.execPath, [...process.execArgv, script], {
    cwd: directory,
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const output = [result.stdout, result.stderr].filter(Boolean).join('\n').trim();
    throw new Error(`${script} exited with ${result.signal ?? result.status}.\n${output}`);
  }
}

function checkFullReplay() {
  const directory = fs.mkdtempSync(path.join(tmpdir(), 'terrabeest-frozen-replay-'));
  try {
    const inputs = ['g3_physics.js', 'g3_scenarios.json', 'g3_runner.js', 'g3_waterfall.js'];
    for (const file of inputs) fs.copyFileSync(path.join(root, file), path.join(directory, file));
    runInCopy(directory, 'g3_runner.js');
    runInCopy(directory, 'g3_waterfall.js');

    return replayFiles.map(([file, runMetadata]) => {
      const expected = readJson(root, file);
      const actual = readJson(directory, file);
      for (const field of runMetadata) {
        delete expected[field];
        delete actual[field];
      }
      return check(file, expected, actual);
    }).every(Boolean);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

function main() {
  const { values } = parseArgs({ options: {
    full: { type: 'boolean' },
    'diagnostic-runtime': { type: 'boolean' },
    help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log('Usage: node tools/verify_frozen_replay.js [--full] [--diagnostic-runtime]');
    return 0;
  }

  const pinned = fs.readFileSync(path.join(root, '.nvmrc'), 'utf8').trim();
  const diagnostic = values['diagnostic-runtime'];
  const runtime = `Node ${process.versions.node}, V8 ${process.versions.v8}, ${process.platform}/${process.arch}`;
  console.log(`[${diagnostic ? 'DIAGNOSTIC' : 'REPLAY'}] ${runtime}`);
  if (!diagnostic && process.versions.node !== pinned) {
    console.error(`Frozen replay requires Node ${pinned}. Use --diagnostic-runtime to inspect drift on this runtime.`);
    return 2;
  }

  const matches = values.full ? checkFullReplay() : checkSentinels();
  if (!matches) return 1;
  if (diagnostic) console.log('Diagnostic comparison matched the archived values.');
  else console.log('[PASS] Frozen benchmark replay matched the archived values.');
  return 0;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exitCode = 1;
}
