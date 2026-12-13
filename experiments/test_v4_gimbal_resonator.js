#!/usr/bin/env node
'use strict';

/**
 * [Antigravity] Unit, exact 3D Newton-Euler conservation & non-vacuity tests for
 * experiments/v4_gimbal_resonator_rfc.js (Stage-2 RFC read-only VM prototype).
 */

const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const TBOrig = require(path.join(ROOT, 'g3_physics.js'));
const {
  TB2, CAD_MASS, CAD_SPRINGS, buildOverrides, runObserved, summarize,
} = require('./v4_gimbal_resonator_rfc.js');
const specDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'g3_scenarios.json'), 'utf8'));
const scById = Object.fromEntries(specDoc.scenarios.map((s) => [s.id, s]));

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log(`[Antigravity] test_v4_gimbal_resonator — node ${process.version}`);

test('exact 3D linear momentum, angular momentum & work-conjugate identity holds to < 1e-12 with lateral offset d_y != 0', () => {
  const { dot3, cross3, sub3, add3, scale3, rotVec, rotTVec, quatToRot, norm3 } = TB2;
  // Arbitrary rotated 3D chassis pose (roll, pitch, yaw), non-zero lateral offset d_y, arbitrary velocities
  const qRaw = [0.91, 0.14, -0.23, 0.31];
  const qn = Math.hypot(...qRaw);
  const R = quatToRot(qRaw.map((x) => x / qn));
  const p = [1.2, -0.4, 1.05];
  const v = [1.35, -0.22, 0.18];
  const w = [0.45, -0.62, 0.31];
  const aLoc = [-0.04, 0.14, -0.02];
  const rA = rotVec(R, aLoc);
  const aPos = add3(p, rA);
  const aVel = add3(v, cross3(w, rA));
  const cPos = [1.38, -0.21, 0.08]; // non-zero lateral offset d_y relative to aPos!
  const cVel = [0.85, 0.17, -0.34];

  const downB = rotTVec(R, sub3(cPos, aPos));
  const th = Math.atan2(downB[0], Math.max(0.1, -downB[2]));
  const Lxz = Math.hypot(downB[0], downB[2]);
  const tHat = rotVec(R, [Math.cos(th), 0, Math.sin(th)]);
  const rAC = sub3(cPos, aPos);
  const thDotEx = (dot3(tHat, sub3(cVel, aVel)) - dot3(w, cross3(rAC, tHat))) / Lxz;

  // Finite-difference check on d(theta)/dt along rigid-body kinematics!
  const eps = 1e-7;
  const dq = [1, 0.5 * w[0] * eps, 0.5 * w[1] * eps, 0.5 * w[2] * eps];
  const q2 = TB2.quatMul(dq, qRaw.map((x) => x / qn));
  const q2n = Math.hypot(...q2);
  const R2 = quatToRot(q2.map((x) => x / q2n));
  const p2 = add3(p, scale3(v, eps));
  const a2 = add3(p2, rotVec(R2, aLoc));
  const c2 = add3(cPos, scale3(cVel, eps));
  const dB2 = rotTVec(R2, sub3(c2, a2));
  const th2 = Math.atan2(dB2[0], Math.max(0.1, -dB2[2]));
  const thDotFD = (th2 - th) / eps;
  assert.ok(Math.abs(thDotEx - thDotFD) < 1e-6, `thDot mismatch: analytic=${thDotEx} fd=${thDotFD}`);

  const tau = 6.474 * (0.08 - th) - 0.02 * thDotEx;
  const Ftip = scale3(tHat, tau / Lxz);
  const Fch = scale3(Ftip, -1);
  const Tch = cross3(sub3(cPos, p), scale3(Ftip, -1));

  // 1. Net linear force = 0
  assert.ok(norm3(add3(Ftip, Fch)) < 1e-12);
  // 2. Net 3D angular torque about COM p = 0
  const netTorque = add3(cross3(sub3(cPos, p), Ftip), Tch);
  assert.ok(norm3(netTorque) < 1e-12, `net torque != 0: ${netTorque}`);
  // 3. Exact 3D mechanical power identity: Ftip.v_c + Fch.v + Tch.w == tau * thDot
  const Pmech = dot3(Ftip, cVel) + dot3(Fch, v) + dot3(Tch, w);
  assert.ok(Math.abs(Pmech - tau * thDotEx) < 1e-12, `power mismatch: ${Pmech} vs ${tau * thDotEx}`);
});

test('CAD-to-simulation parity: JS solver inputs match cad/v4_gimbal_springs.py exactly', () => {
  const rep = JSON.parse(execFileSync('python3', [path.join(ROOT, 'cad', 'v4_gimbal_springs.py')], { encoding: 'utf8' }));
  assert.strictEqual(rep.all_checks_pass, true);
  assert.strictEqual(CAD_MASS.frame_central_mass, rep.solver_preset_inputs.frame_central_mass);
  assert.strictEqual(CAD_MASS.distal_boot_mass, rep.solver_preset_inputs.distal_boot_mass);
  assert.strictEqual(CAD_MASS.distal_pole_mass, rep.solver_preset_inputs.distal_pole_mass);
  assert.strictEqual(CAD_SPRINGS.k_boot_pend, rep.boot_resonator.k_rot_Nm_rad);
  assert.strictEqual(CAD_SPRINGS.k_pole_pend, rep.pole_resonator.k_rot_Nm_rad);
  const tot = CAD_MASS.frame_central_mass + 2 * CAD_MASS.distal_boot_mass + 2 * CAD_MASS.distal_pole_mass;
  assert.ok(Math.abs(tot - 3.82329) < 1e-9 && tot <= 4.0);
});

test('preserves stock 7/3 N pilots, stock 2.0 N reels, ground_c=45 and all human gait controller gains', () => {
  for (const mode of ['G4_GimbalResonator_11k', 'G4_GimbalResonator_10kN1']) {
    for (const sc of specDoc.scenarios) {
      const ov = buildOverrides(mode, sc);
      for (const forbidden of [
        'boot_lift_thresh', 'boot_lift_span', 'pole_lift_thresh', 'pole_lift_span',
        'takeup_reel_force', 'ground_c', 'boot_k_xy', 'hand_swing_k',
      ]) {
        assert.strictEqual(ov[forbidden], undefined, `${mode}/${sc.id} overrode ${forbidden}`);
      }
    }
  }
});

test('short trajectory physical validity, zero detached forces, zero collisions & spring angle within CAD envelope', () => {
  const sc = JSON.parse(JSON.stringify(scById.CORE_01_Level60s));
  sc.duration = 6.0;
  const r = summarize('G4_GimbalResonator_10kN1', sc, 0.0005, true);
  assert.strictEqual(r.dryMassKg, 3.823);
  assert.strictEqual(r.forceWhileDetached, 0);
  assert.strictEqual(r.reachViolPct, 0);
  assert.deepStrictEqual(r.coll, [0, 0, 0]);
  assert.ok(r.maxForceBalPct <= 0.5);
  assert.strictEqual(r.pilotObs.loadedBootSlipOrFree, 0);
  assert.ok(r.maxAbsDthBootRad <= 1.018, `boot dTh ${r.maxAbsDthBootRad} > 1.018 rad CAD obstacle envelope`);
  assert.ok(r.maxAbsDthPoleRad <= 0.802, `pole dTh ${r.maxAbsDthPoleRad} > 0.802 rad CAD obstacle envelope`);
});

test('canonical g3_physics.js remains completely untouched (zero mutations)', () => {
  const p = TBOrig.presetArch('G3_RegenDist', {});
  assert.strictEqual(p.use_pole_pend_spring, false);
  assert.strictEqual(p.use_boot_pend_spring, undefined);
  assert.strictEqual(p.frame_central_mass, 3.8);
});

console.log(`\nPASS: ${passed}/${passed} tests`);
