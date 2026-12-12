#!/usr/bin/env node
'use strict';

// Sample every integration step. The runner's 5 Hz archive misses reversals.
const TB = require('../g3_physics');
const { scenarios } = require('../g3_scenarios.json');
const { SOILS } = require('../experiments/deformable_soil_study');
const dt = 0.0005;

// Fixed G4-8b from #22 for independent reproduction on the unmodified G3 branch.
// No change to the mass, inertia or contact law in this travel experiment.
const probe = {
  ground_c: 15, regen_k: 7500, regen_c: 3,
  boot_lift_thresh: 4, boot_lift_span: 4,
  pole_lift_thresh: 1.5, pole_lift_span: 2,
  pack_com_aft_offset: 0.015,
};

function trace(sc, overrides = probe) {
  const { world, planner } = TB.buildScenarioFromSpec(sc);
  const p = TB.presetArch('G3_RegenDist', { ...sc.extra, cam_notch: sc.camNotch, ...overrides });
  const sim = new TB.TerraBeestG3Sim(p, world, planner);
  const steps = Math.round(sc.duration / dt);
  const stats = ['boots', 'poles'].map(pair =>
    ({ pair, min_mm: Infinity, max_mm: -Infinity, peak_time_s: 0, beyond_steps: 0, bumper_entries: 0 }));
  const inBumper = [false, false];
  for (let i = 0; i < steps; i++) {
    sim.step(dt, false);
    for (let j = 0; j < 2; j++) {
      const q = sim.st.qRegen[j];
      if (!Number.isFinite(q)) throw new Error('Invalid rocker travel');
      const s = stats[j], beyond = Math.abs(q) > p.regen_max_q;
      if (Math.abs(q * 1000) > Math.max(-s.min_mm, s.max_mm)) s.peak_time_s = (i + 1) * dt;
      s.min_mm = Math.min(s.min_mm, q * 1000);
      s.max_mm = Math.max(s.max_mm, q * 1000);
      if (beyond) s.beyond_steps++;
      if (beyond && !inBumper[j]) s.bumper_entries++;
      inBumper[j] = beyond;
    }
  }
  return { id: sc.id, steps, stats };
}

function inputs() {
  const p = TB.presetArch('G3_RegenDist');
  return {
    node: process.version, v8: process.versions.v8, dt, probe,
    ground_k: p.ground_k, ground_c: p.ground_c, regen_max_q: p.regen_max_q,
    tip_kg: { boots: p.distal_boot_mass, poles: p.distal_pole_mass },
    soil_c: Object.fromEntries(Object.entries(SOILS).map(([key, spec]) => [key, spec.cSoil])),
  };
}

if (require.main === module) {
  const out = inputs();
  if (!process.argv.includes('--inputs-only')) {
    const routes = ['CORE_01_Level60s', 'CORE_07_Log45cm', 'HOLD_06_JamEject']
      .map(id => scenarios.find(sc => sc.id === id));
    out.baseline = routes.map(sc => trace(sc, {}));
    out.traces = routes.map(sc => trace(sc));
  }
  console.log(JSON.stringify(out, null, 2));
}
module.exports = { inputs, trace };
