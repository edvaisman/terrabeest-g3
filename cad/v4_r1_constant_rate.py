#!/usr/bin/env python3
"""
[Antigravity] TerraBeest v4 (AG-3) — Physically Accounted Direct-Shuttle Constant-Rate
R1 Sizing, Nonlinear Euler-Bernoulli Elastica, Metal Coil Lower Bounds & Bumper Audit.

Zero non-stdlib dependencies; deterministic read-only output.

Directly addresses the #25 / #5 findings:
  1. Reproduces straight-arm secant stiffening and full-travel fatigue deficit of the
     single-pass 250 mm hollow Ti-6Al-4V tubes (both stock 7.40/5.40 mm and rejected
     6.80/5.10 mm).
  2. Computes minimum-mass helical metal coil springs (Ti-6Al-4V and Beta-C Ti, Wahl
     factor) showing why metal coils alone exceed 194-426 g/pair before housings/stops.
  3. Evaluates the AG-3 Direct-Shuttle Tapered UD S2-Glass/Epoxy Uniform-Stress Leaf
     Spring + Independent 80A PU Chassis Bumper Bypass (parsed from
     cad/v4_r1_constant_rate.scad):
       - Exact nonlinear Euler-Bernoulli elastica integration (zero small-angle shortcuts),
       - Flexural yield SF, Modified Goodman 10^6-cycle SF, root ILSS SF across full
         simulated envelopes (CORE_01 boots/poles, CORE_07 log, HOLD_04 35 kg, HOLD_06 jam),
       - Equivalent moving inertia m_regen vs solver 0.140 kg,
       - Full per-pair BOM mass (leaves, clamps, shuttle, roller, fasteners, PU stops,
         lockout, optional Notch-2/3 fulcrum pad) and honest delta vs Gen 3.1 140 g BOM.

Usage:
  python3 cad/v4_r1_constant_rate.py [--sim-json path/to/r1_bumper.json] [--pretty]
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

from verify_hardware_sizing import parse_scad_params

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent

# Material constants (MPa, g/mm^3)
TI64 = dict(name="Ti-6Al-4V", G=44_000.0, sy_shear=508.0, se_shear=260.0, su_shear=950.0 / math.sqrt(3), rho=4.43e-3)
BETATI = dict(name="Beta-C Ti", G=39_000.0, sy_shear=680.0, se_shear=340.0, su_shear=1200.0 / math.sqrt(3), rho=4.82e-3)
S2GLASS = dict(name="UD S2-Glass/Epoxy", E=50_000.0, sy_flex=1200.0, se_flex=360.0, su_flex=1400.0, ilss=55.0, rho=1.96e-3)
AL7075_RHO = 2.81e-3
PU80A_RHO = 1.20e-3

# Full-duration simulated travel envelopes (mm, Node 22.22.0, dt=0.5 ms, ed17f19)
DEFAULT_ENVELOPES = {
    "G3_stock_11000": {
        "CORE_01_boots": (-20.925, 22.611),
        "CORE_01_poles": (-20.400, 23.114),
        "CORE_07_poles": (-7.722, 26.713),
        "HOLD_04_boots": (-24.610, 24.610),
        "HOLD_06_jam":   (-22.197, 41.384),
    },
    "N1_k9000_q22": {
        "CORE_01_boots": (-23.660, 23.660),
        "CORE_01_poles": (-23.114, 23.114),
        "CORE_07_poles": (-10.000, 27.870),
        "HOLD_04_boots": (-24.870, 24.870),
        "HOLD_06_jam":   (-22.500, 41.060),
    },
    "G4_8b_7500": {
        "CORE_01_boots": (-25.890, 25.690),
        "CORE_01_poles": (-25.590, 25.590),
        "CORE_07_poles": (-10.000, 28.770),
        "HOLD_04_boots": (-25.940, 25.940),
        "HOLD_06_jam":   (-23.000, 37.560),
    },
}


def tapered_width(x: float, L: float, b0: float, b_tip: float) -> float:
    return b0 + (b_tip - b0) * (x / L)


def small_deflection_k(L: float, b0: float, b_tip: float, t: float, E: float = S2GLASS["E"], n_steps: int = 800) -> float:
    """Exact Euler-Bernoulli small-deflection stiffness (N/mm) via virtual work."""
    dx = L / n_steps
    comp = 0.0
    for i in range(n_steps):
        x = (i + 0.5) * dx
        b = tapered_width(x, L, b0, b_tip)
        I = b * (t ** 3) / 12.0
        comp += ((L - x) ** 2) / (E * I) * dx
    return 1.0 / comp


def solve_leaf_elastica(F_N: float, L: float, b0: float, b_tip: float, t: float, E: float = S2GLASS["E"], n_steps: int = 400):
    """Exact nonlinear Euler-Bernoulli elastica for a tapered cantilever under transverse tip load F_N."""
    ds = L / n_steps
    xs = [i * ds for i in range(n_steps + 1)]
    theta = [0.0] * (n_steps + 1)
    y = [0.0] * (n_steps + 1)
    for _ in range(12):
        x_tip = xs[-1]
        th = 0.0
        cur_x = 0.0
        cur_y = 0.0
        nx, ny, nt = [0.0], [0.0], [0.0]
        for i in range(n_steps):
            s_mid = (i + 0.5) * ds
            x_mid = 0.5 * (xs[i] + xs[i + 1])
            b_mid = tapered_width(s_mid, L, b0, b_tip)
            I_mid = b_mid * (t ** 3) / 12.0
            M_mid = F_N * max(0.0, x_tip - x_mid)
            dth = (M_mid / (E * I_mid)) * ds
            th_mid = th + 0.5 * dth
            th += dth
            cur_x += math.cos(th_mid) * ds
            cur_y += math.sin(th_mid) * ds
            nx.append(cur_x)
            ny.append(cur_y)
            nt.append(th)
        diff = abs(nx[-1] - xs[-1])
        xs, y, theta = nx, ny, nt
        if diff < 1e-9:
            break

    x_tip = xs[-1]
    sig_max = 0.0
    sig_x = 0.0
    for i in range(n_steps):
        s_i = i * ds
        b_i = tapered_width(s_i, L, b0, b_tip)
        M_i = F_N * max(0.0, x_tip - xs[i])
        sig_i = 6.0 * M_i / (b_i * t * t)
        if sig_i > sig_max:
            sig_max = sig_i
            sig_x = s_i
    return {
        "F_N": F_N,
        "y_tip_mm": y[-1],
        "foreshorten_mm": L - xs[-1],
        "tip_deg": math.degrees(theta[-1]),
        "sigma_max_MPa": sig_max,
        "sigma_max_at_mm": sig_x,
        "tau_root_MPa": 1.5 * abs(F_N) / (b0 * t),
    }


def force_for_deflection(q_mm: float, L: float, b0: float, b_tip: float, t: float, E: float = S2GLASS["E"]):
    """Invert solve_leaf_elastica(F) -> q_mm by secant iteration."""
    if abs(q_mm) < 1e-9:
        return solve_leaf_elastica(0.0, L, b0, b_tip, t, E)
    sign = 1.0 if q_mm > 0 else -1.0
    target = abs(q_mm)
    k_lin = small_deflection_k(L, b0, b_tip, t, E)
    f0, f1 = k_lin * target * 0.95, k_lin * target * 1.05
    y0 = solve_leaf_elastica(f0, L, b0, b_tip, t, E)["y_tip_mm"]
    for _ in range(18):
        res = solve_leaf_elastica(f1, L, b0, b_tip, t, E)
        y1 = res["y_tip_mm"]
        if abs(y1 - target) < 1e-6:
            res["F_N"] *= sign
            res["y_tip_mm"] *= sign
            res["tip_deg"] *= sign
            return res
        denom = (y1 - y0) if abs(y1 - y0) > 1e-12 else 1e-12
        f2 = max(1e-6, f1 + (target - y1) * (f1 - f0) / denom)
        f0, y0, f1 = f1, y1, f2
    res = solve_leaf_elastica(f1, L, b0, b_tip, t, E)
    res["F_N"] *= sign
    res["y_tip_mm"] *= sign
    res["tip_deg"] *= sign
    return res


def eval_leaf_config(label: str, L: float, L_clamp: float, b0: float, b_tip: float, t: float,
                     envelopes: dict[str, tuple[float, float]], scad_p: dict[str, float]):
    if not (L > 0 and b0 > b_tip > 0 and t > 0):
        raise ValueError("Invalid tapered leaf geometry")
    k0_N_m = small_deflection_k(L, b0, b_tip, t) * 1000.0
    at18 = force_for_deflection(18.0, L, b0, b_tip, t)
    at22 = force_for_deflection(22.0, L, b0, b_tip, t)
    sec18 = 1000.0 * at18["F_N"] / 18.0
    sec22 = 1000.0 * at22["F_N"] / 22.0

    # 1. UD S2-Glass/Epoxy tapered leaf mass
    m_leaf_active_g = 0.5 * (b0 + b_tip) * L * t * S2GLASS["rho"]
    m_leaf_clamp_g = b0 * L_clamp * t * S2GLASS["rho"]
    m_leaf_g = m_leaf_active_g + m_leaf_clamp_g

    # 2. Pocketed 7075-T6 direct linear tendon shuttle + roller pin
    sw, sl, sh, swall = scad_p["shuttle_w_mm"], scad_p["shuttle_len_mm"], scad_p["shuttle_h_mm"], scad_p["shuttle_wall_mm"]
    v_shuttle = (sw * sl * sh) - (sw * (sl - 2 * swall) * (t + 1.0))
    m_shuttle_g = max(4.0, v_shuttle * AL7075_RHO) + 3.0  # +3.0 g ceramic roller & pin

    # 3. 7075-T6 root clamp plates (2x), 80A PU chassis bypass stops (2x), Ti M4 bolts + Notch-0 lockout pin
    m_clamps_g = 2.0 * L_clamp * (b0 + 8.0) * scad_p["clamp_plate_t_mm"] * AL7075_RHO
    m_stops_g = 2.0 * math.pi * ((scad_p["bumper_pad_d_mm"] / 2.0)**2) * scad_p["bumper_pad_h_mm"] * PU80A_RHO
    m_fasteners_g = 6.0  # 2x M4x22 Ti bolts+nuts (3.5 g) + Notch-0 lockout pin & guide bush (2.5 g)
    m_single_g = m_leaf_g + m_shuttle_g + m_clamps_g + m_stops_g + m_fasteners_g

    # Equivalent moving inertia reflected to tendon displacement q (Rayleigh 1st mode ~0.11*m_active + shuttle)
    m_regen_eq_kg = (m_shuttle_g + 0.11 * m_leaf_active_g) / 1000.0

    env_out = {}
    for name, (lo, hi) in envelopes.items():
        r_lo = force_for_deflection(lo, L, b0, b_tip, t)
        r_hi = force_for_deflection(hi, L, b0, b_tip, t)
        s_lo = -r_lo["sigma_max_MPa"] if lo < 0 else r_lo["sigma_max_MPa"]
        s_hi = -r_hi["sigma_max_MPa"] if hi < 0 else r_hi["sigma_max_MPa"]
        alt = abs(s_hi - s_lo) / 2.0
        mean = abs(s_hi + s_lo) / 2.0
        pk = max(abs(s_lo), abs(s_hi))
        tau_pk = max(r_lo["tau_root_MPa"], r_hi["tau_root_MPa"])
        env_out[name] = {
            "min_mm": lo, "max_mm": hi,
            "peak_F_N": round(max(abs(r_lo["F_N"]), abs(r_hi["F_N"])), 1),
            "peak_tip_deg": round(max(abs(r_lo["tip_deg"]), abs(r_hi["tip_deg"])), 2),
            "foreshorten_mm": round(max(r_lo["foreshorten_mm"], r_hi["foreshorten_mm"]), 2),
            "peak_flex_MPa": round(pk, 1),
            "yield_sf": round(S2GLASS["sy_flex"] / pk, 2),
            "goodman_1e6_sf": round(1.0 / (alt / S2GLASS["se_flex"] + mean / S2GLASS["su_flex"]), 2),
            "ilss_sf": round(S2GLASS["ilss"] / max(1e-6, tau_pk), 1),
        }

    return {
        "label": label,
        "geometry_mm": {"L": L, "L_clamp": L_clamp, "total_L": L + L_clamp, "b0": b0, "b_tip": b_tip, "t": t},
        "stiffness_N_m": {
            "small_signal": round(k0_N_m, 1),
            "secant_18mm": round(sec18, 1),
            "secant_22mm": round(sec22, 1),
            "rig3_18mm_dev_pct": round(100.0 * (sec18 / k0_N_m - 1.0), 2),
        },
        "mass_g": {
            "leaf": round(m_leaf_g, 2),
            "shuttle_roller": round(m_shuttle_g, 2),
            "clamps_7075": round(m_clamps_g, 2),
            "pu_stops": round(m_stops_g, 2),
            "bolts_lockout": m_fasteners_g,
            "single_assembly_g": round(m_single_g, 2),
            "pair_total_g": round(2.0 * m_single_g, 2),
        },
        "moving_inertia_kg": {
            "m_regen_eq_kg": round(m_regen_eq_kg, 4),
            "solver_regen_m_kg": 0.140,
            "ratio_vs_solver": round(m_regen_eq_kg / 0.140, 3),
        },
        "envelopes": env_out,
        "checks": {
            "fits_260mm_spine": (L + L_clamp) <= 260.0,
            "rig3_linearity_within_5pct": abs(sec18 / k0_N_m - 1.0) <= 0.05,
            "walk_goodman_ge_1_8": min(env_out["CORE_01_boots"]["goodman_1e6_sf"],
                                       env_out["CORE_01_poles"]["goodman_1e6_sf"]) >= 1.80,
            "jam_yield_ge_2_0": env_out["HOLD_06_jam"]["yield_sf"] >= 2.00,
            "ilss_sf_ge_5_0": min(v["ilss_sf"] for v in env_out.values()) >= 5.0,
        },
    }


def optimal_helical_coil(mat: dict, k_target_N_m: float, walk_env: tuple[float, float], jam_peak_mm: float):
    best = None
    k_N_mm = k_target_N_m / 1000.0
    for d10 in range(25, 85):
        d = d10 / 10.0
        for c10 in range(45, 115, 5):
            C = c10 / 10.0
            D = C * d
            if D + d > 38.0:
                continue
            Na = mat["G"] * (d**4) / (8.0 * (D**3) * k_N_mm)
            if not (4.0 <= Na <= 35.0):
                continue
            Kw = (4 * C - 1) / (4 * C - 4) + 0.615 / C
            L_free = (Na + 2.0) * d + 2.0 * jam_peak_mm + 4.0
            if L_free > 245.0:
                continue
            f_lo, f_hi = k_N_mm * walk_env[0], k_N_mm * walk_env[1]
            t_lo, t_hi = Kw * 8 * f_lo * D / (math.pi * d**3), Kw * 8 * f_hi * D / (math.pi * d**3)
            alt, mean = abs(t_hi - t_lo) / 2.0, abs(t_hi + t_lo) / 2.0
            gsf = 1.0 / (alt / mat["se_shear"] + mean / mat["su_shear"])
            t_jam = Kw * 8 * (k_N_mm * jam_peak_mm) * D / (math.pi * d**3)
            ysf_jam = mat["sy_shear"] / t_jam
            if gsf >= 1.80 and ysf_jam >= 2.00:
                m_g = (math.pi * D * (Na + 2.0)) * (math.pi / 4.0 * d**2) * mat["rho"]
                if best is None or m_g < best["single_coil_g"]:
                    best = {
                        "material": mat["name"], "k_target_N_m": k_target_N_m,
                        "wire_d_mm": d, "mean_D_mm": round(D, 1), "Na": round(Na, 1), "L_free_mm": round(L_free, 1),
                        "single_coil_g": round(m_g, 1), "pair_coils_only_g": round(2.0 * m_g, 1),
                        "walk_goodman_sf": round(gsf, 2), "jam_yield_sf": round(ysf_jam, 2),
                    }
    return best


def eval_straight_arm_tube(label: str, od: float, bore: float, L: float, arm: float, boss_od: float, boss_len: float,
                           envelopes: dict[str, tuple[float, float]]):
    J = math.pi / 32.0 * (od**4 - bore**4)
    kth = TI64["G"] * J / L
    kd0 = 1000.0 * kth / (arm**2)
    th18 = math.asin(18.0 / arm)
    sec18 = 1000.0 * (kth * th18 / (arm * math.cos(th18))) / 18.0
    vol = math.pi / 4.0 * (L * (od**2 - bore**2) + 2.0 * boss_len * (boss_od**2 - bore**2))
    m_tube_g = vol * TI64["rho"]
    env_out = {}
    for name, (lo, hi) in envelopes.items():
        t_lo = math.asin(lo / arm) * TI64["G"] * od / (2.0 * L)
        t_hi = math.asin(hi / arm) * TI64["G"] * od / (2.0 * L)
        alt, mean = abs(t_hi - t_lo) / 2.0, abs(t_hi + t_lo) / 2.0
        pk = max(abs(t_lo), abs(t_hi))
        env_out[name] = {
            "peak_shear_MPa": round(pk, 1),
            "yield_sf": round(TI64["sy_shear"] / pk, 2),
            "goodman_1e6_sf": round(1.0 / (alt / TI64["se_shear"] + mean / TI64["su_shear"]), 2),
        }
    return {
        "label": label, "od_mm": od, "bore_mm": bore,
        "k0_N_m": round(kd0, 1), "secant_18mm_N_m": round(sec18, 1),
        "rig3_18mm_dev_pct": round(100.0 * (sec18 / kd0 - 1.0), 2),
        "single_tube_g": round(m_tube_g, 2),
        "envelopes": env_out,
    }


def build_report(sim_json_path: str | None = None) -> dict:
    p = parse_scad_params(str(HERE / "v4_r1_constant_rate.scad"))
    ana = json.loads((ROOT / "g3_analytical.json").read_text(encoding="utf-8"))
    bom = ana["gen3_bom"]
    r1_bom_g = next(x["mass_kg"] for x in bom["items"] if x["subsystem"] == "Regenerative Diff (R1)") * 1000.0

    envs = {k: dict(v) for k, v in DEFAULT_ENVELOPES.items()}
    bumper_summary = {}
    if sim_json_path:
        sim = json.loads(Path(sim_json_path).read_text(encoding="utf-8"))
        for row in sim.get("rows", []):
            cid, sc = row["config"], row["scenario"]
            bumper_summary.setdefault(cid, {})[sc] = {
                "invWposW": row["invWposW"], "extPct": row["meanExtGndPct"], "L5N": row["meanL5S1N"],
                "passed": row["passed"], "fails": row["fails"],
                "boots_pk_mm": row["boots"]["peak_mm"], "poles_pk_mm": row["poles"]["peak_mm"],
                "boots_beyond_pct": row["boots"]["beyond_pct"], "bumper_damp_W": row["bumper_damp_total_W"],
                "bumper_pk_F_N": max(row["boots"]["bumper_peak_force_N"], row["poles"]["bumper_peak_force_N"]),
                "bumper_pk_E_J": max(row["boots"]["bumper_peak_elastic_J"], row["poles"]["bumper_peak_elastic_J"]),
            }
            key = "G3_stock_11000" if cid == "G3_stock" else ("N1_k9000_q22" if cid == "N1_k9000_q22" else None)
            if key and sc == "CORE_01_Level60s":
                envs[key]["CORE_01_boots"] = (row["boots"]["min_mm"], row["boots"]["max_mm"])
                envs[key]["CORE_01_poles"] = (row["poles"]["min_mm"], row["poles"]["max_mm"])
            elif key and sc == "CORE_07_Log45cm":
                envs[key]["CORE_07_poles"] = (row["poles"]["min_mm"], row["poles"]["max_mm"])
            elif key and sc == "HOLD_04_Heavy35kg":
                envs[key]["HOLD_04_boots"] = (row["boots"]["min_mm"], row["boots"]["max_mm"])
            elif key and sc == "HOLD_06_JamEject":
                envs[key]["HOLD_06_jam"] = (row["boots"]["min_mm"], row["boots"]["max_mm"])

    g3_tube = eval_straight_arm_tube("Gen 3.1 stock 7.40/5.40 mm Ti tube", 7.40, 5.40, 250.0, 58.0, 10.0, 12.0, envs["G3_stock_11000"])
    rej_tube = eval_straight_arm_tube("Rejected #25 6.80/5.10 mm Ti tube", 6.80, 5.10, 250.0, 58.0, 10.0, 12.0, envs["G4_8b_7500"])

    coils = [
        optimal_helical_coil(TI64, 11000.0, envs["G3_stock_11000"]["CORE_01_poles"], 41.384),
        optimal_helical_coil(BETATI, 11000.0, envs["G3_stock_11000"]["CORE_01_poles"], 41.384),
        optimal_helical_coil(TI64, 7500.0, envs["G4_8b_7500"]["CORE_01_boots"], 37.560),
        optimal_helical_coil(BETATI, 7500.0, envs["G4_8b_7500"]["CORE_01_boots"], 37.560),
    ]

    leaf_11k = eval_leaf_config(
        "AG-3A Stock-Rate Drop-In (11,000 N/m, CAD nominal)",
        p["leaf_active_len_mm"], p["leaf_clamp_len_mm"], p["leaf_root_w_mm"], p["leaf_tip_w_mm"], p["leaf_thick_mm"],
        envs["G3_stock_11000"], p,
    )
    leaf_9k = eval_leaf_config(
        "AG-3B Notch-Indexed (9,000 N/m Notch 1 -> 11,000 N/m Notch 2/3 fulcrum)",
        232.0, 18.0, 25.99, 5.00, 7.70, envs["N1_k9000_q22"], p,
    )
    L_climb = 232.0 - p["fulcrum_shift_mm"]
    b_fulc = tapered_width(p["fulcrum_shift_mm"], 232.0, 25.99, 5.00)
    k_climb_N_m = small_deflection_k(L_climb, b_fulc, 5.00, 7.70) * 1000.0
    r_climb = force_for_deflection(19.87, L_climb, b_fulc, 5.00, 7.70)
    leaf_9k["notch2_climb_fulcrum"] = {
        "fulcrum_shift_mm": p["fulcrum_shift_mm"],
        "L_climb_mm": round(L_climb, 1),
        "k_climb_N_m": round(k_climb_N_m, 1),
        "climb_peak_q_mm": 19.87,
        "climb_peak_flex_MPa": round(r_climb["sigma_max_MPa"], 1),
        "climb_goodman_1e6_sf": round(S2GLASS["se_flex"] / r_climb["sigma_max_MPa"], 2),
        "added_fulcrum_mass_pair_g": 12.0,
    }
    leaf_7500 = eval_leaf_config(
        "AG-3C Soft Constant-Rate Reference (7,500 N/m)",
        232.0, 18.0, 27.81, 5.00, 7.10, envs["G4_8b_7500"], p,
    )

    for cfg in (leaf_11k, leaf_9k, leaf_7500):
        extra = cfg.get("notch2_climb_fulcrum", {}).get("added_fulcrum_mass_pair_g", 0.0)
        tot_pair = cfg["mass_g"]["pair_total_g"] + extra
        cfg["bom_delta_vs_g3_140g"] = round(tot_pair - r1_bom_g, 2)
        cfg["projected_dry_mass_kg"] = round(bom["total_dry_mass_kg"] + (tot_pair - r1_bom_g) / 1000.0, 4)

    return {
        "study": "AG-3 direct-shuttle constant-rate R1 sizing & elastica verification (analytical; 0/4 bench rigs executed)",
        "gen3_r1_bom_pair_g": r1_bom_g,
        "gen3_dry_mass_kg": bom["total_dry_mass_kg"],
        "straight_arm_ti_tubes": [g3_tube, rej_tube],
        "helical_metal_coil_bounds": coils,
        "s2_glass_constant_radius_candidates": [leaf_11k, leaf_9k, leaf_7500],
        "bumper_work_audit": bumper_summary,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--sim-json", help="Optional JSON output from experiments/v4_r1_notch_rate.js")
    ap.add_argument("--pretty", action="store_true")
    args = ap.parse_args()
    rep = build_report(args.sim_json)
    print(json.dumps(rep, indent=2 if args.pretty else None, allow_nan=False))


if __name__ == "__main__":
    main()
