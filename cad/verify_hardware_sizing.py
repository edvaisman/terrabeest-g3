#!/usr/bin/env python3
"""
TerraBeest Gen 3.1 (Track D) — Parametric CAD Mass, Adhesive, Fatigue & Thermal
Verification Engine + Manufacturing-Reference GD&T SVG Drawing Generator.

Parses exact dimensional parameters directly from cad/*.scad, cross-checks against
g3_analytical.json, verifies Volkersen/peel adhesive margins, Modified Goodman
10^6-cycle fatigue SFs, INA HF2016 / pawl ratings, and thermal transients, and
emits three valid-XML orthographic tolerance drawings in cad/drawings/*.svg.

Zero non-stdlib dependencies; deterministic output.
"""

import json
import math
import os
import re
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAD_DIR = os.path.join(ROOT, "cad")
DRAW_DIR = os.path.join(CAD_DIR, "drawings")


def parse_scad_params(scad_path):
    """Extract top-level numeric parameter assignments from an OpenSCAD source file."""
    params = {}
    with open(scad_path, "r", encoding="utf-8") as f:
        for line in f:
            m = re.match(r"^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*;", line)
            if m:
                params[m.group(1)] = float(m.group(2))
    return params


def audit_ti_yoke(ana):
    p = parse_scad_params(os.path.join(CAD_DIR, "ti_l_yoke_92mm.scad"))
    rho_ti = 4430.0  # kg/m^3 Ti-6Al-4V Grade 5
    sy_ti = 880e6    # Pa yield
    su_ti = 950e6    # Pa UTS
    se_ti = 405e6    # Pa 10^6-cycle endurance (machined Ra <= 0.8 um, k_surf=0.90 * 450 MPa)

    # Synchronize load envelope with g3_analytical.json
    jog_m = p["jog_mm"] * 1e-3
    assert abs(jog_m * 1000.0 - ana["cam_yoke_capstan"]["ti_yoke_consistent"]["jog_mm"]) < 1e-6
    F_peak = 340.0       # N analytical peak design axial strut load
    F_transient = 538.5  # N rare transient peak from Gen 3.1 HOLD_03 clearance audit
    M_peak = F_peak * jog_m          # 31.28 N*m
    M_trans = F_transient * jog_m    # 49.54 N*m

    # 1. Skeletonized I-beam section properties
    H = p["beam_h_mm"] * 1e-3
    B = p["beam_w_mm"] * 1e-3
    tf = p["flange_t_mm"] * 1e-3
    tw = p["web_t_mm"] * 1e-3
    hw = H - 2.0 * tf
    A_ibeam = 2.0 * B * tf + hw * tw
    I_xx = (B * H**3 - (B - tw) * hw**3) / 12.0
    Z_xx = I_xx / (H * 0.5)

    # Neutral-axis oval lightening pockets remove web area near centroid (~2.4% I_xx loss, ~13% arm mass savings)
    Kt_root = 1.32  # R6 root transition fillet
    sig_nom = M_peak / Z_xx
    sig_max = Kt_root * sig_nom
    tau_web = F_peak / (hw * tw)
    vm_peak = math.sqrt(sig_max**2 + 3.0 * tau_web**2)
    vm_trans = Kt_root * (M_trans / Z_xx)

    # Pulsating R=0 Modified Goodman 10^6-cycle fatigue (zero-to-peak walking cycle)
    sig_a = 0.5 * vm_peak
    sig_m = 0.5 * vm_peak
    sf_goodman = 1.0 / (sig_a / se_ti + sig_m / su_ti)
    sf_yield_340 = sy_ti / vm_peak
    sf_yield_538 = sy_ti / vm_trans

    # 2. Bonded Ø17 x 1.3 mm T800S CFRP Cuff Joint (Volkersen shear-lag + bending peel + Ø4 mm fail-safe pin)
    d_cfrp = 0.0170
    t_cfrp = 0.0013
    L_bond = p["cuff_bond_len_mm"] * 1e-3
    A_bond = math.pi * d_cfrp * L_bond
    # Volkersen shear-lag factor for thin-walled Ti-to-CFRP cylindrical lap (EA 9460: Ga=900 MPa, ta=0.10 mm)
    Ga = 900e6
    ta = 0.00010
    E_ti = 114e9
    E_cfrp = 115e9
    t_ti_avg = 0.5 * ((p["cuff_od_base_mm"] + p["cuff_od_mouth_mm"]) * 0.5 - p["cuff_id_mm"]) * 1e-3
    omega = math.sqrt((Ga / ta) * (1.0 / (E_ti * t_ti_avg) + 1.0 / (E_cfrp * t_cfrp)))
    shear_lag_k = (omega * L_bond * 0.5) / math.tanh(omega * L_bond * 0.5)
    tau_ax_avg = F_peak / A_bond
    tau_ax_peak_volkersen = shear_lag_k * tau_ax_avg

    # Bending peel/bearing peak pressure across bond length L_bond on projected diameter d_cfrp
    # 45-deg scarfed Ti mouth (od_base -> od_mouth) reduces edge peel factor from ~1.6 to ~1.05
    p_bend_linear = (6.0 * M_peak) / (d_cfrp * L_bond**2)
    p_peel_scarfed = 1.05 * p_bend_linear
    # Circumferential torsional/bending shear stress in epoxy from M_peak
    tau_bend_epoxy = (2.0 * M_peak) / (math.pi * (d_cfrp * 0.5) ** 2 * L_bond)
    epoxy_tau_fat = 9.0e6    # Pa EA 9460 10^6-cycle shear fatigue allowable
    epoxy_peel_fat = 12.0e6  # Pa EA 9460 10^6-cycle peel/bearing fatigue allowable
    sf_bond_shear = epoxy_tau_fat / math.hypot(tau_ax_peak_volkersen, tau_bend_epoxy)
    sf_bond_peel = epoxy_peel_fat / p_peel_scarfed

    # Redundant Ø4.0 mm Ti-6Al-4V fail-safe shear pin (100% bond-failure backup)
    d_pin = p["failsafe_pin_d_mm"] * 1e-3
    V_pin_double_shear_cap = 2.0 * (math.pi * 0.25 * d_pin**2) * (0.577 * sy_ti)
    # CFRP + internal Al sleeve pin bearing capacity (2 walls x d_pin x 1.3 mm x 350 MPa bearing)
    F_pin_cfrp_bearing_cap = 2.0 * d_pin * t_cfrp * 350e6
    sf_pin_shear = V_pin_double_shear_cap / F_peak
    sf_pin_bearing = F_pin_cfrp_bearing_cap / F_peak

    # 3. Volumetric CAD Mass Audit (cross-checked to 37 g BOM target)
    # Tapered cantilever arm: linear height H_root -> H_tip over free span between cuff OD and heel boss
    H_tip = p["beam_h_tip_mm"] * 1e-3
    A_ibeam_avg = 2.0 * B * tf + (0.5 * (H + H_tip) - 2.0 * tf) * tw
    pocket_vol = 2.0 * ((13.0 * 6.5 + math.pi * 3.25**2) * p["web_t_mm"]) * 1e-9
    v_arm = A_ibeam_avg * (jog_m - 0.014) - pocket_vol
    r_cuff_out = 0.25 * (p["cuff_od_base_mm"] + p["cuff_od_mouth_mm"]) * 1e-3
    r_cuff_in = 0.5 * p["cuff_id_mm"] * 1e-3
    v_cuff = math.pi * (r_cuff_out**2 - r_cuff_in**2) * (L_bond - 0.003) + math.pi * r_cuff_out**2 * 0.003
    r_boss = 0.5 * p["heel_boss_od_mm"] * 1e-3
    v_boss = (
        math.pi * r_boss**2 * (p["heel_boss_h_mm"] * 1e-3)
        - math.pi * (0.5 * p["carbide_seat_d_mm"] * 1e-3) ** 2 * (p["carbide_seat_dep"] * 1e-3)
        - math.pi * (0.5 * p["detent_bore_d_mm"] * 1e-3) ** 2 * 0.0055
    ) * 0.58  # hollow-pocketed underside boss
    mass_g = (v_arm + v_cuff + v_boss) * rho_ti * 1000.0

    assert sf_goodman >= 3.0, f"Ti yoke Goodman SF too low: {sf_goodman}"
    assert sf_bond_peel >= 1.35, f"CFRP-Ti bond peel SF too low: {sf_bond_peel}"
    assert sf_pin_bearing >= 5.0, f"Fail-safe pin bearing SF too low: {sf_pin_bearing}"
    assert 33.0 <= mass_g <= 41.0, f"Ti yoke CAD mass {mass_g:.1f} g outside BOM target 37 +/- 4 g"

    return {
        "params_mm": p,
        "CAD_mass_g": round(mass_g, 1),
        "BOM_target_g": 37.0,
        "I_xx_mm4": round(I_xx * 1e12, 1),
        "Z_xx_mm3": round(Z_xx * 1e9, 1),
        "M_peak_Nm": round(M_peak, 2),
        "vm_peak_Kt_MPa": round(vm_peak / 1e6, 1),
        "sf_yield_340N": round(sf_yield_340, 2),
        "sf_yield_538N_transient": round(sf_yield_538, 2),
        "sf_goodman_1e6_cycles": round(sf_goodman, 2),
        "volkersen_shear_lag_K": round(shear_lag_k, 2),
        "bond_peel_scarfed_MPa": round(p_peel_scarfed / 1e6, 2),
        "bond_shear_comb_MPa": round(math.hypot(tau_ax_peak_volkersen, tau_bend_epoxy) / 1e6, 2),
        "sf_bond_peel_1e6": round(sf_bond_peel, 2),
        "sf_bond_shear_1e6": round(sf_bond_shear, 2),
        "sf_failsafe_pin_shear": round(sf_pin_shear, 1),
        "sf_failsafe_pin_cfrp_bearing": round(sf_pin_bearing, 1),
    }


def audit_r1_rocker():
    p = parse_scad_params(os.path.join(CAD_DIR, "r1_rocker_diff.scad"))
    rho_ti = 4430.0
    rho_al = 2810.0  # 7075-T6
    G_ti = 44.0e9    # Pa Ti-6Al-4V shear modulus
    tau_y_ti = 508e6
    tau_e_ti = 260e6  # reversed shear 10^6-cycle endurance limit (machined/shot-peened)

    d_bar = p["torsion_bar_d_mm"] * 1e-3
    d_in = p["torsion_bar_id_mm"] * 1e-3
    L_bar = p["torsion_bar_len_mm"] * 1e-3
    r_arm = p["rocker_arm_r_mm"] * 1e-3
    q_max = 0.022      # m (+/-22 mm mechanical end-stop)
    q_walk = 0.011     # m (+/-11 mm nominal level-walking rocker oscillation)

    J_bar = (math.pi / 32.0) * (d_bar**4 - d_in**4)
    k_theta = (G_ti * J_bar) / L_bar
    k_d_equiv = k_theta / (r_arm**2)
    assert abs(k_d_equiv - 11000.0) < 150.0, f"R1 equiv stiffness {k_d_equiv:.1f} N/m deviates from 11,000 N/m"

    F_max = k_d_equiv * q_max
    T_max = F_max * r_arm
    theta_max_deg = math.degrees(math.asin(q_max / r_arm))
    tau_max_stop = (T_max * (0.5 * d_bar)) / J_bar
    tau_walk_amp = tau_max_stop * (q_walk / q_max)
    sf_bar_yield_stop = tau_y_ti / tau_max_stop
    sf_bar_fat_stop = tau_e_ti / tau_max_stop
    sf_bar_fat_walk = tau_e_ti / tau_walk_amp

    # 7075-T6 rocker arm bending stress at full end-stop (arm cross-section 8 mm thick x 11 mm tall at pocket bridge)
    sig_arm_7075 = (6.0 * F_max * (r_arm - 0.010)) / (0.008 * 0.011**2)
    sf_arm_yield = 503e6 / sig_arm_7075
    sf_arm_fat = 160e6 / (sig_arm_7075 * (q_walk / q_max))

    # CAD Mass Audit (single R1 assembly; pair = 2x -> 140 g BOM target)
    v_bar = (
        math.pi * 0.25 * (d_bar**2 - d_in**2) * L_bar
        + 2.0 * math.pi * 0.25 * ((p["spline_boss_od_mm"] * 1e-3) ** 2 - d_in**2) * (p["spline_boss_len_mm"] * 1e-3)
    )
    m_bar_g = v_bar * rho_ti * 1000.0
    # 7075-T6 balance beam with dual arm pockets + lockout tang
    v_beam = (0.116 * 0.011 + 0.025 * 0.011 - 2.0 * (0.018 * 0.0055) - math.pi * 0.005**2) * (p["rocker_t_mm"] * 1e-3)
    m_beam_g = v_beam * rho_al * 1000.0
    m_hw_g = 3.5  # lockout pin + clevis bushings + PU snubber pads
    m_single_g = m_bar_g + m_beam_g + m_hw_g
    m_pair_g = 2.0 * m_single_g

    assert sf_bar_yield_stop >= 2.0, f"Torsion bar yield SF too low: {sf_bar_yield_stop}"
    assert sf_bar_fat_walk >= 1.8, f"Torsion bar walking fatigue SF too low: {sf_bar_fat_walk}"
    assert 120.0 <= m_pair_g <= 145.0, f"R1 pair mass {m_pair_g:.1f} g outside BOM target <=140 g"

    return {
        "params_mm": p,
        "CAD_single_mass_g": round(m_single_g, 1),
        "CAD_pair_mass_g": round(m_pair_g, 1),
        "BOM_pair_target_g": 140.0,
        "k_theta_Nm_rad": round(k_theta, 2),
        "k_d_equiv_N_m": round(k_d_equiv, 1),
        "k_d_target_N_m": 11000.0,
        "theta_endstop_deg": round(theta_max_deg, 1),
        "tau_endstop_MPa": round(tau_max_stop / 1e6, 1),
        "tau_walk_amp_MPa": round(tau_walk_amp / 1e6, 1),
        "sf_bar_yield_stop": round(sf_bar_yield_stop, 2),
        "sf_bar_fatigue_endstop": round(sf_bar_fat_stop, 2),
        "sf_bar_fatigue_walking": round(sf_bar_fat_walk, 2),
        "sf_7075_arm_yield": round(sf_arm_yield, 2),
        "sf_7075_arm_fatigue_walking": round(sf_arm_fat, 2),
    }


def audit_capstan_hub(ana):
    p = parse_scad_params(os.path.join(CAD_DIR, "vgroove_capstan_hub.scad"))
    rho_al = 2810.0
    rho_ti = 4430.0

    R_pitch = 0.5 * p["drum_pitch_d_mm"] * 1e-3  # 16.0 mm
    F_walk = 340.0
    F_slip_cap = 1400.0
    T_walk = F_walk * R_pitch
    T_slip = F_slip_cap * R_pitch
    ina_hf2016_rated_Nm = 28.5  # Schaeffler INA HF2016 catalog static/dynamic torque rating

    # 4 mm Ti-6Al-4V backup pawl tooth shear & bearing at 1,400 N arrest on Ø40 mm ratchet ring
    R_ratchet = 0.020
    F_tooth = F_slip_cap * (R_pitch / R_ratchet)  # 1,120 N tangential tooth load
    A_tooth_shear = 0.0024 * (p["ratchet_w_mm"] * 1e-3)  # 2.4 mm tooth root x 4.0 mm width
    tau_tooth_7075 = F_tooth / A_tooth_shear
    sf_ratchet_shear = (0.577 * 503e6) / tau_tooth_7075

    # Thermal transient during continuous 5-minute (300 s) -20 deg descent (3.5 W continuous slip/boot drum)
    m_drum_al_kg = 0.056
    cp_al = 960.0
    C_th = m_drum_al_kg * cp_al   # 53.8 J/K
    A_fin = 0.0048                # 48 cm^2 finned convective surface area
    h_conv = 22.0                 # W/(m^2*K) walking airflow (~1 m/s)
    P_slip_sustained = 3.5        # W sustained per boot drum on -20 deg descent
    T_amb = 20.0
    dT_ss = P_slip_sustained / (h_conv * A_fin)
    T_300s = T_amb + dT_ss * (1.0 - math.exp(-300.0 * h_conv * A_fin / C_th))
    T_max_limit = 110.0           # Technora & INA HF2016 grease thermal limit

    # Volumetric CAD Mass Audit per hub (4 hubs -> 520 g BOM target)
    r_out = 0.5 * p["drum_od_mm"] * 1e-3
    r_in = 0.5 * p["sprag_bore_d_mm"] * 1e-3
    v_drum_core = math.pi * (r_out**2 - r_in**2) * (p["drum_width_mm"] * 1e-3)
    v_groove_cut = 2.0 * math.pi * R_pitch * (0.5 * 0.0084 * 0.0042)
    v_fins = 4.0 * math.pi * ((0.5 * p["fin_od_mm"] * 1e-3) ** 2 - r_out**2) * (p["fin_thick_mm"] * 1e-3)
    m_drum_g = (v_drum_core - v_groove_cut + v_fins) * rho_al * 1000.0
    m_ina_g = 28.0  # Catalog Schaeffler INA HF2016 drawn-cup roller clutch weight
    m_support_brg_g = 14.0  # 2x flanking radial needle/ball support bearings (mandatory per INA HF2016 datasheet)
    v_axle = math.pi * 0.25 * ((p["axle_od_mm"] * 1e-3) ** 2 - (p["axle_id_mm"] * 1e-3) ** 2) * ((p["drum_width_mm"] + 8.0) * 1e-3)
    m_axle_g = v_axle * rho_ti * 1000.0
    m_pawl_hw_g = 26.0  # 4 mm Ti pawl + return spring + pivot pin + labyrinth end shields
    m_hub_g = m_drum_g + m_ina_g + m_support_brg_g + m_axle_g + m_pawl_hw_g
    m_4hubs_g = 4.0 * m_hub_g

    assert T_slip < ina_hf2016_rated_Nm
    assert sf_ratchet_shear >= 2.2
    assert T_300s < 65.0
    assert 480.0 <= m_4hubs_g <= 560.0, f"4x capstan hub mass {m_4hubs_g:.1f} g outside BOM target 520 +/- 40 g"

    return {
        "params_mm": p,
        "CAD_single_hub_g": round(m_hub_g, 1),
        "CAD_4hubs_mass_g": round(m_4hubs_g, 1),
        "BOM_4hubs_target_g": 520.0,
        "drum_7075_mass_g": round(m_drum_g, 1),
        "T_walk_340N_Nm": round(T_walk, 2),
        "T_slip_1400N_Nm": round(T_slip, 2),
        "INA_HF2016_rated_Nm": ina_hf2016_rated_Nm,
        "sf_sprag_walk": round(ina_hf2016_rated_Nm / T_walk, 2),
        "sf_sprag_1400N": round(ina_hf2016_rated_Nm / T_slip, 2),
        "sf_ratchet_tooth_1400N": round(sf_ratchet_shear, 2),
        "T_300s_descent_C": round(T_300s, 1),
        "T_limit_C": T_max_limit,
    }


def write_svg_drawings(yoke, rocker, capstan):
    os.makedirs(DRAW_DIR, exist_ok=True)
    style = (
        "<style>"
        "text{font-family:monospace,sans-serif;fill:#0f172a}"
        ".title{font-size:15px;font-weight:bold}"
        ".sub{font-size:11px;fill:#334155}"
        ".dim{font-size:10px;fill:#0369a1;font-weight:bold}"
        ".note{font-size:10px;fill:#1e293b}"
        ".part{fill:#e2e8f0;stroke:#0f172a;stroke-width:2}"
        ".ti{fill:#cbd5e1;stroke:#0f172a;stroke-width:2}"
        ".al{fill:#dbeafe;stroke:#1e3a8a;stroke-width:2}"
        ".cut{fill:#ffffff;stroke:#0f172a;stroke-width:1.4;stroke-dasharray:4,2}"
        ".dimline{stroke:#0369a1;stroke-width:1.2}"
        ".cl{stroke:#dc2626;stroke-width:1;stroke-dasharray:8,3,2,3}"
        "</style>"
    )

    # 1. Ti-6Al-4V 92 mm Under-Heel L-Yoke Drawing
    yp = yoke["params_mm"]
    svg_yoke = f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 420" width="820" height="420">
  {style}
  <rect x="4" y="4" width="812" height="412" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
  <text x="20" y="30" class="title">TERRABEEST GEN 3.1 — 92 mm TI-6AL-4V UNDER-HEEL L-YOKE (FRONT ELEVATION)</text>
  <text x="20" y="48" class="sub">Material: Ti-6Al-4V Grade 5 (STA) | Tolerance: ISO 2768-mK | Finish: Ra 0.8 um root fillet | CAD Mass: {yoke['CAD_mass_g']} g (BOM: 37.0 g)</text>

  <!-- Strut Cuff Socket (left, x=110) -->
  <polygon class="ti" points="80,270 140,270 135,118 85,118"/>
  <rect class="cut" x="88" y="118" width="44" height="140"/>
  <!-- Fail-safe pin bore -->
  <circle cx="110" cy="190" r="8" class="cut"/>
  <!-- Horizontal Skeletonized I-Beam Arm (92 mm scaled x3.6 = 331 px -> x=110..441) -->
  <rect class="ti" x="138" y="216" width="303" height="54"/>
  <rect x="148" y="224" width="283" height="38" fill="#f1f5f9" stroke="#334155" stroke-width="1"/>
  <!-- Lightening pockets -->
  <rect x="180" y="230" width="60" height="26" rx="13" class="cut"/>
  <rect x="285" y="230" width="60" height="26" rx="13" class="cut"/>
  <!-- Under-heel boss (right, x=441) -->
  <rect class="ti" x="405" y="240" width="72" height="30"/>
  <rect class="cut" x="417" y="258" width="48" height="12"/>
  <rect class="cut" x="432" y="240" width="18" height="16"/>

  <!-- Centerlines -->
  <line x1="110" y1="95" x2="110" y2="305" class="cl"/>
  <line x1="441" y1="215" x2="441" y2="305" class="cl"/>

  <!-- Dimensions -->
  <line x1="110" y1="295" x2="441" y2="295" class="dimline"/>
  <text x="235" y="312" class="dim">JOG = {yp['jog_mm']:.1f} +/- 0.10 mm</text>
  <line x1="58" y1="118" x2="58" y2="270" class="dimline"/>
  <text x="14" y="198" class="dim">L={yp['cuff_bond_len_mm']:.0f}</text>
  <text x="150" y="138" class="dim">BORE Ø{yp['cuff_id_mm']:.2f} H8 (45° SCARF MOUTH)</text>
  <text x="150" y="194" class="dim">Ø{yp['failsafe_pin_d_mm']:.1f} H7/m6 TI FAIL-SAFE PIN</text>
  <text x="488" y="254" class="dim">CARBIDE SEAT Ø{yp['carbide_seat_d_mm']:.0f} x {yp['carbide_seat_dep']:.1f}</text>
  <text x="488" y="272" class="dim">DIN 150 N BREAKAWAY DETENT</text>
  <text x="210" y="206" class="dim">I-BEAM H={yp['beam_h_mm']:.0f} x W={yp['beam_w_mm']:.0f} (R{yp['root_fillet_r_mm']:.0f} ROOT)</text>

  <!-- Verification Block -->
  <rect x="520" y="68" width="280" height="150" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.2"/>
  <text x="532" y="88" class="note" font-weight="bold">STRUCTURAL &amp; ADHESIVE AUDIT (340 N PEAK)</text>
  <text x="532" y="108" class="note">M_yoke = {yoke['M_peak_Nm']} N*m | Von Mises (Kt=1.32) = {yoke['vm_peak_Kt_MPa']} MPa</text>
  <text x="532" y="126" class="note">Yield SF (340/538 N): {yoke['sf_yield_340N']}x / {yoke['sf_yield_538N_transient']}x</text>
  <text x="532" y="144" class="note">Goodman 10^6-cyc Fatigue SF: {yoke['sf_goodman_1e6_cycles']}x</text>
  <text x="532" y="162" class="note">EA 9460 Bond Peel: {yoke['bond_peel_scarfed_MPa']} MPa (SF={yoke['sf_bond_peel_1e6']}x)</text>
  <text x="532" y="180" class="note">EA 9460 Bond Shear (Volk K={yoke['volkersen_shear_lag_K']}): SF={yoke['sf_bond_shear_1e6']}x</text>
  <text x="532" y="198" class="note">Pin Backup (0% bond): Shear {yoke['sf_failsafe_pin_shear']}x / Brg {yoke['sf_failsafe_pin_cfrp_bearing']}x</text>
</svg>
"""
    with open(os.path.join(DRAW_DIR, "ti_l_yoke_drawing.svg"), "w", encoding="utf-8") as f:
        f.write(svg_yoke)

    # 2. R1 Cross-Coupled Rocker & Ti Torsion Bar Drawing
    rp = rocker["params_mm"]
    svg_rocker = f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 420" width="820" height="420">
  {style}
  <rect x="4" y="4" width="812" height="412" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
  <text x="20" y="30" class="title">TERRABEEST GEN 3.1 — R1 CROSS-COUPLED ROCKER &amp; TI-6AL-4V TORSION BAR</text>
  <text x="20" y="48" class="sub">Shaft: Ti-6Al-4V Hollow Tube (Ø{rp['torsion_bar_d_mm']:.2f}/{rp['torsion_bar_id_mm']:.2f} active / Ø10 spline) | Beam: 7075-T6 | CAD Pair Mass: {rocker['CAD_pair_mass_g']} g (BOM: 140 g)</text>

  <!-- Torsion Bar Side View (left) -->
  <rect class="ti" x="45" y="165" width="28" height="36"/>
  <rect class="ti" x="73" y="172" width="330" height="22"/>
  <rect class="ti" x="403" y="165" width="28" height="36"/>
  <rect class="al" x="408" y="110" width="18" height="146"/>
  <line x1="30" y1="183" x2="450" y2="183" class="cl"/>

  <line x1="73" y1="220" x2="403" y2="220" class="dimline"/>
  <text x="175" y="238" class="dim">ACTIVE SPAN L = {rp['torsion_bar_len_mm']:.1f} mm</text>
  <text x="165" y="160" class="dim">Ø{rp['torsion_bar_d_mm']:.2f} +/- 0.03 TI-6AL-4V</text>
  <text x="34" y="150" class="dim">Ø{rp['spline_boss_od_mm']:.0f} DIN 5480 SPLINE</text>

  <!-- Rocker Balance Beam End View (right) -->
  <rect class="al" x="520" y="170" width="232" height="26" rx="13"/>
  <rect class="al" x="624" y="118" width="24" height="68" rx="12"/>
  <circle cx="636" cy="183" r="14" class="ti"/>
  <circle cx="534" cy="183" r="6" class="cut"/>
  <circle cx="738" cy="183" r="6" class="cut"/>
  <circle cx="636" cy="130" r="6" class="cut"/>
  <line x1="505" y1="183" x2="770" y2="183" class="cl"/>
  <line x1="636" y1="100" x2="636" y2="225" class="cl"/>
  <line x1="534" y1="215" x2="738" y2="215" class="dimline"/>
  <text x="580" y="232" class="dim">2 x r_a = {2*rp['rocker_arm_r_mm']:.1f} mm (+/-22 mm)</text>
  <text x="656" y="132" class="dim">NOTCH-0 LOCKOUT PIN Ø{rp['lockout_pin_d_mm']:.0f} H7</text>

  <!-- Verification Block -->
  <rect x="45" y="268" width="730" height="122" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.2"/>
  <text x="60" y="290" class="note" font-weight="bold">R1 TORSION ACCUMULATOR SIZING &amp; FATIGUE AUDIT (MATCHES g3_physics.js regen_k = 11,000 N/m)</text>
  <text x="60" y="312" class="note">Torsional Stiffness k_theta = {rocker['k_theta_Nm_rad']} N*m/rad | Equivalent Linear Stiffness k_d = {rocker['k_d_equiv_N_m']} N/m (Target: 11,000 N/m)</text>
  <text x="60" y="332" class="note">End-Stop Stroke: +/-22 mm (+/-{rocker['theta_endstop_deg']} deg) | End-Stop Shear = {rocker['tau_endstop_MPa']} MPa (Yield SF={rocker['sf_bar_yield_stop']}x, 10^6 Fat SF={rocker['sf_bar_fatigue_endstop']}x)</text>
  <text x="60" y="352" class="note">Nominal Walking Stroke (+/-11 mm): Shear Amp = {rocker['tau_walk_amp_MPa']} MPa (Reversed 10^6-cyc Fatigue SF = {rocker['sf_bar_fatigue_walking']}x)</text>
  <text x="60" y="372" class="note">7075-T6 Balance Beam: Yield SF = {rocker['sf_7075_arm_yield']}x | Walking Fatigue SF = {rocker['sf_7075_arm_fatigue_walking']}x | Pair Mass = {rocker['CAD_pair_mass_g']} g</text>
</svg>
"""
    with open(os.path.join(DRAW_DIR, "r1_rocker_drawing.svg"), "w", encoding="utf-8") as f:
        f.write(svg_rocker)

    # 3. 60-Deg V-Groove Capstan-Sprag Hub Drawing
    cp = capstan["params_mm"]
    svg_capstan = f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 420" width="820" height="420">
  {style}
  <rect x="4" y="4" width="812" height="412" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
  <text x="20" y="30" class="title">TERRABEEST GEN 3.1 — FINNED 7075-T6 60° V-GROOVE CAPSTAN-SPRAG HUB (SECTION)</text>
  <text x="20" y="48" class="sub">Drum: 7075-T6 Type III Hard Anodized (50 um) | Sprag: INA HF2016 | CAD 4-Hub Mass: {capstan['CAD_4hubs_mass_g']} g (BOM: 520 g)</text>

  <!-- Axial Cross-Section of Capstan Drum & Hollow Axle -->
  <rect class="al" x="150" y="95" width="16" height="170"/>
  <rect class="al" x="182" y="102" width="12" height="156"/>
  <rect class="al" x="306" y="102" width="12" height="156"/>
  <rect class="al" x="334" y="95" width="16" height="170"/>
  <!-- Drum Body with 60-deg V-Groove Cutouts top & bottom -->
  <polygon class="al" points="166,112 204,112 250,136 296,112 334,112 334,248 296,248 250,224 204,248 166,248"/>
  <!-- INA HF2016 Press Bore Ø26 H7 -->
  <rect class="cut" x="150" y="146" width="200" height="68"/>
  <!-- Hollow Ti-6Al-4V Sprag Inner Raceway Axle -->
  <rect class="ti" x="120" y="156" width="260" height="48"/>
  <rect class="cut" x="120" y="168" width="260" height="24"/>
  <line x1="100" y1="180" x2="405" y2="180" class="cl"/>

  <!-- Dimension Annotations -->
  <text x="202" y="90" class="dim">60° V-GROOVE (3.5 WRAPS Ø1.8 TECHNORA)</text>
  <text x="195" y="143" class="dim">PITCH Ø{cp['drum_pitch_d_mm']:.1f}</text>
  <line x1="150" y1="282" x2="350" y2="282" class="dimline"/>
  <text x="195" y="298" class="dim">DRUM WIDTH = {cp['drum_width_mm']:.1f} mm</text>
  <text x="364" y="140" class="dim">FIN OD Ø{cp['fin_od_mm']:.0f} | RATCHET Ø{cp['ratchet_od_mm']:.0f}</text>
  <text x="364" y="160" class="dim">INA HF2016 BORE Ø{cp['sprag_bore_d_mm']:.2f} H7</text>
  <text x="364" y="185" class="dim">AXLE Ø{cp['axle_od_mm']:.2f} h6 / ID Ø{cp['axle_id_mm']:.1f}</text>
  <text x="364" y="210" class="dim">4 mm TI BACKUP PAWL (4 mm ARREST)</text>

  <!-- Verification Block -->
  <rect x="430" y="228" width="365" height="162" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.2"/>
  <text x="444" y="250" class="note" font-weight="bold">HUB TORQUE, ARREST &amp; THERMAL AUDIT</text>
  <text x="444" y="272" class="note">Walk Peak Torque (340 N): {capstan['T_walk_340N_Nm']} N*m (HF2016 SF={capstan['sf_sprag_walk']}x)</text>
  <text x="444" y="292" class="note">Slip Cap Torque (1,400 N): {capstan['T_slip_1400N_Nm']} N*m (HF2016 SF={capstan['sf_sprag_1400N']}x)</text>
  <text x="444" y="312" class="note">4 mm Pawl Ratchet Tooth Shear SF (1,400 N): {capstan['sf_ratchet_tooth_1400N']}x</text>
  <text x="444" y="332" class="note">5-min -20° Descent Peak Drum Temp: {capstan['T_300s_descent_C']}°C (&lt; 110°C)</text>
  <text x="444" y="352" class="note">Mass: {capstan['CAD_single_hub_g']} g/hub ({capstan['CAD_4hubs_mass_g']} g x4 vs 520 g BOM)</text>
  <text x="444" y="372" class="note">V-Groove Finish: Ra 0.8 um Hardcoat (Test per Rig 2)</text>
</svg>
"""
    with open(os.path.join(DRAW_DIR, "capstan_hub_drawing.svg"), "w", encoding="utf-8") as f:
        f.write(svg_capstan)

    # Validate XML syntax of every generated SVG drawing
    for fn in ("ti_l_yoke_drawing.svg", "r1_rocker_drawing.svg", "capstan_hub_drawing.svg"):
        ET.parse(os.path.join(DRAW_DIR, fn))


def main():
    ana = json.load(open(os.path.join(ROOT, "g3_analytical.json"), "r", encoding="utf-8"))
    yoke = audit_ti_yoke(ana)
    rocker = audit_r1_rocker()
    capstan = audit_capstan_hub(ana)
    write_svg_drawings(yoke, rocker, capstan)

    report = {
        "ti_l_yoke_92mm": yoke,
        "r1_rocker_diff": rocker,
        "vgroove_capstan_hub": capstan,
        "svg_drawings_valid_xml": [
            "cad/drawings/ti_l_yoke_drawing.svg",
            "cad/drawings/r1_rocker_drawing.svg",
            "cad/drawings/capstan_hub_drawing.svg",
        ],
    }
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
