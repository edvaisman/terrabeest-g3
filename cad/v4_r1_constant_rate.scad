// ============================================================================
// [Antigravity] TerraBeest v4 (AG-3) — Direct-Shuttle Tapered S2-Glass/Epoxy
// Uniform-Stress Cantilever Leaf R1 Differential + Independent Chassis 80A PU
// Bumper Bypass (Zero Rotary-Arm Geometric Stiffening; Fits inside 260 mm Spine)
//
// Physically accounted alternative to the rejected hollow Ti-6Al-4V tube (#25).
// Units: millimeters (mm). Tolerance class: ISO 2768-mK.
// ============================================================================

$fn = 64;

// --- Primary Parametric Dimensions (parsed by cad/v4_r1_constant_rate.py) ---
// Stock-rate 11,000 N/m drop-in (L + L_clamp = 250.0 mm < 260.0 mm spine)
leaf_active_len_mm   = 232.0;  // Active tapered cantilever span (root clamp edge to shuttle pin)
leaf_clamp_len_mm    = 18.0;   // Root clamp length inside 7075-T6 chassis spine
leaf_root_w_mm       = 26.34;  // Base width b0 at root clamp (exact k0 = 11,000 N/m)
leaf_tip_w_mm        = 5.00;   // Tip width b_tip at equalizer shuttle roller
leaf_thick_mm        = 8.20;   // Uniform lamina thickness t (Goodman >= 1.87 on CORE_01, Jam Yield >= 3.29)
fulcrum_shift_mm     = 19.6;   // Optional Notch-2/3 cam fulcrum shift (raises 9,000 -> 11,006 N/m on climbs)

// Direct linear tendon equalizer shuttle (eliminates straight-arm sec(theta) stiffening completely)
shuttle_len_mm       = 26.0;   // Axial length along tendon axis
shuttle_w_mm         = 14.0;   // Width across leaf tip
shuttle_h_mm         = 12.0;   // Height around leaf tip
shuttle_wall_mm      = 2.5;    // Pocketed 7075-T6 shuttle wall
roller_d_mm          = 6.0;    // Ceramic-bushed tip contact roller OD

// Independent chassis bumper bypass (stops bolted to spine at +/-22 mm; zero stop load through leaf)
bumper_onset_mm      = 22.0;   // Tendon displacement at 80A PU chassis stop contact
bumper_pad_d_mm      = 10.0;   // Cylindrical 80A PU / MCU elastomer bumper pad OD
bumper_pad_h_mm      = 7.0;    // Elastomer pad uncompressed height
clamp_plate_t_mm     = 3.5;    // Top/bottom 7075-T6 root clamp plates (2x M4 Ti bolts)

module tapered_s2_leaf() {
    linear_extrude(height = leaf_thick_mm, center = true) {
        polygon(points = [
            [-leaf_clamp_len_mm, -leaf_root_w_mm / 2],
            [0,                  -leaf_root_w_mm / 2],
            [leaf_active_len_mm, -leaf_tip_w_mm / 2],
            [leaf_active_len_mm,  leaf_tip_w_mm / 2],
            [0,                   leaf_root_w_mm / 2],
            [-leaf_clamp_len_mm,  leaf_root_w_mm / 2]
        ]);
    }
}

module root_clamp_7075() {
    for (sz = [-1, 1]) {
        translate([-leaf_clamp_len_mm / 2, 0, sz * (leaf_thick_mm / 2 + clamp_plate_t_mm / 2)])
            difference() {
                cube([leaf_clamp_len_mm, leaf_root_w_mm + 8.0, clamp_plate_t_mm], center = true);
                for (sy = [-1, 1])
                    translate([0, sy * (leaf_root_w_mm / 2 + 1.5), 0])
                        cylinder(d = 4.2, h = clamp_plate_t_mm + 2, center = true);
            }
    }
}

module linear_tendon_shuttle_7075() {
    // Slides linearly along +/-z (deflection axis) while rolling along leaf tip foreshortening
    translate([leaf_active_len_mm, 0, 0])
    difference() {
        cube([shuttle_w_mm, shuttle_len_mm, shuttle_h_mm], center = true);
        // Inner pocket for leaf tip + roller clearance
        cube([shuttle_w_mm + 2, shuttle_len_mm - 2 * shuttle_wall_mm, leaf_thick_mm + 1.0], center = true);
        // L/R 1.8 mm Technora tendon anchor bores (opposing +z / -z)
        for (sz = [-1, 1])
            translate([0, 0, sz * (shuttle_h_mm / 2 - 1.5)])
                rotate([90, 0, 0])
                    cylinder(d = 2.4, h = shuttle_len_mm + 2, center = true);
    }
}

module chassis_pu_bumper_stops() {
    // Stationary 80A PU stops mounted to spine walls at +/-22 mm from shuttle outer face
    for (sz = [-1, 1]) {
        translate([leaf_active_len_mm, 0, sz * (bumper_onset_mm + shuttle_h_mm / 2 + bumper_pad_h_mm / 2)])
            cylinder(d = bumper_pad_d_mm, h = bumper_pad_h_mm, center = true);
    }
}

// Complete Single AG-3 Direct-Shuttle Leaf R1 Assembly (2 per TerraBeest: Boots + Poles)
union() {
    tapered_s2_leaf();
    root_clamp_7075();
    linear_tendon_shuttle_7075();
    chassis_pu_bumper_stops();
}
