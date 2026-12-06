#!/usr/bin/env node
'use strict';

/**
 * TerraBeest Track D — Read-Only Benchtop Data-Intake Reducers for Rigs 1, 3, and 4.
 *
 * Complementary to Codex's Rig 2 wet-contact reducer (codex/wet-contact-data-reduction);
 * zero overlap with Rig 2 or docs/wet_contact_bench_plan.md.
 *
 * Implements pre-registered pass/fail gates from docs/benchtop_hardware_spec.md:
 *   - Rig 1: Single-strut 540 N static proof, 10^6-cycle axial/yoke-bending fatigue,
 *            bondline LVDT creep, residual strength, and unbonded pin-only containment.
 *   - Rig 3: R1 cross-coupled torsion rocker OLS stiffness k_d (11,000 +/- 550 N/m),
 *            closed-cycle 2-port boundary transfer efficiency (>= 92%), spline backlash
 *            (< 0.3 deg), and Notch-0 lockout pin force (<= 15 N).
 *   - Rig 4: Instrumented split-belt treadmill force-plate offloading, lumbar EMG RMS
 *            reduction, Weir (1949) indirect calorimetry metabolic power & VO2, and
 *            direct residual calibration against tools/metabolic_estimator.js.
 *
 * Usage:
 *   node tools/rig_data_reducers.js --rig=1|3|4 --input=<path/to/log.json>
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { estimateScenario } = require(path.join(__dirname, 'metabolic_estimator.js'));

const E_TI_PA = 114e9;    // Ti-6Al-4V Grade 5 elastic modulus
const E_CFRP_PA = 115e9;  // T800S lower CFRP cuff axial modulus
const G_STD = 9.81;

function sha256Text(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function olsSlope(xs, ys) {
  const n = xs.length;
  if (n < 2) return { slope: NaN, intercept: NaN, r2: NaN };
  let sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; }
  const mx = sx / n, my = sy / n;
  let num = 0, den = 0, ssTot = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    num += dx * dy;
    den += dx * dx;
    ssTot += dy * dy;
  }
  const slope = den > 0 ? num / den : NaN;
  const intercept = my - slope * mx;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const r = ys[i] - (slope * xs[i] + intercept);
    ssRes += r * r;
  }
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 1;
  return { slope, intercept, r2 };
}

/**
 * Rig 1 Reducer: Single-Strut Static Proof, 10^6-Cycle Combined Axial/Yoke-Bending Fatigue,
 * Residual Pull, and Unbonded Fail-Safe Pin Containment.
 */
function reduceRig1(payload, provenance = {}) {
  const meta = payload.meta || {};
  const samples = payload.samples || [];
  const checkpoints = payload.checkpoints || [];
  const testKind = meta.test_kind || 'static_proof';
  const jogM = meta.yoke_jog_m !== undefined ? meta.yoke_jog_m : 0.092;

  const censoredRecords = samples.filter(s => s.censored);
  const valid = samples.filter(s => !s.censored);
  const reasons = [];
  let verdict = 'PASS';

  const result = {
    rig: 'RIG_1_STRUT_YOKE_FATIGUE',
    test_kind: testKind,
    specimen_id: meta.specimen_id || 'UNSPECIFIED',
    conditioning: meta.conditioning || 'ambient',
    provenance,
    total_samples: samples.length,
    censored_samples: censoredRecords.length,
    censor_reasons: [...new Set(censoredRecords.map(s => s.censor_reason || 'unspecified'))],
  };

  if (testKind === 'static_proof') {
    if (valid.length < 3) {
      return Object.assign(result, { verdict: 'CENSORED', fail_reasons: ['INSUFFICIENT_VALID_SAMPLES'] });
    }
    let peakForceN = 0, maxLvdtShiftM = 0, maxEpsTi = 0, maxEpsCfrp = 0, holdTimeS = 0;
    const lvdt0 = valid[0].lvdt_bond_m || 0;
    const disp0 = valid[0].disp_m || 0;
    const dispEnd = valid[valid.length - 1].disp_m || 0;

    for (let i = 0; i < valid.length; i++) {
      const s = valid[i];
      if (s.force_N > peakForceN) peakForceN = s.force_N;
      const dl = Math.abs((s.lvdt_bond_m || 0) - lvdt0);
      if (dl > maxLvdtShiftM) maxLvdtShiftM = dl;
      if (Math.abs(s.eps_ti_root || 0) > maxEpsTi) maxEpsTi = Math.abs(s.eps_ti_root || 0);
      if (Math.abs(s.eps_cfrp_cuff || 0) > maxEpsCfrp) maxEpsCfrp = Math.abs(s.eps_cfrp_cuff || 0);
      if (i > 0 && s.force_N >= 530.0 && valid[i - 1].force_N >= 530.0) {
        holdTimeS += (s.t_s - valid[i - 1].t_s);
      }
    }
    const residualSetMm = Math.abs(dispEnd - disp0) * 1000.0;
    const maxLvdtShiftMm = maxLvdtShiftM * 1000.0;
    const peakMomentNm = peakForceN * jogM;
    const peakTiStressMPa = (E_TI_PA * maxEpsTi) / 1e6;
    const peakCfrpStressMPa = (E_CFRP_PA * maxEpsCfrp) / 1e6;

    if (peakForceN < 538.0) { verdict = 'CENSORED'; reasons.push(`PEAK_LOAD_BELOW_PROOF(${peakForceN.toFixed(1)}<538N)`); }
    if (holdTimeS < 58.0 && verdict === 'PASS') { verdict = 'CENSORED'; reasons.push(`HOLD_SHORT(${holdTimeS.toFixed(1)}<58s)`); }
    if (residualSetMm >= 0.05) { verdict = 'FAIL'; reasons.push(`RESIDUAL_SET(${residualSetMm.toFixed(4)}>=0.05mm)`); }
    if (maxLvdtShiftMm >= 0.02) { verdict = 'FAIL'; reasons.push(`BOND_LVDT_SHIFT(${maxLvdtShiftMm.toFixed(4)}>=0.02mm)`); }
    if (meta.audible_cracking) { verdict = 'FAIL'; reasons.push('AUDIBLE_CFRP_CRACKING'); }

    Object.assign(result, {
      peak_force_N: +peakForceN.toFixed(2),
      peak_yoke_moment_Nm: +peakMomentNm.toFixed(2),
      proof_hold_s: +holdTimeS.toFixed(2),
      residual_set_mm: +residualSetMm.toFixed(4),
      max_bond_lvdt_shift_mm: +maxLvdtShiftMm.toFixed(4),
      peak_ti_root_stress_MPa: +peakTiStressMPa.toFixed(1),
      peak_cfrp_cuff_stress_MPa: +peakCfrpStressMPa.toFixed(1),
      verdict,
      fail_reasons: reasons,
    });
  } else if (testKind === 'cyclic_fatigue') {
    const validCp = checkpoints.filter(c => !c.censored).sort((a, b) => a.cycle - b.cycle);
    if (validCp.length < 2) {
      return Object.assign(result, { verdict: 'CENSORED', fail_reasons: ['INSUFFICIENT_CHECKPOINTS'] });
    }
    const first = validCp[0], last = validCp[validCp.length - 1];
    const kInit = first.stiffness_N_m !== undefined ? first.stiffness_N_m : (first.delta_F_N / first.delta_disp_m);
    const kEnd = last.stiffness_N_m !== undefined ? last.stiffness_N_m : (last.delta_F_N / last.delta_disp_m);
    const stiffnessDriftPct = 100.0 * (kEnd - kInit) / kInit;
    const bondCreepMm = Math.abs((last.lvdt_bond_m || 0) - (first.lvdt_bond_m || 0)) * 1000.0;
    const crackDetected = validCp.some(c => Boolean(c.crack_detected));

    if (crackDetected) { verdict = 'FAIL'; reasons.push('CRACK_DETECTED_NDI'); }
    if (Math.abs(stiffnessDriftPct) >= 5.0) { verdict = 'FAIL'; reasons.push(`STIFFNESS_DRIFT(${stiffnessDriftPct.toFixed(2)}%)`); }
    if (bondCreepMm >= 0.05) { verdict = 'FAIL'; reasons.push(`BOND_CREEP(${bondCreepMm.toFixed(4)}>=0.05mm)`); }
    if (last.cycle < 1000000 && verdict === 'PASS') {
      verdict = 'CENSORED';
      reasons.push(`INCOMPLETE_CYCLES(${last.cycle}<1000000)`);
    }

    Object.assign(result, {
      initial_cycle: first.cycle,
      final_cycle: last.cycle,
      k_initial_N_m: +kInit.toFixed(1),
      k_final_N_m: +kEnd.toFixed(1),
      stiffness_drift_pct: +stiffnessDriftPct.toFixed(3),
      bond_creep_mm: +bondCreepMm.toFixed(4),
      crack_detected: crackDetected,
      verdict,
      fail_reasons: reasons,
    });
  } else if (testKind === 'residual_pull' || testKind === 'pin_only') {
    const peakForceN = valid.reduce((m, s) => Math.max(m, s.force_N || 0), 0);
    const barN = testKind === 'residual_pull' ? 850.0 : 680.0;
    if (peakForceN < barN) {
      verdict = meta.fixture_censored ? 'CENSORED' : 'FAIL';
      reasons.push(`${testKind.toUpperCase()}_BELOW_BAR(${peakForceN.toFixed(1)}<${barN}N)`);
    }
    if (testKind === 'pin_only' && meta.catastrophic_pullout) {
      verdict = 'FAIL';
      reasons.push('PIN_PULLOUT');
    }
    Object.assign(result, {
      peak_force_N: +peakForceN.toFixed(2),
      required_bar_N: barN,
      verdict,
      fail_reasons: reasons,
    });
  } else {
    throw new Error(`Unsupported Rig 1 test_kind: ${testKind}`);
  }

  return result;
}

/**
 * Rig 3 Reducer: R1 Cross-Coupled Torsion Rocker Stiffness k_d, Closed-Cycle 2-Port
 * Transfer Efficiency eta_R1, End-State Repeatability, Spline Backlash & Lockout Force.
 */
function reduceRig3(payload, provenance = {}) {
  const meta = payload.meta || {};
  const samples = payload.samples || [];
  const valid = samples.filter(s => !s.censored);
  if (valid.length < 4) {
    return {
      rig: 'RIG_3_R1_ROCKER_EFFICIENCY',
      specimen_id: meta.specimen_id || 'UNSPECIFIED',
      provenance,
      verdict: 'CENSORED',
      fail_reasons: ['INSUFFICIENT_VALID_SAMPLES'],
    };
  }

  // 1. OLS Stiffness over linear working band |q| <= 18 mm (excluding 80A PU snubber contact)
  const qs = [], fDiffs = [], thetas = [], torques = [];
  for (const s of valid) {
    if (Math.abs(s.q_m) <= 0.018) {
      qs.push(s.q_m);
      fDiffs.push((s.F_R_N || 0) - (s.F_L_N || 0));
      if (s.theta_rad !== undefined && s.torque_Nm !== undefined) {
        thetas.push(s.theta_rad);
        torques.push(s.torque_Nm);
      }
    }
  }
  const linFit = olsSlope(qs, fDiffs);
  const torFit = thetas.length >= 2 ? olsSlope(thetas, torques) : { slope: NaN, r2: NaN };

  // 2. Trapezoidal closed-cycle 2-port boundary energy integration
  let eInPorts = 0, eOutPorts = 0, eInNet = 0, eOutNet = 0, eSignedTotal = 0;
  for (let i = 1; i < valid.length; i++) {
    const a = valid[i - 1], b = valid[i];
    const dt = b.t_s - a.t_s;
    if (dt <= 0) continue;

    const pLa = (a.F_L_N || 0) * (a.v_L_mps || 0);
    const pLb = (b.F_L_N || 0) * (b.v_L_mps || 0);
    const pRa = (a.F_R_N || 0) * (a.v_R_mps || 0);
    const pRb = (b.F_R_N || 0) * (b.v_R_mps || 0);

    // Per-port midpoint power for exact sign-resolved boundary work
    const pLm = 0.5 * (pLa + pLb);
    const pRm = 0.5 * (pRa + pRb);
    const pNetm = pLm + pRm;

    if (pLm >= 0) eInPorts += pLm * dt; else eOutPorts += (-pLm) * dt;
    if (pRm >= 0) eInPorts += pRm * dt; else eOutPorts += (-pRm) * dt;
    if (pNetm >= 0) eInNet += pNetm * dt; else eOutNet += (-pNetm) * dt;
    eSignedTotal += pNetm * dt;
  }

  const etaPortPct = eInPorts > 1e-9 ? (100.0 * eOutPorts / eInPorts) : NaN;
  const etaStoragePct = eInNet > 1e-9 ? (100.0 * eOutNet / eInNet) : NaN;
  const endStateDeltaQMm = Math.abs(valid[valid.length - 1].q_m - valid[0].q_m) * 1000.0;
  const backlashGrowthDeg = meta.backlash_growth_deg !== undefined ? meta.backlash_growth_deg : 0.0;
  const lockoutForceN = meta.lockout_pin_force_N !== undefined ? meta.lockout_pin_force_N : 0.0;

  const reasons = [];
  let verdict = 'PASS';
  if (endStateDeltaQMm > 0.5) {
    verdict = 'CENSORED';
    reasons.push(`NON_CLOSED_CYCLE(dq=${endStateDeltaQMm.toFixed(2)}mm>0.5mm)`);
  }
  if (!(linFit.slope >= 10450.0 && linFit.slope <= 11550.0)) {
    verdict = 'FAIL';
    reasons.push(`K_D_OUT_OF_BAND(${linFit.slope.toFixed(1)}N/m)`);
  }
  if (!(etaPortPct >= 92.0)) {
    verdict = 'FAIL';
    reasons.push(`LOW_TRANSFER_EFF(${etaPortPct.toFixed(2)}%<92%)`);
  }
  if (backlashGrowthDeg > 0.3) {
    verdict = 'FAIL';
    reasons.push(`SPLINE_BACKLASH(${backlashGrowthDeg.toFixed(2)}deg>0.3deg)`);
  }
  if (lockoutForceN > 15.0) {
    verdict = 'FAIL';
    reasons.push(`LOCKOUT_PIN_FORCE(${lockoutForceN.toFixed(1)}N>15N)`);
  }

  return {
    rig: 'RIG_3_R1_ROCKER_EFFICIENCY',
    specimen_id: meta.specimen_id || 'UNSPECIFIED',
    cycle_count: meta.cycle_count || 0,
    provenance,
    total_samples: samples.length,
    censored_samples: samples.length - valid.length,
    k_d_measured_N_m: +linFit.slope.toFixed(1),
    k_d_r2: +linFit.r2.toFixed(5),
    k_theta_measured_Nm_rad: Number.isFinite(torFit.slope) ? +torFit.slope.toFixed(2) : null,
    E_in_ports_J: +eInPorts.toFixed(4),
    E_out_ports_J: +eOutPorts.toFixed(4),
    E_closed_cycle_loss_J: +eSignedTotal.toFixed(4),
    eta_port_transfer_pct: +etaPortPct.toFixed(2),
    eta_storage_return_pct: +etaStoragePct.toFixed(2),
    end_state_delta_q_mm: +endStateDeltaQMm.toFixed(3),
    backlash_growth_deg: +backlashGrowthDeg.toFixed(3),
    lockout_pin_force_N: +lockoutForceN.toFixed(1),
    verdict,
    fail_reasons: reasons,
  };
}

/**
 * Weir (1949) indirect calorimetry metabolic power in Watts from steady-state VO2 and VCO2 (L/min).
 * J. Physiol. 109(1-2):1-9: kcal/min = 3.941 * VO2 + 1.106 * VCO2; 1 kcal/min = 4184/60 W.
 */
function weirMetabolicWatts(vo2LMin, vco2LMin) {
  return (3.941 * vo2LMin + 1.106 * vco2LMin) * (4184.0 / 60.0);
}

/**
 * Rig 4 Reducer: Instrumented Split-Belt Treadmill Force-Plate Offloading, Lumbar EMG,
 * Weir Indirect Calorimetry & Direct Residual Calibration Against tools/metabolic_estimator.js.
 */
function reduceRig4(payload, provenance = {}) {
  const meta = payload.meta || {};
  const bodyMassKg = meta.body_mass_kg || 75.0;
  const dryMassKg = meta.dry_mass_kg !== undefined ? meta.dry_mass_kg : 4.18;
  const blocks = payload.blocks || [];

  const reducedBlocks = [];
  for (const b of blocks) {
    const payKg = b.payload_mass_kg !== undefined ? b.payload_mass_kg : 0.0;
    const pWeirW = weirMetabolicWatts(b.vo2_L_min, b.vco2_L_min);
    const vo2MlKgMin = (1000.0 * b.vo2_L_min) / bodyMassKg;
    const rer = b.vco2_L_min / Math.max(1e-6, b.vo2_L_min);
    const flags = [];
    if (b.censored) flags.push(`CENSORED(${b.censor_reason || 'unspecified'})`);
    if (rer > 1.00) flags.push(`NON_STEADY_ANAEROBIC_RER(${rer.toFixed(3)}>1.00)`);

    let extGndSupportPct = null;
    let totalVerticalBalanceErrPct = null;
    if (b.condition === 'terrabeest') {
      const wCarriedN = (payKg + dryMassKg) * G_STD;
      const wTotalN = (bodyMassKg + payKg + dryMassKg) * G_STD;
      extGndSupportPct = 100.0 * (b.F_strut_z_mean_N / wCarriedN);
      const sumGrf = (b.F_strut_z_mean_N || 0) + (b.F_human_boot_z_mean_N || 0);
      totalVerticalBalanceErrPct = 100.0 * Math.abs(sumGrf - wTotalN) / wTotalN;
      if (totalVerticalBalanceErrPct > 3.0) {
        flags.push(`FORCE_PLATE_BALANCE_ERR(${totalVerticalBalanceErrPct.toFixed(2)}%>3%)`);
      }
    }

    reducedBlocks.push({
      block_id: b.block_id,
      condition: b.condition, // 'unloaded' | 'conv_pack' | 'terrabeest'
      payload_mass_kg: payKg,
      grade_deg: b.grade_deg || 0.0,
      speed_mps: b.speed_mps || 1.05,
      P_weir_W: +pWeirW.toFixed(1),
      vo2_ml_kg_min: +vo2MlKgMin.toFixed(2),
      rer: +rer.toFixed(3),
      emg_lumbar_uV: b.emg_lumbar_uV !== undefined ? +b.emg_lumbar_uV.toFixed(2) : null,
      ext_gnd_support_pct: extGndSupportPct !== null ? +extGndSupportPct.toFixed(2) : null,
      force_plate_balance_err_pct: totalVerticalBalanceErrPct !== null ? +totalVerticalBalanceErrPct.toFixed(2) : null,
      sim_reference: b.sim_reference || null,
      flags,
    });
  }

  // Pair TerraBeest vs matched conventional pack & unloaded blocks for direct model calibration
  const comparisons = [];
  for (const tb of reducedBlocks.filter(x => x.condition === 'terrabeest')) {
    const conv = reducedBlocks.find(x =>
      x.condition === 'conv_pack' &&
      Math.abs(x.payload_mass_kg - tb.payload_mass_kg) < 0.5 &&
      Math.abs(x.grade_deg - tb.grade_deg) < 0.5
    );
    const unl = reducedBlocks.find(x =>
      x.condition === 'unloaded' && Math.abs(x.grade_deg - tb.grade_deg) < 0.5
    );

    const emgReductionPct = (conv && conv.emg_lumbar_uV > 0 && tb.emg_lumbar_uV !== null)
      ? +(100.0 * (1.0 - tb.emg_lumbar_uV / conv.emg_lumbar_uV)).toFixed(1)
      : null;
    const empDeltaVsConvW = conv ? +(tb.P_weir_W - conv.P_weir_W).toFixed(1) : null;
    const empDeltaVsUnloadedW = unl ? +(tb.P_weir_W - unl.P_weir_W).toFixed(1) : null;

    let modelCalibration = null;
    if (tb.sim_reference) {
      const simRow = {
        scenario: tb.block_id,
        split: 'rig4_pilot',
        routeDistM: tb.speed_mps * 60.0,
        invWposW: tb.sim_reference.invWposW,
        invWnegW: tb.sim_reference.invWnegW,
        meanL5S1N: tb.sim_reference.meanL5S1N,
      };
      const simSc = {
        duration: 60.0,
        terrain: { gradeDeg: tb.grade_deg },
        hiker: { speed: tb.speed_mps },
        extra: { payload_mass: tb.payload_mass_kg },
      };
      const est = estimateScenario(simRow, simSc, bodyMassKg);
      const biasW = +(est.tbMetabolicNomW - tb.P_weir_W).toFixed(1);
      const insideBand = tb.P_weir_W >= est.tbMetabolicRangeW[0] && tb.P_weir_W <= est.tbMetabolicRangeW[1];

      // Implied empirical concentric efficiency eta_pos from empirical delta over unloaded baseline
      let impliedEtaPos = null;
      if (unl && tb.sim_reference.invWposW > 1.0) {
        const isoEstW = 0.015 * Math.max(0, tb.sim_reference.meanL5S1N - 0.5 * bodyMassKg * G_STD);
        const denomW = (tb.P_weir_W - unl.P_weir_W) - (tb.sim_reference.invWnegW / 1.20) - isoEstW;
        if (denomW > 5.0) impliedEtaPos = +(tb.sim_reference.invWposW / denomW).toFixed(3);
      }

      modelCalibration = {
        model_est_tb_W: est.tbMetabolicNomW,
        model_est_range_W: est.tbMetabolicRangeW,
        empirical_weir_tb_W: tb.P_weir_W,
        model_minus_empirical_W: biasW,
        empirical_within_model_band: insideBand,
        implied_empirical_eta_pos: impliedEtaPos,
      };
    }

    comparisons.push({
      block_id: tb.block_id,
      payload_mass_kg: tb.payload_mass_kg,
      grade_deg: tb.grade_deg,
      ext_gnd_support_pct: tb.ext_gnd_support_pct,
      emg_lumbar_reduction_pct: emgReductionPct,
      empirical_tb_minus_conv_W: empDeltaVsConvW,
      empirical_tb_minus_unloaded_W: empDeltaVsUnloadedW,
      model_calibration: modelCalibration,
      flags: tb.flags,
    });
  }

  const anyFlagged = reducedBlocks.some(b => b.flags.length > 0);
  return {
    rig: 'RIG_4_TREADMILL_PILOT_CALIBRATION',
    participant_id: meta.participant_id || 'UNSPECIFIED',
    body_mass_kg: bodyMassKg,
    provenance,
    blocks: reducedBlocks,
    comparisons,
    quality_status: anyFlagged ? 'FLAGGED_REVIEW_REQUIRED' : 'CLEAN',
  };
}

function main() {
  const rigArg = process.argv.find(a => a.startsWith('--rig='));
  const inArg = process.argv.find(a => a.startsWith('--input='));
  if (!rigArg || !inArg) {
    console.error('Usage: node tools/rig_data_reducers.js --rig=1|3|4 --input=<path/to/log.json>');
    process.exit(2);
  }
  const rig = rigArg.split('=')[1];
  const inputPath = path.resolve(inArg.split('=')[1]);
  const raw = fs.readFileSync(inputPath, 'utf8');
  const payload = JSON.parse(raw);
  const provenance = {
    input_file: path.basename(inputPath),
    input_sha256: sha256Text(raw),
    reducer_runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
  };

  let out;
  if (rig === '1') out = reduceRig1(payload, provenance);
  else if (rig === '3') out = reduceRig3(payload, provenance);
  else if (rig === '4') out = reduceRig4(payload, provenance);
  else throw new Error(`Unsupported --rig=${rig}; expected 1, 3, or 4 (Rig 2 is handled by Codex's wet-contact reducer).`);

  console.log(JSON.stringify(out, null, 2));
}

if (require.main === module) main();
module.exports = { olsSlope, weirMetabolicWatts, reduceRig1, reduceRig3, reduceRig4 };
