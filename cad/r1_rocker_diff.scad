// ============================================================================
// TerraBeest Gen 3.1 (Track D) — R1 Cross-Coupled L/R Rocker Differential
// & Ti-6Al-4V Central Torsion Bar Accumulator
// Matches g3_physics.js (regen_k = 11,000 N/m, regen_max_q = +/-22 mm)
// and g3_analytical.json (140 g for boot+pole pair = 70 g per assembly)
// Units: millimeters (mm). Tolerance class: ISO 2768-mK.
// ============================================================================

$fn = 64;

// --- Primary Parametric Dimensions (synchronized with cad/verify_hardware_sizing.py) ---
torsion_bar_d_mm     = 7.40;   // Active hollow Ti-6Al-4V torsion tube OD (sized for k_d = 11,000 N/m!)
torsion_bar_id_mm    = 5.40;   // Hollow bore ID (1.0 mm wall -> saves 36 g/pair at identical stiffness!)
torsion_bar_len_mm   = 250.0;  // Active span inside 260 mm central chassis spine
spline_boss_od_mm    = 10.00;  // Splined Ti-6Al-4V end bosses (Ø10 mm DIN 5480 spline interface)
spline_boss_len_mm   = 12.0;
rocker_arm_r_mm      = 58.0;   // Centerline to L/R tendon clevis pin (k_d = k_theta / r_a^2 = 11,038 N/m)
rocker_w_mm          = 14.0;   // 7075-T6 rocker arm height
rocker_t_mm          = 8.0;    // 7075-T6 rocker arm axial thickness
clevis_pin_d_mm      = 5.0;    // Tendon equalizer sheave / clevis pin bore (H7)
lockout_pin_d_mm     = 5.0;    // Notch-0 descent mechanical lockout pin bore (blocks rocker swing)
lockout_r_mm         = 30.0;   // Lockout pin radius from torsion centerline
snubber_gap_deg      = 22.3;   // +/-22 mm travel -> +/-22.3 deg mechanical end-stop against 80A PU bumper

module torsion_bar_ti() {
    difference() {
        union() {
            // Left splined anchor boss (fixed to central 7075-T6 chassis spine)
            translate([-torsion_bar_len_mm/2 - spline_boss_len_mm, 0, 0])
                rotate([0, 90, 0])
                    cylinder(d=spline_boss_od_mm, h=spline_boss_len_mm);
            // Active Ø7.40 x 1.0 mm wall x 250 mm hollow Ti-6Al-4V torsion tube
            translate([-torsion_bar_len_mm/2, 0, 0])
                rotate([0, 90, 0])
                    cylinder(d=torsion_bar_d_mm, h=torsion_bar_len_mm);
            // Right splined rocker-drive boss (drives L/R balance beam)
            translate([+torsion_bar_len_mm/2, 0, 0])
                rotate([0, 90, 0])
                    cylinder(d=spline_boss_od_mm, h=spline_boss_len_mm);
        }
        // Continuous Ø5.40 mm axial bore through torsion tube & splined end bosses
        translate([-(torsion_bar_len_mm/2 + spline_boss_len_mm + 1.0), 0, 0])
            rotate([0, 90, 0])
                cylinder(d=torsion_bar_id_mm, h=torsion_bar_len_mm + 2*spline_boss_len_mm + 2.0);
    }
}

module rocker_balance_beam_7075() {
    translate([torsion_bar_len_mm/2 + spline_boss_len_mm/2, 0, 0])
    rotate([0, 90, 0])
    difference() {
        union() {
            // Central hub
            cylinder(d=18.0, h=rocker_t_mm, center=true);
            // Symmetric L/R rocker balance arms (+/-58 mm)
            hull() {
                translate([-rocker_arm_r_mm, 0, 0]) cylinder(d=11.0, h=rocker_t_mm, center=true);
                translate([+rocker_arm_r_mm, 0, 0]) cylinder(d=11.0, h=rocker_t_mm, center=true);
            }
            // Notch-0 lockout tang
            translate([0, lockout_r_mm, 0])
                hull() {
                    cylinder(d=11.0, h=rocker_t_mm, center=true);
                    translate([0, -lockout_r_mm, 0]) cylinder(d=14.0, h=rocker_t_mm, center=true);
                }
        }
        // Ø10 mm central spline bore
        cylinder(d=spline_boss_od_mm, h=rocker_t_mm + 2, center=true);
        // L/R tendon clevis bores
        translate([-rocker_arm_r_mm, 0, 0]) cylinder(d=clevis_pin_d_mm, h=rocker_t_mm + 2, center=true);
        translate([+rocker_arm_r_mm, 0, 0]) cylinder(d=clevis_pin_d_mm, h=rocker_t_mm + 2, center=true);
        // Notch-0 mechanical lockout pin bore (engages chassis pin during steep descent)
        translate([0, lockout_r_mm, 0]) cylinder(d=lockout_pin_d_mm, h=rocker_t_mm + 2, center=true);
        // Weight-reduction pockets on both arms
        for (sx = [-1, 1]) {
            translate([sx * 32.0, 0, 0])
                hull() {
                    translate([-9.0, 0, 0]) cylinder(d=5.5, h=rocker_t_mm + 2, center=true);
                    translate([+9.0, 0, 0]) cylinder(d=5.5, h=rocker_t_mm + 2, center=true);
                }
        }
    }
}

// Complete Single R1 Cross-Coupled Rocker Differential Assembly (2 per TerraBeest: Boot pair + Pole pair)
union() {
    torsion_bar_ti();
    rocker_balance_beam_7075();
}
