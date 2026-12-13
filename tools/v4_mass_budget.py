#!/usr/bin/env python3
"""
[Antigravity] TerraBeest v4 (AG-4) — Reconciled G4 Mass Budget, Structural Margins,
2-Position Trim Detent Sizing & Exact I/L^2 Distal Inertia Conservation.

Zero non-stdlib dependencies; deterministic read-only output.

Reads the frozen Gen 3.1 BOM from g3_analytical.json (4.180 kg) and the parametric
2-position trim detent from cad/v4_trim_detent.scad, incorporates AG-3's constant-rate
S2-glass leaf R1 assembly mass (186.4 g AG-3A / 189.5 g AG-3B), verifies structural
margins for every lightweighted subsystem from first principles, and enforces exact
0.000 g I/L^2 mass conservation for Stage-2 / AG-2 simulation inputs.

Usage:
  python3 tools/v4_mass_budget.py [--pretty]
"""
from __future__ import annotations

import argparse
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

AL7075_RHO = 2.81e-3  # g/mm^3
AL7075_SY = 503.0     # MPa
TI64_RHO = 4.43e-3    # g/mm^3
TI64_SY_SHEAR = 508.0 # MPa
TI64_SE_SHEAR = 260.0 # MPa
CFRP_RHO = 1550.0     # kg/m^3 prepreg T800S/M40J


def parse_scad_params(path: Path) -> dict[str, float]:
    out = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*;", line)
        if m:
            out[m.group(1)] = float(m.group(2))
    return out


def audit_trim_detent(p: dict[str, float]) -> dict:
    """Volumetric mass and double-shear/bearing SFs for the twin-rail 2-position trim detent."""
    # Single rail C-channel + single pocketed carriage + single Ti pin + spring plunger/knob (3.5 g)
    v_rail = p["rail_len_mm"] * (p["rail_w_mm"] * p["rail_h_mm"] -
             (p["rail_w_mm"] - 2 * p["rail_wall_mm"]) * (p["rail_h_mm"] - p["rail_wall_mm"]))
    v_carr = p["carriage_len_mm"] * (p["carriage_w_mm"] * p["carriage_h_mm"] - p["rail_w_mm"] * p["rail_h_mm"])
    v_pin = math.pi * ((p["detent_pin_d_mm"] / 2.0) ** 2) * p["detent_pin_len_mm"]
    m_rail = v_rail * AL7075_RHO
    m_carr = v_carr * AL7075_RHO
    m_pin = v_pin * TI64_RHO
    m_plunger = 3.5  # stainless detent spring + knurled pull ring + circlip
    m_single = m_rail + m_carr + m_pin + m_plunger
    m_pair = 2.0 * m_single

    # Worst-case load: 35 kg payload on +10 deg climb (or 25 kg on -22 deg) -> static fore-aft force ~ 180 N;
    # 3x dynamic trail shock = 540 N shared across 2 rails (4 shear planes total, 2x bearing plates).
    F_static = 180.0
    F_shock = 540.0
    A_shear_tot = 4.0 * math.pi * ((p["detent_pin_d_mm"] / 2.0) ** 2)  # 2 pins in double shear
    tau_shock = F_shock / A_shear_tot
    tau_walk_amp = 0.5 * F_static / A_shear_tot
    A_bearing_tot = 2.0 * p["detent_pin_d_mm"] * p["index_plate_t_mm"]
    sig_bearing = F_shock / A_bearing_tot

    return {
        "stroke_mm": p["trim_stroke_mm"],
        "positions_mm": [10.0, 30.0],
        "selector_rule": "30 mm if payload >= 30 kg or |grade| >= 5 deg (uphill or downhill), else 10 mm (pre-departure manual detent)",
        "mass_breakdown_g": {
            "rails_7075_pair": round(2 * m_rail, 2),
            "carriages_7075_pair": round(2 * m_carr, 2),
            "ti_pins_pair": round(2 * m_pin, 2),
            "plungers_clips_pair": round(2 * m_plunger, 2),
            "pair_total_g": round(m_pair, 2),
        },
        "structural": {
            "F_static_N": F_static, "F_shock_3x_N": F_shock,
            "pin_shear_shock_MPa": round(tau_shock, 2),
            "pin_yield_sf": round(TI64_SY_SHEAR / tau_shock, 1),
            "pin_fatigue_1e6_sf": round(TI64_SE_SHEAR / tau_walk_amp, 1),
            "plate_bearing_shock_MPa": round(sig_bearing, 2),
            "plate_bearing_sf": round(AL7075_SY / sig_bearing, 1),
        },
    }


def audit_distal_tubes() -> dict:
    """Exact volumetric mass, Euler buckling, lower-cuff bending & I/L^2 derivation for G4 struts/poles."""
    # 1. Boot strut: hybrid M40J/T800S (E_eff = 175 GPa, sig_allow = 750 MPa), L = 1.15 m
    L_b = 1.15
    E_b = 175e9
    stages_b = [(0.35, 0.020, 0.0183), (0.35, 0.0185, 0.0167), (0.30, 0.0170, 0.0145)]
    m_b_tube_g = sum(f * L_b * math.pi / 4 * (do**2 - di**2) * CFRP_RHO for f, do, di in stages_b) * 1000.0
    I_b = sum(f * math.pi / 64 * (do**4 - di**4) for f, do, di in stages_b)
    P_eul_b = (math.pi**2 * E_b * I_b) / (L_b**2)
    I_low = math.pi / 64 * (0.017**4 - 0.0145**4)
    A_low = math.pi / 4 * (0.017**2 - 0.0145**2)
    M_yoke = 340.0 * 0.092  # 31.28 N*m peak design yoke moment
    sig_low = M_yoke * 0.0085 / I_low + 340.0 / A_low

    m_b_sub_g = round(m_b_tube_g + 16.0, 1)  # +16 g internal micro-sheaves & bonded end collars -> 112.0 g
    m_b_yoke_g = 58.0  # refined forged Ti-6Al-4V L-yoke (32 g) + carbide pad & DIN 150 N breakaway (26 g)
    m_b_phys_g = round(m_b_sub_g + m_b_yoke_g, 1)  # 170.0 g each (340 g/pair)
    boot_il2_exact_g = round(m_b_sub_g / 3.0 + m_b_yoke_g, 2)  # 95.33 g
    boot_sim_cons_g = 98.0  # strictly >= exact I/L^2

    # 2. Trekking pole: high-modulus M40J (E = 210 GPa), 14/12/10 x 0.9 mm, L = 1.25 m, F_peak = 180 N
    L_p = 1.25
    E_p = 210e9
    stages_p = [(0.40, 0.014, 0.0122), (0.35, 0.012, 0.0102), (0.25, 0.010, 0.0082)]
    m_p_tube_g = sum(f * L_p * math.pi / 4 * (do**2 - di**2) * CFRP_RHO for f, do, di in stages_p) * 1000.0
    I_p = sum(f * math.pi / 64 * (do**4 - di**4) for f, do, di in stages_p)
    P_eul_p = (math.pi**2 * E_p * I_p) / (L_p**2)

    m_p_sub_g = round(m_p_tube_g + 18.0, 1)  # +18 g internal fittings/ferrules -> 80.5 g
    m_p_grip_g = 42.0  # minimalist molded cork grip + pilot trigger at r = 0.29*L
    m_p_tip_g = 18.0   # Ti/carbide tip
    m_p_phys_g = round(m_p_sub_g + m_p_grip_g + m_p_tip_g, 1)  # 140.5 g each (281 g/pair)
    pole_il2_exact_g = round(m_p_sub_g / 3.0 + m_p_grip_g * (0.29**2) + m_p_tip_g, 2)  # 48.36 g
    pole_sim_cons_g = 75.0  # strictly >= exact I/L^2 (48.36 g); prevents +10 deg pole chatter seen at 60 g in PR #34

    return {
        "boot": {
            "tube_cfrp_volumetric_g": round(m_b_tube_g, 2),
            "tube_with_sheaves_g": m_b_sub_g,
            "yoke_pad_din_g": m_b_yoke_g,
            "physical_each_g": m_b_phys_g,
            "pair_g": round(2 * m_b_phys_g, 1),
            "IL2_exact_g": boot_il2_exact_g,
            "sim_conservative_g": boot_sim_cons_g,
            "euler_buckling_N": round(P_eul_b, 0),
            "euler_sf_340N": round(P_eul_b / 340.0, 2),
            "lower_cuff_MPa": round(sig_low / 1e6, 1),
            "lower_cuff_sf_750MPa": round(750e6 / sig_low, 2),
        },
        "pole": {
            "tube_cfrp_volumetric_g": round(m_p_tube_g, 2),
            "tube_with_fittings_g": m_p_sub_g,
            "grip_g": m_p_grip_g,
            "tip_g": m_p_tip_g,
            "physical_each_g": m_p_phys_g,
            "pair_g": round(2 * m_p_phys_g, 1),
            "IL2_exact_g": pole_il2_exact_g,
            "sim_conservative_g": pole_sim_cons_g,
            "euler_buckling_N": round(P_eul_p, 0),
            "euler_sf_180N": round(P_eul_p / 180.0, 2),
        },
    }


def audit_pole_capstan_downsize() -> dict:
    """Pole hubs carry <= 180 N (no descent slip heat); INA HF1416 (12.4 N*m) replaces HF2016 (28.5 N*m)."""
    T_pole_180 = 180.0 * 0.014  # 14 mm pitch radius on compact Ø28 mm 7075-T6 drum
    T_pole_340 = 340.0 * 0.014
    rated = 12.4
    return {
        "boot_hubs_2x": "Retain INA HF2016 (28.5 N*m) + finned Ø38 mm 7075-T6 drums + 4 mm Ti pawls (260 g)",
        "pole_hubs_2x": "INA HF1416 (12.4 N*m) + compact un-finned Ø28 mm 7075-T6 drums + Ti pawls (196 g, -64 g)",
        "pole_T_180N_Nm": round(T_pole_180, 2),
        "pole_sf_180N": round(rated / T_pole_180, 2),
        "pole_sf_340N_overload": round(rated / T_pole_340, 2),
    }


def build_mass_budget(scad_path: Path | None = None) -> dict:
    ana = json.loads((ROOT / "g3_analytical.json").read_text(encoding="utf-8"))
    g3_bom = ana["gen3_bom"]
    g3_total_g = round(g3_bom["total_dry_mass_kg"] * 1000.0, 2)

    p_detent = parse_scad_params(scad_path or (ROOT / "cad" / "v4_trim_detent.scad"))
    detent = audit_trim_detent(p_detent)
    distal = audit_distal_tubes()
    pole_hub = audit_pole_capstan_downsize()

    detent_g = detent["mass_breakdown_g"]["pair_total_g"]
    # AG-3A constant-rate S2-glass leaf R1 pair mass (from PR #32 cad/v4_r1_constant_rate.py)
    ag3a_r1_g = 186.4
    ag3b_fulcrum_extra_g = 3.1  # AG-3B 189.5 g vs AG-3A 186.4 g

    # Complete line-by-line Gen 3.1 -> Gen 4 BOM (grams)
    items = [
        dict(subsystem="Central Chassis & Pods", g3_g=800.0, g4_g=round(645.0 + detent_g, 2), is_distal=False,
             change=f"Hybrid UD T800S CFRP box-spar spine + bonded 7075-T6 nodes (-155 g) + 2-pos CoM trim detent (+{detent_g:.1f} g)"),
        dict(subsystem="Regenerative Diff (R1)", g3_g=140.0, g4_g=ag3a_r1_g, is_distal=False,
             change="AG-3A direct-shuttle tapered S2-glass leaf + 80A PU chassis bypass stops (+46.4 g; fixes #25 fatigue & jam yield)"),
        dict(subsystem="Capstan-Sprag Hub (x4)", g3_g=520.0, g4_g=456.0, is_distal=False,
             change="Retain 2x HF2016 finned boot hubs (260 g); downsize 2x pole hubs to INA HF1416 + Ø28 mm drums (-64 g; SF=4.92)"),
        dict(subsystem="Vane Dampers & Governors (x4)", g3_g=155.0, g4_g=126.0, is_distal=False,
             change="Retain boot rotary dampers/governors (78 g); compact pole governors for 180 N pole duty (-29 g)"),
        dict(subsystem="Series-Elastic Cartridges & Sheaves", g3_g=235.0, g4_g=200.0, is_distal=False,
             change="Ti-6Al-4V micro-coil housings + PEEK/ceramic hybrid sheaves (-35 g)"),
        dict(subsystem="Hip-Swing Cam-Jack", g3_g=230.0, g4_g=230.0, is_distal=False,
             change="Unchanged (dual 115 N*m slip-clutched cam sectors + Notch-1 self-gate)"),
        dict(subsystem="Smart Interface & Pilots", g3_g=360.0, g4_g=342.0, is_distal=False,
             change="Lightened Delrin/UHMWPE glide track + compact stock 2.0 N Neg'ator take-up reels (-18 g; <=1.0 N falsified in #34); original 7/3 N pilots kept"),
        dict(subsystem="Upper Gimbals (x4)", g3_g=330.0, g4_g=295.0, is_distal=False,
             change="Topology-optimized 7075-T6/CFRP sternum pole gimbals (-35 g); boot gimbals unchanged"),
        dict(subsystem="Ergonomic Harness", g3_g=440.0, g4_g=410.0, is_distal=False,
             change="UHMWPE-grid Dyneema hip belt + perforated EVA (-30 g); retains single-pull QR buckle"),
        dict(subsystem="Stays & Tendons", g3_g=210.0, g4_g=210.0, is_distal=False,
             change="Unchanged (Dyneema park stays, Ti hardware, 1.8 mm Technora tendons)"),
        dict(subsystem="Boot Struts — Tubes & Sheaves (Distal)", g3_g=220.0, g4_g=round(2 * distal["boot"]["tube_with_sheaves_g"], 2), is_distal="boot",
             change="Hybrid M40J/T800S tapered 20/18.5/17 mm tubes (0.85/0.90/1.25 mm walls; Euler SF=8.0, cuff SF=5.24)"),
        dict(subsystem="Boot Struts — Ti L-Yokes & Pads (Distal)", g3_g=130.0, g4_g=round(2 * distal["boot"]["yoke_pad_din_g"], 2), is_distal="boot",
             change="Refined forged Ti-6Al-4V 92 mm L-yokes (32 g ea) + carbide pads & DIN 150 N breakaway (-14 g/pair)"),
        dict(subsystem="Trekking Poles (Distal)", g3_g=410.0, g4_g=distal["pole"]["pair_g"], is_distal="pole",
             change="High-modulus M40J tapered 14/12/10x0.9 mm poles (Euler SF=4.10) + 42 g cork grips + 18 g Ti tips (-129 g/pair)"),
    ]
    for it in items:
        it["delta_g"] = round(it["g4_g"] - it["g3_g"], 2)

    g3_check_g = round(sum(it["g3_g"] for it in items), 2)
    assert abs(g3_check_g - g3_total_g) < 1e-6, f"G3 BOM mismatch: {g3_check_g} vs {g3_total_g}"

    g4_total_g = round(sum(it["g4_g"] for it in items), 2)
    g4_central_phys_g = round(sum(it["g4_g"] for it in items if not it["is_distal"]), 2)
    g4_boot_pair_g = round(sum(it["g4_g"] for it in items if it["is_distal"] == "boot"), 2)
    g4_pole_pair_g = round(sum(it["g4_g"] for it in items if it["is_distal"] == "pole"), 2)

    # Exact I/L^2 mass conservation for solver presets
    boot_sim_g = distal["boot"]["sim_conservative_g"]
    pole_sim_g = distal["pole"]["sim_conservative_g"]
    prox_shifted_g = round((g4_boot_pair_g - 2 * boot_sim_g) + (g4_pole_pair_g - 2 * pole_sim_g), 2)
    sim_central_g = round(g4_central_phys_g + prox_shifted_g, 2)
    sim_total_g = round(sim_central_g + 2 * boot_sim_g + 2 * pole_sim_g, 2)
    cons_err_g = round(abs(sim_total_g - g4_total_g), 6)

    # Optional terrain/fulcrum stackups against the 4,000 g hard gate
    soil_plates_g = 90.0        # clip-on 70/60 mm soil plates (#18, #26)
    descent_shift_allow_g = 90.0  # reserve budget for Codex #26 split descent-geometry mechanism (TBD)
    configs = {
        "core_g4_ag3a": {
            "dry_mass_kg": round(g4_total_g / 1000.0, 4),
            "margin_below_4kg_g": round(4000.0 - g4_total_g, 2),
            "meets_4kg_gate": g4_total_g <= 4000.0,
        },
        "g4_with_ag3b_fulcrum_and_soil_plates": {
            "dry_mass_kg": round((g4_total_g + ag3b_fulcrum_extra_g + soil_plates_g) / 1000.0, 4),
            "margin_below_4kg_g": round(4000.0 - (g4_total_g + ag3b_fulcrum_extra_g + soil_plates_g), 2),
            "meets_4kg_gate": (g4_total_g + ag3b_fulcrum_extra_g + soil_plates_g) <= 4000.0,
        },
        "g4_full_stack_incl_90g_descent_shift_reserve": {
            "dry_mass_kg": round((g4_total_g + ag3b_fulcrum_extra_g + soil_plates_g + descent_shift_allow_g) / 1000.0, 4),
            "margin_below_4kg_g": round(4000.0 - (g4_total_g + ag3b_fulcrum_extra_g + soil_plates_g + descent_shift_allow_g), 2),
            "meets_4kg_gate": (g4_total_g + ag3b_fulcrum_extra_g + soil_plates_g + descent_shift_allow_g) <= 4000.0,
        },
    }

    checks = {
        "g3_bom_anchor_exact": abs(g3_check_g - g3_total_g) < 1e-6,
        "mass_conservation_err_zero": cons_err_g == 0.0,
        "boot_sim_ge_exact_IL2": boot_sim_g >= distal["boot"]["IL2_exact_g"],
        "pole_sim_ge_exact_IL2": pole_sim_g >= distal["pole"]["IL2_exact_g"],
        "core_g4_le_4000g": configs["core_g4_ag3a"]["meets_4kg_gate"],
        "full_stack_le_4000g": configs["g4_full_stack_incl_90g_descent_shift_reserve"]["meets_4kg_gate"],
        "detent_pin_yield_sf_ge_2": detent["structural"]["pin_yield_sf"] >= 2.0,
        "detent_pin_fatigue_sf_ge_2": detent["structural"]["pin_fatigue_1e6_sf"] >= 2.0,
        "detent_bearing_sf_ge_2": detent["structural"]["plate_bearing_sf"] >= 2.0,
        "boot_euler_sf_ge_4": distal["boot"]["euler_sf_340N"] >= 4.0,
        "boot_cuff_sf_ge_4": distal["boot"]["lower_cuff_sf_750MPa"] >= 4.0,
        "pole_euler_sf_ge_3_5": distal["pole"]["euler_sf_180N"] >= 3.5,
        "pole_capstan_sf_ge_2_5": pole_hub["pole_sf_180N"] >= 2.5,
    }

    return {
        "study": "AG-4 reconciled G4 mass budget, trim detent & I/L^2 derivation (analytical; 0/4 bench rigs executed)",
        "gen3_baseline_g": g3_total_g,
        "gen4_core_g": g4_total_g,
        "net_savings_g": round(g3_total_g - g4_total_g, 2),
        "trim_detent": detent,
        "distal_tubes": distal,
        "pole_capstan_downsize": pole_hub,
        "solver_preset_inputs": {
            "frame_central_mass": round(sim_central_g / 1000.0, 5),
            "distal_boot_mass": round(boot_sim_g / 1000.0, 5),
            "distal_pole_mass": round(pole_sim_g / 1000.0, 5),
            "sim_total_dry_mass_kg": round(sim_total_g / 1000.0, 5),
            "proximal_shifted_to_chassis_g": prox_shifted_g,
            "mass_conservation_err_g": cons_err_g,
        },
        "stackup_configs": configs,
        "bom_items": items,
        "checks": checks,
        "all_checks_pass": all(checks.values()),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--pretty", action="store_true")
    args = ap.parse_args()
    rep = build_mass_budget()
    print(json.dumps(rep, indent=2 if args.pretty else None, allow_nan=False))
    raise SystemExit(0 if rep["all_checks_pass"] else 1)


if __name__ == "__main__":
    main()
