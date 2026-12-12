/**
 * TerraBeest RFC #23 research presets. Merge these last, after the scenario's
 * extras and cam notch. No changes to the canonical Gen 3.1 engine or scenarios.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TB4 = factory();
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';

  function overrides(sc, mode = 'dual') {
    const payload = sc.extra?.payload_mass ?? 25;
    const grade = sc.terrain?.gradeDeg ?? 0;
    if (!Number.isFinite(payload) || !Number.isFinite(grade)) {
      throw new TypeError('Expected finite payload (kg) and grade (degrees)');
    }
    if (!['dual', '8a', '8b'].includes(mode)) throw new RangeError('Unknown v4 trim mode');

    // Choose once before departure, independently of route ID and verdict.
    // The solver still applies the route's existing dist_pod_trim_x separately.
    const aft = mode === '8a' || (mode === 'dual' && (payload >= 30 || grade >= 5));
    const params = {
      pack_com_aft_offset: aft ? 0.030 : 0.015,
      regen_k: 7500, regen_c: 3,
      boot_lift_thresh: 4, boot_lift_span: 4,
      pole_lift_thresh: 1.5, pole_lift_span: 2,
    };
    // On deformable ground the solver can inherit cSoil from ground_c.
    // Keep the soil calibration separate from the proposed rigid-pad damping.
    if (sc.terrain?.soilModel !== 'bekker') params.ground_c = 15;
    return params;
  }

  return { overrides };
});
