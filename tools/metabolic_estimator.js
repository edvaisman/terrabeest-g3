#!/usr/bin/env node
'use strict';

/**
 * TerraBeest Track C (RFC-C1) — Whole-Body Estimated Metabolic Cost & VO2 Post-Processor.
 *
 * Strictly separates exact simulated mechanical work (W+, W-) from estimated physiological
 * metabolic expenditure (Pandolf 1977 / Looney 2019 LCDA baseline + Margaria-Cavagna
 * positive/negative muscle efficiencies with explicit uncertainty bands).
 *
 * Read-only against g3_results_summary.json and g3_scenarios.json; does not modify solver physics.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function pandolfWatts(W, L, v, gradePct, eta = 1.0) {
  // Pandolf et al. (1977), J. Appl. Physiol. 43(4):577-581. Valid for level & uphill (G >= 0).
  const gPos = Math.max(0, gradePct);
  return 1.5 * W + 2.0 * (W + L) * Math.pow(L / W, 2) + eta * (W + L) * (1.5 * v * v + 0.35 * v * gPos);
}

function looneyLcdaWatts(massKg, v, gradePct) {
  // Looney et al. (2019), Med. Sci. Sports Exerc. 51(9):1954-1961 (covers downhill, level, uphill).
  const G = gradePct;
  const termGrade = 0.34 * v * G * (1 - Math.pow(1.05, 1 - Math.pow(1.1, G + 32)));
  const wPerKg = 1.44 + 1.94 * Math.pow(Math.max(0, v), 0.43) + 0.24 * Math.pow(Math.max(0, v), 4) + termGrade;
  return massKg * Math.max(1.2, wPerKg);
}

function toVo2(watts, bodyMassKg) {
  // Standard respiratory exchange conversion (~20.9 J per mL O2 at RER ~ 0.85).
  return (watts / 20.9) * (60.0 / bodyMassKg);
}

function estimateScenario(row, sc, bodyMassKg = 75.0) {
  const payKg = (sc.extra && sc.extra.payload_mass !== undefined) ? sc.extra.payload_mass : 25.0;
  const gradeDeg = (sc.terrain && sc.terrain.gradeDeg) || 0.0;
  const gradePct = 100.0 * Math.tan((gradeDeg * Math.PI) / 180.0);
  const v = (sc.hiker && sc.hiker.speed !== undefined) ? sc.hiker.speed : (row.routeDistM / sc.duration);

  const unloadedLcdaW = looneyLcdaWatts(bodyMassKg, v, gradePct);
  const convPackLcdaW = looneyLcdaWatts(bodyMassKg + payKg, v, gradePct);
  const unloadedPandolfW = gradePct >= 0 ? pandolfWatts(bodyMassKg, 0, v, gradePct) : null;
  const convPackPandolfW = gradePct >= 0 ? pandolfWatts(bodyMassKg, payKg, v, gradePct) : null;

  // Margaria (1968) / Cavagna mechanical-to-metabolic conversion (nominal & uncertainty bounds)
  const deltaNom = row.invWposW / 0.25 + row.invWnegW / 1.20;
  const deltaLow = row.invWposW / 0.28 + row.invWnegW / 1.40;
  const deltaHigh = row.invWposW / 0.22 + row.invWnegW / 1.00;

  // Postural stabilization sensitivity (erector spinae muscle load above unloaded 368 N upper torso)
  const unloadedL5 = 0.5 * bodyMassKg * 9.81;
  const excessL5 = Math.max(0, row.meanL5S1N - unloadedL5);
  const isoStabW = 0.015 * excessL5; // Conservative ~15 mW/N isometric lumbar/core stabilization estimate

  const tbNomW = unloadedLcdaW + deltaNom + isoStabW;
  const tbLowW = unloadedLcdaW + deltaLow + 0.5 * isoStabW;
  const tbHighW = unloadedLcdaW + deltaHigh + 1.5 * isoStabW;

  const convDeltaW = convPackLcdaW - unloadedLcdaW;
  const tbDeltaW = tbNomW - unloadedLcdaW;

  return {
    scenario: row.scenario,
    split: row.split,
    payloadKg: payKg,
    gradeDeg,
    speedMps: +v.toFixed(2),
    mechWposW: row.invWposW,
    mechWnegW: row.invWnegW,
    meanL5S1N: row.meanL5S1N,
    unloadedLcdaW: +unloadedLcdaW.toFixed(1),
    convPackLcdaW: +convPackLcdaW.toFixed(1),
    convPackPandolfW: convPackPandolfW !== null ? +convPackPandolfW.toFixed(1) : null,
    tbMetabolicNomW: +tbNomW.toFixed(1),
    tbMetabolicRangeW: [+tbLowW.toFixed(1), +tbHighW.toFixed(1)],
    tbDeltaVsUnloadedW: +tbDeltaW.toFixed(1),
    convDeltaVsUnloadedW: +convDeltaW.toFixed(1),
    tbVsConvPackW: +(tbNomW - convPackLcdaW).toFixed(1),
    vo2UnloadedMlKgMin: +toVo2(unloadedLcdaW, bodyMassKg).toFixed(2),
    vo2ConvPackMlKgMin: +toVo2(convPackLcdaW, bodyMassKg).toFixed(2),
    vo2TerraBeestMlKgMin: +toVo2(tbNomW, bodyMassKg).toFixed(2),
    breakevenWposForConvParityW: +(Math.max(0, (convDeltaW - row.invWnegW / 1.20 - isoStabW) * 0.25)).toFixed(1),
  };
}

function main() {
  const res = JSON.parse(fs.readFileSync(path.join(root, 'g3_results_summary.json'), 'utf8'));
  const spec = JSON.parse(fs.readFileSync(path.join(root, 'g3_scenarios.json'), 'utf8'));
  const scById = Object.fromEntries(spec.scenarios.map(s => [s.id, s]));
  const rows = res.matrix.G3_RegenDist.map(r => estimateScenario(r, scById[r.scenario]));
  console.log(JSON.stringify({
    model: 'Estimated whole-body metabolic power (Looney 2019 LCDA + Pandolf 1977 ref + Margaria-Cavagna eta+=0.25 [0.22..0.28], |eta-|=1.20 [1.0..1.4])',
    disclaimer: 'Estimated physiological post-processing only; distinct from exact simulated mechanical work (W+, W-) and unvalidated by human indirect calorimetry.',
    architecture: 'G3_RegenDist',
    rows,
  }, null, 2));
}

if (require.main === module) main();
module.exports = { pandolfWatts, looneyLcdaWatts, toVo2, estimateScenario };
