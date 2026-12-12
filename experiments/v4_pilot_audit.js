#!/usr/bin/env node
'use strict';

// RFC #23. Synchronous observer on the existing runner with no solver edits.
const TB = require('../g3_physics');
const { evaluateRun } = require('../g3_runner');
const { scenarios } = require('../g3_scenarios.json');
const { overrides } = require('./v4_candidate');
const { runCampaignA, runCampaignB } = require('./mc_robustness');
const { SOILS, TIP_CONFIGS } = require('./deformable_soil_study');

const SEED = 0x54423331;
const MODES = ['baseline', 'dual', 'pilot'];
const DT = 0.0005;

function proposal(sc, mode) {
  if (mode === 'baseline') return {};
  const p = overrides(sc);
  if (mode === 'pilot') return Object.fromEntries(Object.entries(p).filter(([k]) => k.includes('_lift_')));
  if (mode !== 'dual') throw Error('Unknown audit mode');
  // Center the original packing error and manufacturing perturbation on the new design.
  if (sc.extra?.pack_com_aft_offset !== undefined) {
    p.pack_com_aft_offset = +(p.pack_com_aft_offset + sc.extra.pack_com_aft_offset - 0.030).toFixed(4);
  }
  if (sc.extra?.regen_k !== undefined) p.regen_k = +(p.regen_k * sc.extra.regen_k / 11000).toFixed(1);
  return p;
}

function counter() {
  return { swing: 0, detached: 0, fault: 0, descent: 0, unloaded: 0, loaded: 0,
    loadedSlip: 0, loadedFree: 0, loadedSlipOrFree: 0, firstLoss: null };
}

// One event per downward crossing of the pilot lock boundary. Look for
// mechanical release during that episode, not just on its first tick.
class Watch {
  constructor() {
    this.closed = [true, true, true, true];
    this.active = [null, null, null, null];
    this.counts = { boot: counter(), pole: counter() };
  }
  observe(tel, cmd, alpha, p, time) {
    for (let i = 0; i < 4; ++i) {
      const wasClosed = this.closed[i];
      this.closed[i] = alpha[i] > 0.85;
      if (this.closed[i]) {
        this.active[i] = null;
        continue;
      }
      const attached = i < 2 ? tel.bootAttached[i] : tel.handAttached[i - 2];
      const fault = (p.jam_strut_idx === i && time >= p.jam_start_time) ||
                    (p.cable_snap_idx === i && time >= p.cable_snap_time);
      const why = !tel.engaged || !attached ? 'detached' : fault ? 'fault' :
        cmd.inSwing[i] ? 'swing' : tel.alphaDesc <= 0.85 ? 'descent' :
        tel.gFn[i] > 15 ? 'loaded' : 'unloaded';
      const count = i < 2 ? this.counts.boot : this.counts.pole;
      if (wasClosed) {
        count[why]++;
        if (why === 'loaded') this.active[i] = { time, slip: false, free: false };
      }
      if (why !== 'loaded') this.active[i] = null;
      const event = this.active[i];
      if (!event) continue;
      const state = tel.strutState[i];
      if (state !== 'SLIP' && state !== 'FREE') continue;
      if (!event.slip && !event.free) {
        count.loadedSlipOrFree++;
        count.firstLoss ??= { strut: i, commandS: +event.time.toFixed(4),
          lossS: +time.toFixed(4), groundN: +tel.gFn[i].toFixed(2), state };
      }
      if (state === 'SLIP' && !event.slip) { count.loadedSlip++; event.slip = true; }
      if (state === 'FREE' && !event.free) { count.loadedFree++; event.free = true; }
    }
  }
}

// Install a temporary subclass for this synchronous batch only. The canonical
// evaluateRun still sees its own 100 Hz samples and applies its own verdicts.
function withObserver(run) {
  const Sim = TB.TerraBeestG3Sim;
  let watch;
  class ObservedSim extends Sim {
    constructor(...args) {
      super(...args);
      watch = this.watch = new Watch();
      const command = this.planner.command.bind(this.planner);
      this.planner.command = (...a) => (this.cmd = command(...a));
    }
    step(dt, record = true) {
      const time = this.st.t;
      const tel = super.step(dt, true);
      this.watch.observe(tel, this.cmd, this.st.pilotAlpha, this.P, time);
      return record ? tel : null;
    }
  }
  TB.TerraBeestG3Sim = ObservedSim;
  try {
    return run((sc, ov) => {
      const { summary } = evaluateRun('G3_RegenDist', sc, DT, ov);
      return { summary, events: watch.counts };
    });
  } finally {
    TB.TerraBeestG3Sim = Sim;
  }
}

function soilCases() {
  const matrix = [];
  for (const [id, keys, tips, duration] of [
    ['CORE_01_Level60s', Object.keys(SOILS), 3, 15],
    ['CORE_04_Uphill10', ['firm_loam', 'loose_scree'], 3, 15],
    ['HOLD_03_WetMudDesc22', ['wet_clay_mud'], 4, 16],
  ]) {
    const base = scenarios.find(sc => sc.id === id);
    for (const key of keys) for (const tip of Object.keys(TIP_CONFIGS).slice(0, tips)) {
      const sc = structuredClone(base);
      sc.duration = duration;
      sc.id = id + '/' + key + '/' + tip;
      sc.terrain.soilModel = 'bekker';
      sc.terrain.soil = { ...SOILS[key], ...TIP_CONFIGS[tip] };
      matrix.push(sc);
    }
  }
  return matrix;
}

function campaign(mode, quick = false) {
  return withObserver(simulate => {
    const rows = [];
    function run(arch, sc, dt) {
      if (arch !== 'G3_RegenDist' || dt !== DT) throw Error('Unexpected MC architecture or timestep');
      const ov = proposal(sc, mode);
      const { summary: s, events } = simulate(sc, ov);
      const soil = sc.terrain.soilModel === 'bekker';
      rows.push({ id: sc.id, group: soil ? 'soil' : sc.split, ov, events,
        ...(!soil && { passed: s.passed, fails: s.fails }),
        supportPct: s.meanExtGndPct, Wpos: s.invWposW, pkHipZ: s.pkHipZ,
        collisions: s.collObs + s.collArmPod + s.collHuman, reachViolPct: s.reachViolPct,
        forceWhileDetached: s.forceWhileDetached, maxForceBalPct: s.maxForceBalPct });
      return { summary: s };
    }
    const b = runCampaignB(quick ? [1, 1, 1] : [20, 15, 15], SEED, run);
    const a = runCampaignA(quick ? 1 : 100, SEED, run);
    for (const sc of soilCases()) {
      if (quick && !/Level60s\/firm_loam\/scree_plate|Uphill10\/loose_scree\/scree_plate|WetMudDesc22\/wet_clay_mud\/basket_lug/.test(sc.id)) continue;
      run('G3_RegenDist', sc, DT);
    }
    return { mode, roughPass: a.tierPassed, slipPass: b.passed, rows };
  });
}

if (require.main === module) {
  const quick = process.argv.includes('--quick');
  const mode = process.argv.find(a => a.startsWith('--mode='))?.slice(7);
  if (process.version !== 'v22.22.0') throw Error('Use the pinned Node v22.22.0 runtime.');
  for (const selected of mode ? [mode] : MODES) {
    const result = campaign(selected, quick);
    console.log(JSON.stringify({ node: process.version, v8: process.versions.v8, quick, seed: SEED, dt: DT, ...result }));
  }
}

module.exports = { proposal, Watch, withObserver, soilCases, campaign };
