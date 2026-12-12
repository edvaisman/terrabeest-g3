"""Tests for RFC #23. Run with python3 cad/test_v4_hardware_audit.py."""
import json
import math
import subprocess
import unittest

import v4_hardware_audit as hw


class HardwareAudit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.inputs = json.loads(subprocess.check_output([
            "node", str(hw.HERE / "v4_r1_trace.js"), "--inputs-only"
        ]))
        cls.table = hw.audit(cls.inputs)
        cls.tube = hw.parse_scad_params(hw.HERE / "v4_r1_rocker.scad")

    def test_nominal_and_full_span(self):
        tube = self.table["tube"]
        self.assertAlmostEqual(tube["small_signal_N_m"], 7507.413, places=3)
        self.assertEqual(tube["target_N_m"], 7500)
        self.assertAlmostEqual(tube["wall_mm"], 0.85)
        self.assertTrue(self.table["checks"]["bumper_yield_sf_ge_2"])
        self.assertTrue(self.table["checks"]["nominal_walk_sf_ge_1_8"])
        self.assertFalse(self.table["checks"]["rig3_secant_within_5pct"])
        self.assertIsNone(self.table["checks"]["travel_envelopes_yield_sf_ge_2"])

    def test_corresponding_work_and_stress(self):
        # Recover F from the finite difference of stored torsional energy.
        kt = self.table["tube"]["k_theta_Nmm_rad"]
        def energy(q):
            return 0.5 * kt * math.asin(q/58)**2

        for item in self.table["nominal"].values():
            x, h = item["max_mm"], 1e-5
            self.assertAlmostEqual((energy(x+h) - energy(x-h))/(2*h),
                                   item["peak_force_N"], places=5)
            shear = item["peak_torque_Nm"] * 1000 * 3.4 / self.table["tube"]["polar_mm4"]
            self.assertAlmostEqual(shear, item["peak_shear_MPa"])

    def test_goodman_mean_stress_and_travel_limits(self):
        forward = hw.travel(self.tube, 58, 0, 22)
        reverse = hw.travel(self.tube, 58, -22, 0)
        self.assertEqual(forward["goodman_1e6_sf"], reverse["goodman_1e6_sf"])
        self.assertAlmostEqual(forward["alternating_MPa"], forward["mean_abs_MPa"])
        self.assertLess(hw.travel(self.tube, 58, -26, 26)["goodman_1e6_sf"], 1.0)
        with self.assertRaises(ValueError):
            hw.travel(self.tube, 58, -60, 60)
        with self.assertRaises(ValueError):
            hw.section(dict(self.tube, torsion_bar_id_mm=7))

    def test_solid_bar_lower_bound(self):
        theta = math.asin(25.894/58)
        span = hw.minimum_span(7500, 58, theta, hw.ENDURANCE/1.8)
        self.assertGreater(span, 524)
        d = (32 * 7.5 * 58**2 * span / (math.pi * hw.G))**0.25
        self.assertAlmostEqual(hw.G * d * theta / (2 * span), hw.ENDURANCE/1.8)

    def test_mass_differential(self):
        # Two active annuli and two bores with unchanged boss outside diameters.
        area_change = math.pi / 4 * (6.8**2 - 7.4**2)
        bore_change = math.pi / 4 * (5.1**2 - 5.4**2)
        delta = 2 * (area_change * 250 - bore_change * 274) * hw.DENSITY
        mass = self.table["mass"]
        self.assertAlmostEqual(mass["pair_with_original_allowance_g"], 140 + delta)
        self.assertAlmostEqual(mass["tube_only_substitution_dry_kg"], 4.18 + delta/1000)

    def test_rigid_restitution(self):
        # Integrate the force law independently until first separation.
        for m in self.inputs["tip_kg"].values():
            for c in (15, 45):
                k, h, x, v = 22000, 1e-7, 0.0, 1.0
                for _ in range(100000):
                    force = k*x + c*v
                    if force <= 0:
                        break
                    v -= force*h/m
                    x += v*h
                result = hw.impact(m, k, c)
                self.assertAlmostEqual(-v, result["restitution"], delta=0.0001)
        self.assertEqual(hw.impact(0.1, 22000, 0)["restitution"], 1)
        with self.assertRaises(ValueError):
            hw.impact(0.1, 22000, 1000)

    def test_soil_constants_remain_distinct(self):
        self.assertEqual(self.inputs["soil_c"], {"firm_loam": 45, "loose_scree": 45,
                                                "wet_clay_mud": 55})
        self.assertEqual(self.inputs["probe"]["ground_c"], 15)


if __name__ == "__main__":
    unittest.main()
