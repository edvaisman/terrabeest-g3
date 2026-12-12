#!/usr/bin/env python3
"""[Antigravity] Unit tests for tools/v4_mass_budget.py."""
import tempfile
import unittest
from pathlib import Path

import v4_mass_budget as m


class TestV4MassBudget(unittest.TestCase):
    def test_all_checks_pass_and_zero_conservation_error(self):
        rep = m.build_mass_budget()
        self.assertTrue(rep["all_checks_pass"], rep["checks"])
        self.assertEqual(rep["solver_preset_inputs"]["mass_conservation_err_g"], 0.0)
        self.assertEqual(rep["gen3_baseline_g"], 4180.0)
        self.assertLessEqual(rep["gen4_core_g"], 4000.0)

    def test_solver_inputs_sum_to_bom_exactly(self):
        rep = m.build_mass_budget()
        sp = rep["solver_preset_inputs"]
        tot = sp["frame_central_mass"] + 2 * sp["distal_boot_mass"] + 2 * sp["distal_pole_mass"]
        self.assertAlmostEqual(tot * 1000.0, rep["gen4_core_g"], places=6)

    def test_conservative_IL2_bounds(self):
        rep = m.build_mass_budget()
        self.assertGreaterEqual(rep["distal_tubes"]["boot"]["sim_conservative_g"], rep["distal_tubes"]["boot"]["IL2_exact_g"])
        self.assertGreaterEqual(rep["distal_tubes"]["pole"]["sim_conservative_g"], rep["distal_tubes"]["pole"]["IL2_exact_g"])

    def test_r1_and_trim_detent_are_explicitly_included(self):
        rep = m.build_mass_budget()
        by_sub = {x["subsystem"]: x for x in rep["bom_items"]}
        self.assertGreater(by_sub["Regenerative Diff (R1)"]["delta_g"], 40.0)
        self.assertGreater(rep["trim_detent"]["mass_breakdown_g"]["pair_total_g"], 25.0)
        self.assertEqual(rep["trim_detent"]["stroke_mm"], 20.0)

    def test_full_stack_with_soil_plates_and_descent_reserve_under_4kg(self):
        rep = m.build_mass_budget()
        full = rep["stackup_configs"]["g4_full_stack_incl_90g_descent_shift_reserve"]
        self.assertTrue(full["meets_4kg_gate"])
        self.assertGreater(full["margin_below_4kg_g"], 0.0)

    def test_oversized_detent_breaks_4kg_gate_check(self):
        scad = (m.ROOT / "cad" / "v4_trim_detent.scad").read_text(encoding="utf-8")
        heavy = scad.replace("rail_len_mm          = 64.0;", "rail_len_mm          = 640.0;")
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "heavy.scad"
            p.write_text(heavy, encoding="utf-8")
            rep = m.build_mass_budget(p)
            self.assertFalse(rep["stackup_configs"]["g4_full_stack_incl_90g_descent_shift_reserve"]["meets_4kg_gate"])
            self.assertFalse(rep["all_checks_pass"])


if __name__ == "__main__":
    unittest.main()
