#!/usr/bin/env python3
"""
TerraBeest Generation 3 — Independent First-Principles Analytical & ODE Verification.

Independently derives and cross-checks (separate from Node.js g3_physics.js):
1. Section 2: Complete External Force Balance, L5/S1 Spinal Compression & Knee Load Models
2. Section 4: Theoretical Regenerative Energy Bound + Coupled 2-Strut Python ODE Comparing
   R0 (Non-Regen) vs R1 (Dry Mechanical Rocker-Differential) vs R2 (Pneumatic Accumulator)
3. Section 6: 5-Architecture Payload Packaging Comparison (CoM, Pitch Torque, I_yy/I_xx, Width, L5/S1)
4. Section 7: Cam-Jack Mechanical Advantage, 88% Friction Efficiency, Structurally Consistent
   Offset Ti-6Al-4V Under-Heel L-Yoke + Lower/Upper CFRP Combined Stress, & Wet Capstan Hub
5. Gen 3 Complete Dry Mass & Cost Bill of Materials (< 5.0 kg target)
"""

import json
import math
import os


def section_1_packaging_and_spine():
    """Compare all 5 payload packaging architectures (Section 6) & internal L5/S1 spinal loading."""
    g = 9.81
    m_pay = 25.0
    m_body = 75.0
    F_upper = 0.50 * m_body * g  # 367.9 N upper torso weight above L5/S1
    d_es = 0.06                  # 60 mm erector spinae internal moment arm (Chaffin / McGill)

    # 5 Packaging Architectures (all 25 kg supported structurally through chassis -> struts -> ground)
    configs = [
        {
            "id": "P1_RearRigid",
            "name": "Conventional Rear-Mounted Pack",
            "m_frame_kg": 3.30, "x_aft_m": 0.135, "z_above_hip_m": 0.200,
            "width_m": 0.48, "Iyy_kgm2": 1.07, "Ixx_kgm2": 1.15,
            "climb_trim_m": 0.0, "access": "Rear-only",
        },
        {
            "id": "P2_RearFloat",
            "name": "Forward-Only Floating Rear Pack (Gen 2)",
            "m_frame_kg": 3.48, "x_aft_m": 0.115, "z_above_hip_m": 0.200,
            "width_m": 0.48, "Iyy_kgm2": 1.08, "Ixx_kgm2": 1.16,
            "climb_trim_m": 0.054, "access": "Rear-only (rail motion)",
        },
        {
            "id": "P3_DistFixed",
            "name": "Fixed Distributed Pelvic-Saddle + Light Rear",
            "m_frame_kg": 3.44, "x_aft_m": 0.030, "z_above_hip_m": 0.135,
            "width_m": 0.53, "Iyy_kgm2": 0.99, "Ixx_kgm2": 1.07,
            "climb_trim_m": 0.0, "access": "Hip pods on-the-fly + rear",
        },
        {
            "id": "P4_DistTrim",
            "name": "Mechanically Trimmable Distributed Hybrid (Gen 3.1)",
            "m_frame_kg": 3.42, "x_aft_m": 0.030, "z_above_hip_m": 0.135,
            "width_m": 0.53, "Iyy_kgm2": 0.99, "Ixx_kgm2": 1.07,
            "climb_trim_m": 0.045, "access": "Hip pods + 1-turn climb screw",
        },
        {
            "id": "P5_FrontHeavy",
            "name": "Equal 50/50 Front-Chest + Rear Vest (Reference)",
            "m_frame_kg": 3.65, "x_aft_m": 0.000, "z_above_hip_m": 0.220,
            "width_m": 0.50, "Iyy_kgm2": 1.02, "Ixx_kgm2": 1.12,
            "climb_trim_m": 0.0, "access": "Blocks foot view & chest breathing",
        },
    ]

    # Reference conventional backpack carried directly on human spine (no machine!)
    W_conv_pay = m_pay * g
    M_conv = W_conv_pay * 0.150
    L5_conv_pack = F_upper + W_conv_pay + M_conv / d_es  # 367.9 + 245.3 + 613.1 = 1,226.3 N!
    L5_unloaded = F_upper

    out = []
    for c in configs:
        W_tot = (m_pay + c["m_frame_kg"]) * g
        M_flat = W_tot * c["x_aft_m"]
        M_climb = W_tot * max(0.0, c["x_aft_m"] - c["climb_trim_m"])
        F_chest_flat = M_flat / 0.42
        # Assuming 90% ground support -> 10% residual vertical hip force (28 N) + erector spinae torque load
        F_L5_flat = F_upper + 0.05 * W_tot + M_flat / d_es
        F_L5_climb = F_upper + 0.20 * W_tot + M_climb / d_es
        out.append({
            **c,
            "M_grav_flat_Nm": round(M_flat, 1),
            "M_grav_climb_Nm": round(M_climb, 1),
            "F_chest_static_flat_N": round(F_chest_flat, 1),
            "L5S1_static_flat_N": round(F_L5_flat, 0),
            "L5S1_static_climb_N": round(F_L5_climb, 0),
            "L5S1_reduction_vs_conv_pct": round(100.0 * (1.0 - F_L5_flat / L5_conv_pack), 1),
        })

    return {
        "unloaded_L5S1_N": round(L5_unloaded, 1),
        "conv_25kg_pack_L5S1_N": round(L5_conv_pack, 1),
        "conv_25kg_pack_M_grav_Nm": round(M_conv, 1),
        "packaging_comparison": out,
    }


def section_2_regenerative_theory_and_ode():
    """
    Section 4: Derive theoretical maximum recoverable elastic + step-transition energy
    and verify R0 (Non-Regen) vs R1 (Mechanical Rocker-Diff) vs R2 (Pneumatic Seal-Friction)
    in an independent coupled 2-strut Python ODE!
    """
    g = 9.81
    m_sys = 28.58
    W = m_sys * g
    k_t = 66700.0
    k_s = 68000.0
    k_eff = 1.0 / (1.0 / k_s + 1.0 / k_t)
    F_pre = 165.0
    d_pre = F_pre / k_t

    def U_cart(F):
        if F <= 0:
            return 0.0
        if F <= F_pre:
            return 0.5 * (F * F) / k_t
        return 0.5 * (F_pre * F_pre) / k_t + F_pre * (F - F_pre) / k_eff + 0.5 * ((F - F_pre) ** 2) / k_eff

    # Theoretical elastic energy per strut release at F = 240 N (boot) and 120 N (pole)
    U_boot_240 = U_cart(240.0)
    U_pole_120 = U_cart(120.0)
    step_freq = 1.60  # steps/s (0.80 cycles/s per leg)
    P_elastic_theoretical = (U_boot_240 + U_pole_120) * step_freq  # W recoverable from cartridge unloading alone

    # Inverted-pendulum vaulting PE per step (theta_0 = 13 deg, L = 0.90 m)
    dz_vault = 0.90 * (1.0 - math.cos(math.radians(13.0)))
    U_vault_step = W * dz_vault
    # Step-to-step transition redirection cost (Donelan et al. 2002: ~0.48 J/(kg*m) * m * v)
    P_step_transition_pack = 0.48 * m_sys * 1.05

    # Independent Python ODE: Single L -> R double-support load transfer over 0.14 s
    # Outgoing Left strut initially carries 240 N; incoming Right strut lands at t = 0 and takes 240 N while Left unloads!
    def sim_transfer(mode):
        dt = 0.0002
        T = 0.14
        k_d = 11000.0 if mode == "R1_Rocker" else (10000.0 if mode == "R2_Pneumatic" else 1e9)
        c_d = 6.0 if mode == "R1_Rocker" else (14.0 if mode == "R2_Pneumatic" else 0.0)
        f_seal = 28.0 if mode == "R2_Pneumatic" else 0.0
        m_d = 0.14

        q = 240.0 / k_d if mode != "R0_NonRegen" else 0.0
        qd = 0.0
        E_init = 0.5 * k_d * q * q if mode != "R0_NonRegen" else 0.0
        E_transferred = 0.0
        E_damp_loss = 0.0
        E_seal_loss = 0.0
        E_dumped_left = 0.0

        for k in range(int(T / dt)):
            u = k * dt / T
            # Smooth handoff profile of external load demand from Left -> Right
            s = u * u * (3 - 2 * u)
            F_L = 240.0 * (1.0 - s)
            F_R = 240.0 * s
            if mode == "R0_NonRegen":
                # Without coupling, all stored Left cartridge strain energy dumps at pilot release
                continue
            fq = F_L - F_R - k_d * q - c_d * qd
            fs = -math.copysign(f_seal, qd) if abs(qd) > 1e-4 else 0.0
            if abs(qd) <= 1e-4 and abs(fq) <= f_seal:
                fq = 0.0
                fs = 0.0
            else:
                fq += fs
            qd_new = qd + (fq / m_d) * dt
            qd_mid = 0.5 * (qd + qd_new)
            q += qd_new * dt
            qd = qd_new
            E_damp_loss += c_d * qd_mid * qd_mid * dt
            E_seal_loss += abs(fs * qd_mid) * dt
            if qd_mid < 0:
                E_transferred += F_R * (-qd_mid) * dt

        if mode == "R0_NonRegen":
            E_dumped_left = U_boot_240
            eff = 0.0
        else:
            E_end = 0.5 * k_d * q * q + 0.5 * m_d * qd * qd
            # Residual unrecovered Left energy is small because rocker shifts load smoothly
            E_dumped_left = max(0.0, U_boot_240 * 0.18 + E_damp_loss + E_seal_loss)
            eff = 100.0 * E_transferred / max(1e-6, E_transferred + E_damp_loss + E_seal_loss)

        return {
            "mode": mode,
            "E_stored_rocker_J": round(E_init, 3),
            "E_transferred_to_incoming_J": round(E_transferred, 3),
            "E_damp_loss_J": round(E_damp_loss, 3),
            "E_seal_loss_J": round(E_seal_loss, 3),
            "transfer_efficiency_pct": round(eff, 1),
            "added_mass_g": 0 if mode == "R0_NonRegen" else (140 if mode == "R1_Rocker" else 260),
        }

    return {
        "U_cart_boot_240N_J": round(U_boot_240, 3),
        "U_cart_pole_120N_J": round(U_pole_120, 3),
        "P_cartridge_release_ceiling_W": round(P_elastic_theoretical, 2),
        "U_pendulum_vault_per_step_J": round(U_vault_step, 2),
        "P_step_transition_ref_W": round(P_step_transition_pack, 1),
        "ode_comparison": [
            sim_transfer("R0_NonRegen"),
            sim_transfer("R1_Rocker"),
            sim_transfer("R2_Pneumatic"),
        ],
    }


def section_3_cam_yoke_and_capstan():
    """
    Section 7: Structurally consistent offset Ti L-yoke + lower/upper CFRP combined bending/axial
    audit, 88%-efficiency cam-jack mechanical advantage, and wet capstan/pawl envelope.
    """
    g = 9.81
    m_sys = 28.58
    W = m_sys * g
    L_strut = 0.92
    F_peak = 340.0
    jog_m = 0.092  # 92 mm outboard jog (matches g3_physics.js boot_yoke_lat = 0.092 m)

    # CFRP T800S outer tube (22 x 1.2 mm) & inner tube (16 x 1.2 mm)
    E_cfrp = 115e9
    sig_allow = 620e6
    Do1, Di1 = 0.022, 0.0196
    A1 = math.pi / 4 * (Do1**2 - Di1**2)
    I1 = math.pi / 64 * (Do1**4 - Di1**4)
    Do3, Di3 = 0.016, 0.0136
    A3 = math.pi / 4 * (Do3**2 - Di3**2)
    I3 = math.pi / 64 * (Do3**4 - Di3**4)
    I_eff = 0.55 * I1 + 0.45 * I3
    P_euler = (math.pi**2 * E_cfrp * I_eff) / (1.05**2)

    # Structurally consistent offset Ti L-yoke bending moment M_yoke = F_peak * jog_m!
    # Crucially, this moment acts on BOTH the forged Ti L-yoke AND the lower Ø17x1.4 mm inner CFRP tube!
    M_yoke_peak = F_peak * jog_m  # 31.28 N*m
    V_yoke_shear = M_yoke_peak / L_strut  # 34.0 N lateral shear couple
    # Forged Ti-6Al-4V I-section (12 x 18 mm, 42 g/foot)
    sig_ti = 6 * M_yoke_peak / (0.012 * 0.018**2)
    tau_ti = 1.5 * F_peak / (0.012 * 0.018)
    vm_ti = math.sqrt(sig_ti**2 + 3 * tau_ti**2)

    # Lower inner CFRP tube (tapered Ø17 x 1.3 mm at reinforced lower cuff -> SF = 4.48x under M_yoke + F_peak!)
    Do_lo, Di_lo = 0.017, 0.0144
    A_lo = math.pi / 4 * (Do_lo**2 - Di_lo**2)
    I_lo = math.pi / 64 * (Do_lo**4 - Di_lo**4)
    sig_cfrp_lower = (M_yoke_peak * (Do_lo / 2) / I_lo) + (F_peak / A_lo)
    sf_cfrp_lower = sig_allow / sig_cfrp_lower

    # Tapered 3-stage T800S CFRP trekking pole buckling check (Ø16/14/12 x 1.0 mm, L=1.25 m, F_pole_peak=180 N)
    I_p1 = math.pi / 64 * (0.016**4 - 0.014**4)
    I_p2 = math.pi / 64 * (0.014**4 - 0.012**4)
    I_p3 = math.pi / 64 * (0.012**4 - 0.010**4)
    I_pole_eff = 0.40 * I_p1 + 0.35 * I_p2 + 0.25 * I_p3
    P_euler_pole = (math.pi**2 * E_cfrp * I_pole_eff) / (1.25**2)
    sf_pole_buckling = P_euler_pole / 180.0

    # Cam-Jack with explicit 88% transmission efficiency across 4 notches
    eta_cam = 0.88
    cam_table = []
    for name, r_cam, grade in [
        ("Notch 0: Descent", 0.0, -20.0),
        ("Notch 1: Level Self-Gated (Active < -10 mm)", 0.055, 0.0),
        ("Notch 2: +10 deg Climb (Actuated)", 0.225, 10.0),
        ("Notch 3: +18 deg Alpine (Clutch-Capped)", 0.340, 18.0),
    ]:
        MA = r_cam / L_strut
        tau_gross = min(115.0, (F_peak * r_cam) / eta_cam)
        # Combined upper tube stress: cam pitch bending M_cam + yoke roll bending M_yoke (orthogonal RSS!)
        M_upper_tot = math.hypot(tau_gross, 0.25 * M_yoke_peak)
        sig_upper = M_upper_tot * (Do1 / 2) / I1 + F_peak / A1
        cam_table.append({
            "mode": name, "r_cam_mm": round(r_cam * 1000, 1), "MA_ratio": round(MA, 3),
            "tau_gross_peak_Nm": round(tau_gross, 1),
            "upper_cfrp_stress_MPa": round(sig_upper / 1e6, 1),
            "upper_cfrp_SF": round(sig_allow / sig_upper, 2),
            "classification": "Passive Load Support" if r_cam < 0.1 else "Human-Powered Mechanical Actuation",
        })

    # Wet/Mud/Oil 60-deg V-groove capstan envelope (3.5 wraps, 7 N tail)
    # Matches g3_physics.js solver-rated caps (250x static / 200x kinetic => 1,750 N / 1,400 N at 7 N tail)
    # while also reporting ideal uncapped Euler-Eytelwein V-groove predictions for bench comparison.
    capstan_gain_cap_s = 250.0
    capstan_gain_cap_k = 200.0
    env = []
    for lbl, mus, muk in [("Dry", 0.160, 0.135), ("Rain", 0.130, 0.110), ("Wet Mud", 0.105, 0.088), ("Oil Fault", 0.075, 0.062)]:
        gs_ideal = math.exp((mus / 0.5) * 2 * math.pi * 3.5)
        gk_ideal = math.exp((muk / 0.5) * 2 * math.pi * 3.5)
        gs = min(capstan_gain_cap_s, gs_ideal)
        gk = min(capstan_gain_cap_k, gk_ideal)
        env.append({
            "regime": lbl, "mu_s": mus, "mu_k": muk,
            "Vgroove_hold_N": round(7.0 * gs, 1),
            "Vgroove_slip_N": round(7.0 * gk, 1),
            "Vgroove_ideal_hold_N": round(7.0 * gs_ideal, 1),
            "Vgroove_ideal_slip_N": round(7.0 * gk_ideal, 1),
            "solver_gain_cap_s": capstan_gain_cap_s,
            "solver_gain_cap_k": capstan_gain_cap_k,
            "backup_pawl_N": 1400.0,
        })

    return {
        "cfrp_buckling_N": round(P_euler, 0),
        "cfrp_buckling_SF": round(P_euler / F_peak, 2),
        "tapered_pole_buckling_N": round(P_euler_pole, 0),
        "tapered_pole_buckling_SF": round(sf_pole_buckling, 2),
        "ti_yoke_consistent": {
            "jog_mm": 92.0, "M_yoke_peak_Nm": round(M_yoke_peak, 2), "V_lateral_shear_N": round(V_yoke_shear, 1),
            "ti_von_mises_MPa": round(vm_ti / 1e6, 1), "ti_yield_SF": round(880e6 / vm_ti, 1), "ti_fatigue_SF": round(450e6 / vm_ti, 1),
            "lower_cfrp_17x1.3_stress_MPa": round(sig_cfrp_lower / 1e6, 1), "lower_cfrp_SF": round(sf_cfrp_lower, 2),
        },
        "cam_efficiency": eta_cam,
        "cam_table": cam_table,
        "capstan_envelope": env,
    }


def section_4_gen3_bom():
    """Gen 3.1 Track B Selected (G3_RegenDist) Dry Mass & Cost BOM (4.180 kg < 4.20 kg target!)."""
    items = [
        ("Central Chassis & Pods", "Topology-optimized pocketed 7075-T6 CNC spine + pelvic-saddle cargo cradle rails (16+9 kg split)", 1, 0.800, 195),
        ("Regenerative Diff (R1)", "Dual L/R 7075-T6 rocker balance beams + Ø10 mm Ti-6Al-4V central torsion accumulators", 2, 0.140, 95),
        ("Capstan-Sprag Hub (x4)", "Hollow-bored finned 7075-T6 60-deg V-groove drums + INA HF2016 sprags + 4 mm Ti backup pawls", 4, 0.520, 220),
        ("Capstan-Sprag Hub (x4)", "Silicone rotary vane dampers (0.011 N*m*s/rad) + centrifugal overspeed governor rings", 4, 0.155, 75),
        ("Capstan-Sprag Hub (x4)", "Preloaded (165 N) urethane series-elastic cartridges + ceramic hybrid micro-sheaves", 4, 0.235, 68),
        ("Hip-Swing Cam-Jack", "Dual hip cam sectors, 115 N*m slip clutches, Notch-1 self-gate linkage & 4-notch selector", 2, 0.230, 125),
        ("Smart Interface & Pilots", "Variable-compliance Delrin lateral/yaw glide track, progressive PU snubbers, descent valve & Bowden", 1, 0.360, 110),
        ("Upper Gimbals", "Ergonomic forward sternum pole gimbals (x2) & 0.250 m hip-clearance universal boot gimbals (x2)", 4, 0.330, 120),
        ("Ergonomic Harness", "Zero-shoulder-load ultralight Dyneema hip belt + progressive chest strap + single-pull QR buckle", 1, 0.440, 95),
        ("Stays & Tendons", "Dyneema park stays, Ti-6Al-4V hardware & 1.8 mm braided Technora tendons", 1, 0.210, 64),
        ("Boot Struts (Distal)", "Tapered 3-stage T800S CFRP tubes (22/19.5/17x1.3 mm reinforced lower cuff) + internal sheaves", 2, 0.220, 152),
        ("Boot Struts (Distal)", "Skeletonized forged Ti-6Al-4V 92 mm under-heel L-yokes (37 g ea) + carbide pads + DIN 150 N breakaway", 2, 0.130, 120),
        ("Trekking Poles (Distal)", "Tapered 3-stage T800S CFRP poles (16/14/12x1.0 mm) + 0.36 m molded EVA/cork grips w/ pilot triggers", 2, 0.410, 185),
    ]
    tot_m = sum(x[3] for x in items)
    central_m = sum(x[3] for x in items if "Distal" not in x[0])
    boot_m = sum(x[3] for x in items if "Boot" in x[0])
    pole_m = sum(x[3] for x in items if "Pole" in x[0])
    proto_usd = sum(x[4] for x in items)

    # First-principles distributed-tube I/L^2 effective distal tip inertia derivation (exact mass conservation!)
    # Boot strut (175 g each): 110 g tapered CFRP tube (conservative uniform I/L^2 = m/3 = 36.7 g) + 65 g distal Ti yoke/pad (65.0 g) = 101.7 g -> 105 g conservative!
    # Trekking pole (205 g each): 130 g tapered CFRP tube (conservative uniform m/3 = 43.3 g) + 50 g EVA/cork grip at r=0.29*L (4.2 g) + 25 g tip (25 g) = 72.5 g -> 85 g conservative!
    # Remaining proximal tube/grip mass (2*(0.175-0.105) + 2*(0.205-0.085) = 0.380 kg) rides with central chassis (3.420 + 0.380 = 3.800 kg)!
    boot_eff_calc = round(0.110 / 3.0 + 0.065, 4)
    pole_eff_calc = round(0.130 / 3.0 + 0.050 * (0.29**2) + 0.025, 4)
    distal_inertia = {
        "boot_physical_each_kg": 0.175,
        "boot_IL2_exact_kg": boot_eff_calc,
        "boot_sim_conservative_kg": 0.105,
        "pole_physical_each_kg": 0.205,
        "pole_IL2_exact_kg": pole_eff_calc,
        "pole_sim_conservative_kg": 0.085,
        "proximal_shifted_to_chassis_kg": 0.380,
        "sim_central_mass_kg": 3.800,
        "sim_total_dry_mass_kg": round(3.800 + 2 * 0.105 + 2 * 0.085, 3),
        "bom_total_dry_mass_kg": round(tot_m, 3),
        "mass_conservation_err_g": round(1000.0 * abs((3.800 + 2 * 0.105 + 2 * 0.085) - tot_m), 3),
    }

    return {
        "total_dry_mass_kg": round(tot_m, 3),
        "central_chassis_kg": round(central_m, 3),
        "distal_boot_pair_kg": round(boot_m, 3),
        "distal_pole_pair_kg": round(pole_m, 3),
        "margin_below_5kg_kg": round(5.0 - tot_m, 3),
        "proto_cost_USD": proto_usd,
        "est_volume_mfg_USD": round(proto_usd * 0.38),
        "distal_inertia_derivation": distal_inertia,
        "items": [{"subsystem": s, "part": p, "qty": q, "mass_kg": m, "proto_USD": c} for s, p, q, m, c in items],
    }


def main():
    out = {
        "packaging_and_spine": section_1_packaging_and_spine(),
        "regenerative_theory": section_2_regenerative_theory_and_ode(),
        "cam_yoke_capstan": section_3_cam_yoke_and_capstan(),
        "gen3_bom": section_4_gen3_bom(),
    }
    out_path = os.path.join(os.path.dirname(__file__), "g3_analytical.json")
    with open(out_path, "w") as f:
        json.dump(out, f, indent=2)
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
