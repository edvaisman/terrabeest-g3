import hashlib
import json
import math
import unittest

from reduce_wet_contact import reduce_run


def run(kind, waveform, windows=None, **settings):
    metadata = {
        "schema_version": 1,
        "kind": kind,
        "run_id": "synthetic-test",
        "windows": windows or [{"id": "steady", "start_s": 0, "end_s": 1}],
        **settings,
    }
    return reduce_run(json.dumps(metadata).encode(), waveform.encode())


class WetContactReductionTests(unittest.TestCase):
    def test_rotated_force_and_load_weighted_traction(self):
        # Surface normal (.6, 0, .8) and direction (.8, 0, -.6).
        # The three rows have (Fn, opposing Ft) = (100, 50), (200, 100), (200, 50) N.
        waveform = "t_s,fx_n,fy_n,fz_n,vx_mps,vy_mps,vz_mps\n0,20,0,110,.8,0,-.6\n.25,40,0,220,.8,0,-.6\n1,80,0,190,.8,0,-.6\n"
        result = run("tip", waveform, normal=[.6, 0, .8], travel_direction=[.8, 0, -.6], min_denominator_n=15)
        window = result["windows"][0]
        metric = window["metrics"]
        self.assertAlmostEqual(metric["peak_normal_n"], 200)
        self.assertAlmostEqual(metric["travel_m"], 1)
        self.assertAlmostEqual(metric["traction"]["peak_ratio"], 0.5)
        # The unequal intervals contribute 37.5 and 150 Ns of normal impulse.
        self.assertAlmostEqual(metric["traction"]["ratio_of_integrals"], 75 / 187.5)
        self.assertAlmostEqual(metric["opposing_ratio_of_integrals"], 75 / 187.5)
        self.assertEqual(window["max_sample_interval_s"], 0.75)
        self.assertEqual(result["input_sha256"]["waveform"], hashlib.sha256(waveform.encode()).hexdigest())

    def test_capstan_ratio_excludes_gap_at_low_tail(self):
        waveform = "t_s,high_n,tail_n,cable_speed_mps\n0,100,5,.5\n.2,100,5,.5\n.4,500,.2,.5\n.6,100,5,.5\n1,100,5,.5\n"
        result = run("fixed_capstan", waveform, groove_angle_deg=60, wraps=3.5, min_denominator_n=1)
        metric = result["windows"][0]["metrics"]
        self.assertEqual(metric["gain"]["usable_samples"], 4)
        self.assertAlmostEqual(metric["gain"]["usable_duration_s"], 0.6)
        self.assertAlmostEqual(metric["gain"]["ratio_of_integrals"], 20)
        self.assertAlmostEqual(metric["ideal_mu_from_integrated_gain"], math.log(20) / (14 * math.pi))
        self.assertEqual(metric["peak_high_n"], 500)
        self.assertIsNone(metric["gain_at_peak_high"])

    def test_censored_hold_keeps_observed_force_without_gain(self):
        window = {"id": "ramp", "start_s": 0, "end_s": 1, "status": "censored", "reason": "Fixture load limit"}
        waveform = "t_s,high_n,tail_n,cable_speed_mps\n0,100,7,0\n1,700,7,0\n"
        result = run("fixed_capstan", waveform, [window], groove_angle_deg=60, wraps=3.5, min_denominator_n=1)
        record = result["windows"][0]
        self.assertEqual(record["annotation"], window)
        self.assertEqual(record["metrics"]["peak_high_n"], 700)
        self.assertIsNone(record["metrics"]["gain"])
        self.assertIsNone(record["metrics"]["ideal_mu_from_integrated_gain"])

    def test_release_sums_signed_boundary_work(self):
        waveform = "t_s,high_n,tail_n,high_mps,tail_mps,shaft_nm,shaft_radps\n0,20,10,1,-1,2,1\n.25,30,10,1,-1,2,1\n1,60,10,1,-1,2,1\n"
        result = run("assembled_release", waveform)
        metric = result["windows"][0]["metrics"]
        self.assertEqual(metric["high_side_work_j"], 40)
        self.assertEqual(metric["tail_side_work_j"], -10)
        self.assertEqual(metric["shaft_work_j"], 2)
        self.assertEqual(metric["net_window_input_work_j"], 32)

    def test_rejects_nonfinite_columns_and_repeated_times(self):
        header = "t_s,high_n,tail_n,cable_speed_mps\n"
        config = {"groove_angle_deg": 60, "wraps": 3.5, "min_denominator_n": 1}
        with self.assertRaisesRegex(ValueError, "CSV line 3, high_n"):
            run("fixed_capstan", header + "0,100,5,0\n1,NaN,5,0\n", **config)
        with self.assertRaisesRegex(ValueError, "strictly at CSV line 3"):
            run("fixed_capstan", header + "0,100,5,0\n0,100,5,0\n", **config)


if __name__ == "__main__":
    unittest.main()
