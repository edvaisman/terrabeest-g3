// [Antigravity] TerraBeest v4 — Stage-2 RFC Passive Gimbal Swing Resonators
// Tapered UD S2-Glass/Epoxy cantilever flex-blades + 7075-T6 gimbal sector drums
// with bi-directional 1.2 mm Dyneema wrap straps (2x hip boot gimbals, 2x sternum pole gimbals).
//
// Sized against TRUE simulated travel across all 14 frozen routes:
//   - Boot walking amp = 0.645 rad (mean -0.054), Rock45 peak = 1.018 rad, JamEject fall = 1.44 rad.
//   - Pole walking amp = 0.528 rad (mean -0.125), Log45 peak  = 0.802 rad, JamEject fall = 1.50 rad.
// Units: millimeters (mm). Parameters parsed directly by cad/v4_gimbal_springs.py.

// Boot hip-gimbal flex-blade + sector drum (x2, exact k_boot = 6.500 N*m/rad, theta0 = +0.08 rad)
boot_sector_r_mm     = 26.0;
boot_leaf_L_mm       = 126.0;
boot_leaf_b0_mm      = 22.88;
boot_leaf_btip_mm    = 5.0;
boot_leaf_t_mm       = 4.60;
boot_hw_each_g       = 5.0;   // 7075-T6 sector boss, root clamp & 1.2 mm Dyneema strap

// Sternum pole-gimbal flex-blade + sector drum (x2, exact k_pole = 2.200 N*m/rad, theta0 = +0.14 rad)
pole_sector_r_mm     = 18.0;
pole_leaf_L_mm       = 88.0;
pole_leaf_b0_mm      = 20.03;
pole_leaf_btip_mm    = 4.0;
pole_leaf_t_mm       = 3.00;
pole_hw_each_g       = 3.5;   // 7075-T6 sector boss, root clamp & 1.2 mm Dyneema strap

$fn = 48;

module tapered_leaf(L, b0, btip, t) {
    linear_extrude(height = t, center = true)
        polygon([[0, -b0/2], [L, -btip/2], [L, btip/2], [0, b0/2]]);
}

module gimbal_resonator_unit(r_sec, L, b0, btip, t) {
    // 7075-T6 gimbal sector drum with twin tendon groove
    color("silver")
    difference() {
        cylinder(r = r_sec, h = 10, center = true);
        cylinder(r = r_sec - 4.5, h = 12, center = true);
    }
    // Root clamp block on chassis spine
    color("dimgray")
    translate([r_sec + 8, 0, 0]) cube([10, b0 + 4, t + 6], center = true);
    // UD S2-Glass/Epoxy tapered cantilever flex-blade
    color([0.92, 0.85, 0.55])
    translate([r_sec + 13, 0, 0]) tapered_leaf(L, b0, btip, t);
}

translate([0, -24, 0]) gimbal_resonator_unit(boot_sector_r_mm, boot_leaf_L_mm, boot_leaf_b0_mm, boot_leaf_btip_mm, boot_leaf_t_mm);
translate([0, +24, 0]) gimbal_resonator_unit(pole_sector_r_mm, pole_leaf_L_mm, pole_leaf_b0_mm, pole_leaf_btip_mm, pole_leaf_t_mm);
