#!/usr/bin/env node
'use strict';

/**
 * Analytic Synthetic-Trace Verification Suite for tools/rig_data_reducers.js (Rigs 1, 3, 4).
 *
 * Verifies exact closed-form analytical solutions (force, stress, OLS stiffness,
 * closed-cycle damped-rocker boundary work efficiency, Weir indirect calorimetry,
 * metabolic_estimator.js calibration bias, censoring preservation, and fail-gate triggers).
 */

const assert = require('node:assert/strict');
const path = require('node:path');
const { reduceRig1, reduceRig3, reduceRig4, weirMetabolicWatts } = require(path.join(__dirname, 'rig_data_reducers.js'));

function testRig1StaticAndFatigue() {
  // 1a. Analytic PASS static proof trace: ramp to 540 N, hold 60 s, unload cleanly
  const proofSamples = [];
  for (let i = 0; i <= 70; i++) {
    const t = i;
    const f = t < 5 ? 108 * t : (t <= 65 ? 540.0 : Math.max(0, 540 - 108 * (t - 65)));
    proofSamples.push({
      t_s: t,
      force_N: f,
      disp_m: f / 52000.0 + (t === 70 ? 0.00001 : 0), // 0.01 mm residual set (< 0.05 mm)
      lvdt_bond_m: (f / 540.0) * 0.000008,            // 0.008 mm elastic shear (< 0.02 mm)
      eps_ti_root: (f / 540.0) * 0.00192,             // -> 218.9 MPa at 540 N
      eps_cfrp_cuff: (f / 540.0) * 0.00190,           // -> 218.5 MPa at 540 N
    });
  }
  const rProof = reduceRig1({ meta: { test_kind: 'static_proof', specimen_id: 'SYN-Y1' }, samples: proofSamples });
  assert.equal(rProof.verdict, 'PASS');
  assert.equal(rProof.peak_force_N, 540.0);
  assert.equal(rProof.proof_hold_s, 60.0);
  assert(Math.abs(rProof.peak_yoke_moment_Nm - 540.0 * 0.092) < 1e-2);
  assert(Math.abs(rProof.peak_ti_root_stress_MPa - 218.9) < 0.2);

  // 1b. Analytic FAIL bond-creep fatigue trace + CENSORED incomplete cycle trace
  const rFatFail = reduceRig1({
    meta: { test_kind: 'cyclic_fatigue', specimen_id: 'SYN-Y2' },
    checkpoints: [
      { cycle: 1000, delta_F_N: 323, delta_disp_m: 0.0062, lvdt_bond_m: 0.00001 },
      { cycle: 1000000, delta_F_N: 323, delta_disp_m: 0.0063, lvdt_bond_m: 0.00008 }, // 0.07 mm creep -> FAIL
    ],
  });
  assert.equal(rFatFail.verdict, 'FAIL');
  assert(rFatFail.fail_reasons.some(r => r.startsWith('BOND_CREEP')));

  const rFatCens = reduceRig1({
    meta: { test_kind: 'cyclic_fatigue', specimen_id: 'SYN-Y3' },
    checkpoints: [
      { cycle: 1000, stiffness_N_m: 52000, lvdt_bond_m: 0.0 },
      { cycle: 250000, stiffness_N_m: 51400, lvdt_bond_m: 0.00001 },
    ],
  });
  assert.equal(rFatCens.verdict, 'CENSORED');
  assert(rFatCens.fail_reasons.some(r => r.startsWith('INCOMPLETE_CYCLES')));

  // 1c. Unbonded pin-only containment check
  const rPin = reduceRig1({
    meta: { test_kind: 'pin_only', specimen_id: 'SYN-PIN1' },
    samples: [{ t_s: 0, force_N: 0 }, { t_s: 1, force_N: 710.0 }],
  });
  assert.equal(rPin.verdict, 'PASS');
}

function testRig3AnalyticDampedRocker() {
  // Exact closed-form harmonic cross-coupled rocker:
  //   q(t) = A sin(w t), v_R = +qdot, v_L = -qdot
  //   F_R(t) = F0 + 0.5*(k*q + c*qdot), F_L(t) = F0 - 0.5*(k*q + c*qdot)
  // Exact closed-cycle energy loss over T = 2*pi/w: E_loss = pi * c * w * A^2
  // Exact 2-port input energy over T with F0 > 0.5*A*sqrt(k^2 + (cw)^2):
  //   P_L = -F_L*qdot, P_R = +F_R*qdot -> E_in_ports = 4*F0*A + 0.5*pi*c*w*A^2 (exact when F0 dominates)
  const kExact = 11035.0;
  const rArm = 0.058;
  const kThetaExact = kExact * rArm * rArm;
  const A = 0.015;          // 15 mm working amplitude (<= 18 mm linear band)
  const freq = 1.6;
  const w = 2 * Math.PI * freq;
  const F0 = 160.0;         // Mean opposing tendon preload (N)
  const c = 4.5;            // Damping chosen so analytic 2-port efficiency ~ 96.8%
  const T = 1.0 / freq;
  const N = 2000;

  const samples = [];
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * T;
    const q = A * Math.sin(w * t);
    const qdot = A * w * Math.cos(w * t);
    const fDiff = kExact * q + c * qdot;
    const fR = F0 + 0.5 * fDiff;
    const fL = F0 - 0.5 * fDiff;
    samples.push({
      t_s: t,
      q_m: q,
      theta_rad: q / rArm,
      torque_Nm: kThetaExact * (q / rArm),
      F_L_N: fL,
      v_L_mps: -qdot,
      F_R_N: fR,
      v_R_mps: +qdot,
    });
  }

  const analyticLossJ = Math.PI * c * w * A * A;
  const r = reduceRig3({
    meta: { specimen_id: 'SYN-R1-01', cycle_count: 500000, backlash_growth_deg: 0.12, lockout_pin_force_N: 9.5 },
    samples,
  });

  assert.equal(r.verdict, 'PASS');
  assert(Math.abs(r.k_d_measured_N_m - kExact) < 1.0, `k_d err: ${r.k_d_measured_N_m} vs ${kExact}`);
  assert(Math.abs(r.k_theta_measured_Nm_rad - kThetaExact) < 0.05);
  assert(Math.abs(r.E_closed_cycle_loss_J - analyticLossJ) < 1e-3, `loss err: ${r.E_closed_cycle_loss_J} vs ${analyticLossJ}`);
  assert(Math.abs((r.E_in_ports_J - r.E_out_ports_J) - analyticLossJ) < 1e-3);
  assert(r.eta_port_transfer_pct >= 92.0);
  assert(r.end_state_delta_q_mm < 1e-6);

  // Verify high-hysteresis failure detection (c = 150 N*s/m -> E_loss ~ 1.07 J -> eta ~ 89.5% < 92%)
  const lossySamples = samples.map(s => {
    const qdot = s.v_R_mps;
    const fDiff = kExact * s.q_m + 150.0 * qdot;
    return Object.assign({}, s, { F_R_N: F0 + 0.5 * fDiff, F_L_N: F0 - 0.5 * fDiff });
  });
  const rFail = reduceRig3({ meta: { specimen_id: 'SYN-R1-LOSSY' }, samples: lossySamples });
  assert.equal(rFail.verdict, 'FAIL');
  assert(rFail.eta_port_transfer_pct < 92.0);
  assert(rFail.fail_reasons.some(x => x.startsWith('LOW_TRANSFER_EFF')));
}

function testRig4WeirAndModelCalibration() {
  // Exact Weir (1949) analytic verification: VO2 = 1.30 L/min, VCO2 = 1.105 L/min (RER = 0.85)
  const expectedWeirTb = (3.941 * 1.30 + 1.106 * 1.105) * (4184.0 / 60.0); // 442.5 W
  assert(Math.abs(weirMetabolicWatts(1.30, 1.105) - expectedWeirTb) < 1e-9);

  const mCarried = 25.0 + 4.18;
  const mTotal = 75.0 + mCarried;
  const r = reduceRig4({
    meta: { participant_id: 'SYN-P01', body_mass_kg: 75.0, dry_mass_kg: 4.18 },
    blocks: [
      { block_id: 'UNL_0', condition: 'unloaded', payload_mass_kg: 0, grade_deg: 0, speed_mps: 1.05, vo2_L_min: 0.82, vco2_L_min: 0.697, emg_lumbar_uV: 14.0 },
      { block_id: 'CONV_25', condition: 'conv_pack', payload_mass_kg: 25, grade_deg: 0, speed_mps: 1.05, vo2_L_min: 1.09, vco2_L_min: 0.927, emg_lumbar_uV: 42.0 },
      {
        block_id: 'TB_25',
        condition: 'terrabeest',
        payload_mass_kg: 25,
        grade_deg: 0,
        speed_mps: 1.05,
        vo2_L_min: 1.30,
        vco2_L_min: 1.105,
        emg_lumbar_uV: 19.5,
        F_strut_z_mean_N: 0.98 * mCarried * 9.81,
        F_human_boot_z_mean_N: (mTotal - 0.98 * mCarried) * 9.81,
        sim_reference: { invWposW: 38.8, invWnegW: 25.5, meanL5S1N: 566 },
      },
    ],
  });

  assert.equal(r.quality_status, 'CLEAN');
  assert.equal(r.comparisons.length, 1);
  const cmp = r.comparisons[0];
  assert(Math.abs(cmp.ext_gnd_support_pct - 98.0) < 0.05);
  assert(Math.abs(cmp.emg_lumbar_reduction_pct - 53.6) < 0.2);
  assert.equal(cmp.model_calibration.empirical_within_model_band, true);
  assert(cmp.model_calibration.implied_empirical_eta_pos > 0.22 && cmp.model_calibration.implied_empirical_eta_pos < 0.30);

  // Verify non-steady-state RER > 1.00 flagging
  const rAnaer = reduceRig4({
    meta: { participant_id: 'SYN-P02', body_mass_kg: 75.0 },
    blocks: [{ block_id: 'HARD', condition: 'unloaded', vo2_L_min: 2.0, vco2_L_min: 2.12 }],
  });
  assert.equal(rAnaer.quality_status, 'FLAGGED_REVIEW_REQUIRED');
  assert(rAnaer.blocks[0].flags.some(f => f.startsWith('NON_STEADY_ANAEROBIC_RER')));
}

function main() {
  testRig1StaticAndFatigue();
  testRig3AnalyticDampedRocker();
  testRig4WeirAndModelCalibration();
  console.log('PASS: All Rig 1, Rig 3, and Rig 4 analytic synthetic-trace reducer tests passed!');
}

main();
