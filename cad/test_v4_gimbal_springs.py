#!/usr/bin/env python3
"""[Antigravity] Unit tests for cad/v4_gimbal_springs.py."""
import tempfile
import unittest
from pathlib import Path

import v4_gimbal_springs as gs


class TestV4GimbalSprings(unittest.TestCase):
    def test_all_checks_pass_and_zero_mass_error(self):
        rep = gs.build_report()
        self.assertTrue(rep["all_checks_pass"], rep["checks"])
        self.assertEqual(rep["solver_preset_inputs"]["mass_conservation_err_g"], 0.0)
        self.assertLessEqual(rep["mass_stackup_g"]["full_stack_incl_ag3b_soil_descent_g"], 4000.0)

    def test_stiffness_matches_target_band(self):
        rep = gs.build_report()
        kb = rep["boot_resonator"]["k_rot_Nm_rad"]
        kp = rep["pole_resonator"]["k_rot_Nm_rad"]
        self.assertAlmostEqual(kb, 6.50, delta=0.15)
        self.assertAlmostEqual(kp, 2.20, delta=0.10)

    def test_solver_inputs_sum_exactly(self):
        rep = gs.build_report()
        sp = rep["solver_preset_inputs"]
        tot_g = (sp["frame_central_mass"] + 2 * sp["distal_boot_mass"] + 2 * sp["distal_pole_mass"]) * 1000.0
        self.assertAlmostEqual(tot_g, rep["mass_stackup_g"]["core_g4_plus_resonators_g"], places=6)

    def test_metal_spiral_falsification_is_recorded(self):
        rep = gs.build_report()
        self.assertLess(rep["rejected_metal_spiral_audit"]["goodman_1e7_sf_at_real_amp"], 1.0)

    def test_overstressed_short_blade_fails_checks(self):
        scad = (gs.ROOT / "cad" / "v4_gimbal_springs.scad").read_text(encoding="utf-8")
        bad = scad.replace("boot_leaf_L_mm       = 126.0;", "boot_leaf_L_mm       = 65.0;")
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "bad.scad"
            p.write_text(bad, encoding="utf-8")
            rep = gs.build_report(p)
            self.assertFalse(rep["checks"]["boot_goodman_sf_ge_2_0"])
            self.assertFalse(rep["all_checks_pass"])


if __name__ == "__main__":
    unittest.main()
