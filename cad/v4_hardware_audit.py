#!/usr/bin/env python3
"""Read-only RFC #23 audit. Dimensions in mm, stresses in MPa, torques in N mm."""
import argparse
import json
import math
from pathlib import Path
import subprocess

from verify_hardware_sizing import parse_scad_params

HERE = Path(__file__).resolve().parent
# Gen 3.1 machined, shot-peened Ti-6Al-4V assumptions. Use a von Mises
# conversion for the mean-stress intercept in the absence of shear UTS data.
G = 44_000
YIELD = 508
ENDURANCE = 260
ULTIMATE = 950 / math.sqrt(3)
DENSITY = 4.43e-3  # g/mm³


def section(p):
    od, bore = p["torsion_bar_d_mm"], p["torsion_bar_id_mm"]
    length, boss = p["torsion_bar_len_mm"], p["spline_boss_od_mm"]
    ends = 2 * p["spline_boss_len_mm"]
    if not (0 < bore < od < boss and length > 0 and ends > 0):
        raise ValueError("Invalid tube or boss geometry")
    volume = math.pi / 4 * (length * (od**2 - bore**2) + ends * (boss**2 - bore**2))
    polar = math.pi / 32 * (od**4 - bore**4)
    return {"tube_with_bosses_g": volume * DENSITY, "wall_mm": (od-bore)/2,
            "polar_mm4": polar, "k_theta_Nmm_rad": G * polar / length}


def travel(p, arm, lo, hi):
    """Map the signed excursion envelope through the actual straight clevis arm."""
    if not -arm < lo < hi < arm:
        raise ValueError("Travel must be ordered and within the arm radius")
    kt = section(p)["k_theta_Nmm_rad"]
    stress_per_rad = G * p["torsion_bar_d_mm"] / (2 * p["torsion_bar_len_mm"])
    t_lo, t_hi = (math.asin(q / arm) * stress_per_rad for q in (lo, hi))
    alt, bias = (t_hi - t_lo)/2, abs(t_hi + t_lo)/2
    peak = max(abs(lo), abs(hi))
    theta = math.asin(peak / arm)
    # Virtual work F dq = T dθ, with q = r sin θ.
    force = kt * theta / (arm * math.cos(theta))
    return {
        "min_mm": lo, "max_mm": hi, "peak_deg": math.degrees(theta),
        "peak_torque_Nm": kt * theta / 1000, "peak_force_N": force,
        "secant_N_m": 1000 * force / peak,
        "peak_shear_MPa": max(abs(t_lo), abs(t_hi)),
        "yield_sf": YIELD / max(abs(t_lo), abs(t_hi)),
        "alternating_MPa": alt, "mean_abs_MPa": bias,
        "goodman_1e6_sf": 1 / (alt / ENDURANCE + bias / ULTIMATE),
    }


def minimum_span(target, arm, angle, allowable):
    """Best case for a uniform circular bar. A bore increases the required OD."""
    # k*r² = G*J/L with J <= pi*D^4/32. At fixed k, stress is
    # bounded below by a constant times L^(-3/4) at any imposed angle.
    factor = (32 * (target / 1000) * arm**2 / (math.pi * G))**0.25
    return (G * angle * factor / (2 * allowable))**(4/3)


def impact(mass, stiffness, damping):
    """Isolated unit-speed Kelvin–Voigt impact, zero tensile reaction, SI inputs."""
    if mass <= 0 or stiffness <= 0 or damping < 0:
        raise ValueError("Expected positive mass and stiffness, nonnegative damping")
    wn = math.sqrt(stiffness / mass)
    zeta = damping / (2 * mass * wn)
    if not zeta < 1:
        raise ValueError("Underdamped model only")
    wd = wn * math.sqrt(1 - zeta*zeta)
    # Separation occurs when k*x+c*v reaches zero during rebound.
    release = 2 * math.acos(zeta) / wd
    restitution = math.exp(-zeta * wn * release)
    return {"damping_Ns_m": damping, "zeta": zeta, "contact_ms": 1000 * release,
            "restitution": restitution, "returned_energy_pct": 100 * restitution**2,
            "compression_mm_at_1m_s": 1000 * math.sqrt(restitution) / wn}


def audit(data):
    old = parse_scad_params(HERE / "r1_rocker_diff.scad")
    new = parse_scad_params(HERE / "v4_r1_rocker.scad")
    arm = old["rocker_arm_r_mm"]
    for key in ("torsion_bar_len_mm", "spline_boss_od_mm", "spline_boss_len_mm"):
        if old[key] != new[key]:
            raise ValueError(f"Beam interface mismatch in {key}")
    bom = json.loads((HERE.parent / "g3_analytical.json").read_text())["gen3_bom"]
    base = next(x for x in bom["items"] if x["subsystem"] == "Regenerative Diff (R1)")
    delta = base["qty"] * (section(new)["tube_with_bosses_g"] - section(old)["tube_with_bosses_g"])
    dry = bom["total_dry_mass_kg"] + delta/1000

    def stiffness(p):
        return 1000 * section(p)["k_theta_Nmm_rad"] / arm**2

    corners = [stiffness(dict(new, torsion_bar_d_mm=new["torsion_bar_d_mm"]+d,
                             torsion_bar_id_mm=new["torsion_bar_id_mm"]+b))
               for d in (-0.02, 0.02) for b in (-0.02, 0.02)]
    stop = data["regen_max_q"] * 1000
    cases = {key: travel(new, arm, -q, q) for key, q in
             (("walking", 11), ("rig3", 12), ("rig3_span", 18), ("bumper", stop))}
    target = data["probe"]["regen_k"]

    def travel_table(runs, geometry):
        table = {}
        for run in runs:
            row = table[run["id"]] = {}
            for s in run["stats"]:
                response = travel(geometry, arm, s["min_mm"], s["max_mm"])
                row[s["pair"]] = {
                    **response,
                    "peak_time_s": s["peak_time_s"],
                    "beyond_pct": 100 * s["beyond_steps"] / run["steps"],
                    "bumper_entries": s["bumper_entries"],
                }
        return table

    dynamic = travel_table(data.get("traces", []), new)
    for row in dynamic.values():
        for pair in row.values():
            angle = math.radians(pair["peak_deg"])
            pair["best_case_span_mm_yield_sf2"] = minimum_span(target, arm, angle, YIELD/2)
            pair["best_case_span_mm_fully_reversed_sf1_8"] = minimum_span(target, arm, angle, ENDURANCE/1.8)
    return {
        "runtime": {k: data[k] for k in ("node", "v8", "dt")},
        "tube": {**section(new), "target_N_m": target, "small_signal_N_m": stiffness(new),
                 "diameter_corners_N_m": [min(corners), max(corners)]},
        "mass": {"change_pair_g": delta, "pair_with_original_allowance_g": 1000 * base["mass_kg"] + delta,
                 "tube_only_substitution_dry_kg": dry, "remaining_above_4kg_g": 1000 * (dry - 4)},
        "nominal": cases,
        "gen31_travel_envelope": travel_table(data.get("baseline", []), old),
        "simulated_travel_envelope": dynamic,
        "checks": {
            "small_signal_within_5pct": abs(stiffness(new)/target - 1) <= 0.05,
            "rig3_secant_within_5pct": abs(cases["rig3_span"]["secant_N_m"]/target - 1) <= 0.05,
            "nominal_walk_sf_ge_1_8": cases["walking"]["goodman_1e6_sf"] >= 1.8,
            "bumper_yield_sf_ge_2": cases["bumper"]["yield_sf"] >= 2,
            "travel_envelopes_yield_sf_ge_2": all(s["yield_sf"] >= 2 for row in dynamic.values()
                                                   for s in row.values()) if dynamic else None,
        },
        "rigid_contact": {tip: [impact(m, data["ground_k"], c)
                                 for c in (data["ground_c"], data["probe"]["ground_c"])]
                          for tip, m in data["tip_kg"].items()},
        "unchanged_soil_Ns_m": data["soil_c"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs-only", action="store_true", help="Skip the travel simulations")
    args = parser.parse_args()
    command = ["node", str(HERE / "v4_r1_trace.js")]
    if args.inputs_only:
        command.append("--inputs-only")
    print(json.dumps(audit(json.loads(subprocess.check_output(command))), indent=2, allow_nan=False))
