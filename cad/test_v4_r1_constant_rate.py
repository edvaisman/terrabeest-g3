#!/usr/bin/env python3
"""[Antigravity] Unit tests for cad/v4_r1_constant_rate.py."""
import math
import unittest

import v4_r1_constant_rate as m


class TestV4R1ConstantRate(unittest.TestCase):
    def test_elastica_matches_small_deflection_at_tiny_load(self):
        L, b0, b_tip, t = 232.0, 26.34, 5.0, 8.2
        k_small = m.small_deflection_k(L, b0, b_tip, t)
        res = m.solve_leaf_elastica(0.5, L, b0, b_tip, t)
        k_elastica = 0.5 / res["y_tip_mm"]
        self.assertAlmostEqual(k_elastica, k_small, delta=1e-4)

    def test_force_inversion_round_trip(self):
        L, b0, b_tip, t = 232.0, 26.34, 5.0, 8.2
        for q in (-23.114, 18.0, 41.384):
            r = m.force_for_deflection(q, L, b0, b_tip, t)
            self.assertAlmostEqual(r["y_tip_mm"], q, delta=1e-4)

    def test_reproduces_pr25_rejected_ti_tube(self):
        rep = m.build_report()
        rej = rep["straight_arm_ti_tubes"][1]
        self.assertAlmostEqual(rej["k0_N_m"], 7507.4, delta=0.5)
        self.assertAlmostEqual(rej["secant_18mm_N_m"], 8030.0, delta=1.0)
        self.assertLess(rej["envelopes"]["CORE_01_boots"]["goodman_1e6_sf"], 1.0)

    def test_reproduces_gen31_stock_tube_jam_yield(self):
        rep = m.build_report()
        g3 = rep["straight_arm_ti_tubes"][0]
        self.assertLess(g3["envelopes"]["HOLD_06_jam"]["yield_sf"], 1.0)
        self.assertGreater(g3["rig3_18mm_dev_pct"], 5.0)

    def test_all_three_s2_glass_candidates_clear_every_margin(self):
        rep = m.build_report()
        for cfg in rep["s2_glass_constant_radius_candidates"]:
            for k, v in cfg["checks"].items():
                self.assertTrue(v, f"{cfg['label']} failed check {k}")
            self.assertLess(abs(cfg["stiffness_N_m"]["rig3_18mm_dev_pct"]), 1.5)

    def test_notch2_fulcrum_restores_climb_rate(self):
        rep = m.build_report()
        n1 = rep["s2_glass_constant_radius_candidates"][1]
        f = n1["notch2_climb_fulcrum"]
        self.assertAlmostEqual(f["k_climb_N_m"], 11000.0, delta=350.0)
        self.assertGreaterEqual(f["climb_goodman_1e6_sf"], 1.8)

    def test_metal_coil_bounds_exceed_leaf_pair_mass(self):
        rep = m.build_report()
        leaf_11k_pair = rep["s2_glass_constant_radius_candidates"][0]["mass_g"]["pair_total_g"]
        for c in rep["helical_metal_coil_bounds"]:
            if c["k_target_N_m"] == 11000.0:
                self.assertGreater(c["pair_coils_only_g"], leaf_11k_pair)

    def test_invalid_leaf_geometry_raises(self):
        with self.assertRaises(ValueError):
            m.eval_leaf_config("bad", 232.0, 18.0, 5.0, 10.0, 8.0, m.DEFAULT_ENVELOPES["G3_stock_11000"], {})

    def test_overthick_leaf_fails_goodman(self):
        p = m.parse_scad_params(str(m.HERE / "v4_r1_constant_rate.scad"))
        bad = m.eval_leaf_config("overthick", 232.0, 18.0, 15.0, 5.0, 11.0, m.DEFAULT_ENVELOPES["G3_stock_11000"], p)
        self.assertFalse(bad["checks"]["walk_goodman_ge_1_8"])


if __name__ == "__main__":
    unittest.main()
