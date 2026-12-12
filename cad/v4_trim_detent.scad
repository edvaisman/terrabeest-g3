// ============================================================================
// [Antigravity] TerraBeest v4 (AG-4) — 2-Position Pre-Departure CoM Trim
// Detent & Sliding Pelvic-Cradle Lock (10/15 mm Level vs 30 mm Heavy/Climb)
//
// Twin Ø5 mm Ti-6Al-4V double-shear index pins engage precision pockets in a
// 7075-T6 guide rail bonded to the CFRP box-spar spine. Zero scenario-ID
// automation: manually selected before departure (payload >= 30 kg or grade >= 5 deg).
// Units: millimeters (mm). Tolerance class: ISO 2768-mK.
// ============================================================================

$fn = 48;

// --- Primary Parametric Dimensions (parsed by tools/v4_mass_budget.py) ---
rail_len_mm          = 64.0;   // Twin 7075-T6 guide rails (clears 20 mm trim stroke + carriage overlap)
rail_w_mm            = 12.0;   // Rail cross-section width
rail_h_mm            = 8.0;    // Rail cross-section height
rail_wall_mm         = 2.2;    // Pocketed C-channel wall thickness
trim_stroke_mm       = 20.0;   // Detent spacing: 10 mm (level) <-> 30 mm (heavy/climb)
detent_pin_d_mm      = 5.0;    // Twin Ti-6Al-4V double-shear locking pins (H7/g6 slip fit)
detent_pin_len_mm    = 22.0;   // Pin span across twin shear ears
index_plate_t_mm     = 4.0;    // 7075-T6 detent index plate thickness (bearing face)
carriage_len_mm      = 32.0;   // Sliding cradle lock carriage length (7075-T6)
carriage_w_mm        = 16.0;   // Carriage block width
carriage_h_mm        = 10.0;   // Carriage block height

module trim_rail_7075() {
    difference() {
        cube([rail_len_mm, rail_w_mm, rail_h_mm], center = true);
        // Inner lightening channel
        translate([0, 0, rail_wall_mm / 2])
            cube([rail_len_mm + 2, rail_w_mm - 2 * rail_wall_mm, rail_h_mm - rail_wall_mm], center = true);
        // Two positive detent bores spaced by trim_stroke_mm (10 mm vs 30 mm CoM positions)
        for (sx = [-0.5, 0.5])
            translate([sx * trim_stroke_mm, 0, 0])
                rotate([90, 0, 0])
                    cylinder(d = detent_pin_d_mm, h = rail_w_mm + 2, center = true);
    }
}

module sliding_carriage_and_pin() {
    translate([-trim_stroke_mm / 2, 0, 0]) {
        difference() {
            cube([carriage_len_mm, carriage_w_mm, carriage_h_mm], center = true);
            cube([carriage_len_mm + 2, rail_w_mm + 0.4, rail_h_mm + 0.4], center = true);
            rotate([90, 0, 0])
                cylinder(d = detent_pin_d_mm, h = carriage_w_mm + 2, center = true);
        }
        // Ti-6Al-4V double-shear locking pin
        rotate([90, 0, 0])
            cylinder(d = detent_pin_d_mm, h = detent_pin_len_mm, center = true);
    }
}

// Twin L/R Trim Detent Assembly (1 left + 1 right on pelvic saddle cradle)
for (sy = [-1, 1]) {
    translate([0, sy * 28.0, 0]) {
        trim_rail_7075();
        sliding_carriage_and_pin();
    }
}
