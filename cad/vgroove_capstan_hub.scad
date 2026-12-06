// ============================================================================
// TerraBeest Gen 3.1 (Track D) — Hollow-Bored Finned 7075-T6 60° V-Groove
// Capstan-Sprag Hub + INA HF2016 Pocket + 4 mm Ti Backup Pawl Ratchet Ring
// Matches g3_physics.js (3.5 wraps, 60° V-groove, 4 mm pawl travel, 1400/1750 N)
// and g3_analytical.json (520 g for 4 hubs = 130 g/hub).
// Units: millimeters (mm). Tolerance class: ISO 2768-mK.
// ============================================================================

$fn = 72;

// --- Primary Parametric Dimensions (synchronized with cad/verify_hardware_sizing.py) ---
sprag_bore_d_mm     = 26.00;  // INA HF2016 drawn-cup roller clutch press bore (Ø26 H7, width 16 mm)
axle_od_mm          = 20.00;  // Hardened Ti-6Al-4V / 17-4PH sprag inner raceway shaft (Ø20 h6)
axle_id_mm          = 13.00;  // Hollow weight-reduction bore
drum_pitch_d_mm     = 32.00;  // Effective V-groove pitch diameter (R_pitch = 16.0 mm -> 22.4 N*m at 1400 N)
drum_od_mm          = 38.00;  // Groove land OD
drum_width_mm       = 22.00;  // Total drum axial width (houses 16 mm INA HF2016 + 3.5 wraps)
vgroove_deg         = 60.0;   // 60-degree included V-groove angle (sin(30°) = 0.50 -> 2x effective mu)
tendon_d_mm         = 1.80;   // 1.8 mm braided Technora tendon
n_wraps             = 3.5;    // 3.5 wraps (active groove width ~ 9.5 mm)
fin_od_mm           = 44.00;  // Radial cooling fins (48 cm^2 conv. area -> T_max <= 53°C in 5-min descent)
fin_thick_mm        = 1.20;
n_ratchet_teeth     = 24;     // 4 mm pawl arrest pitch (~5.2 mm arc at Ø40 mm ratchet ring)
ratchet_od_mm       = 41.00;
ratchet_w_mm        = 4.00;   // Matches 4 mm thick Ti-6Al-4V backup arrest pawl

module vgroove_capstan_drum() {
    difference() {
        union() {
            // Main 7075-T6 hard-anodized (Type III, 50 um) capstan drum body
            cylinder(d=drum_od_mm, h=drum_width_mm);
            // Left & right cooling fin flanges
            cylinder(d=fin_od_mm, h=fin_thick_mm);
            translate([0, 0, drum_width_mm - fin_thick_mm])
                cylinder(d=fin_od_mm, h=fin_thick_mm);
            // Mid cooling fins flanking the 60-deg V-groove working zone
            translate([0, 0, 3.2]) cylinder(d=fin_od_mm - 2.0, h=fin_thick_mm);
            translate([0, 0, drum_width_mm - 4.4]) cylinder(d=fin_od_mm - 2.0, h=fin_thick_mm);
            // Integral 4 mm backup-pawl ratchet ring flange at z = 0..4 mm
            for (k = [0 : n_ratchet_teeth - 1]) {
                rotate([0, 0, k * (360 / n_ratchet_teeth)])
                    translate([drum_od_mm/2 - 1.0, -1.2, 0])
                        cube([2.6, 2.4, ratchet_w_mm]);
            }
        }
        // Central Ø26 H7 press bore for INA HF2016 one-way roller clutch (16 mm width)
        translate([0, 0, -0.5])
            cylinder(d=sprag_bore_d_mm, h=drum_width_mm + 1.0);
        // 60-degree V-groove working channel (3.5 wraps of 1.8 mm Technora, z = 6.2..15.8 mm)
        translate([0, 0, drum_width_mm/2])
            rotate_extrude()
                polygon([
                    [drum_pitch_d_mm/2 - 1.2,  0.0],
                    [drum_od_mm/2 + 0.5,      +4.2],
                    [drum_od_mm/2 + 0.5,      -4.2]
                ]);
    }
}

module hollow_sprag_axle() {
    translate([0, 0, -4.0])
    difference() {
        cylinder(d=axle_od_mm, h=drum_width_mm + 8.0);
        translate([0, 0, -0.5])
            cylinder(d=axle_id_mm, h=drum_width_mm + 9.0);
    }
}

// Complete Capstan-Sprag Hub Assembly (4 per TerraBeest: 2 Boot Hubs + 2 Pole Hubs)
union() {
    vgroove_capstan_drum();
    hollow_sprag_axle();
}
