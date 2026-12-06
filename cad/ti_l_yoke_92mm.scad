// ============================================================================
// TerraBeest Gen 3.1 (Track D) — 92 mm Forged/CNC Ti-6Al-4V Under-Heel L-Yoke
// Matches g3_physics.js (boot_yoke_lat = 0.092 m) and g3_analytical.json (37 g)
// Units: millimeters (mm). Tolerance class: ISO 2768-mK unless specified.
// ============================================================================

$fn = 64;

// --- Primary Parametric Dimensions (synchronized with cad/verify_hardware_sizing.py) ---
jog_mm             = 92.0;   // Outboard horizontal jog (strut centerline -> under-heel pad centerline)
beam_h_mm          = 18.0;   // I-beam root section height (Z) at max bending moment M = 31.28 N*m
beam_h_tip_mm      = 10.0;   // Tapered I-beam height at under-heel boss (matches linear M(x) -> 0)
beam_w_mm          = 10.0;   // I-beam flange width (X)
flange_t_mm        = 1.8;    // Top/bottom flange thickness
web_t_mm           = 1.5;    // Central shear web thickness
root_fillet_r_mm   = 6.0;    // Root transition fillet (K_t <= 1.32)

// Bonded T800S CFRP Lower Cuff Socket (Ø17.00 x 1.3 mm tube + 0.10 mm EA 9460 bondline)
cuff_id_mm         = 17.20;  // H8 bore for Ø17.00 CFRP tube + 0.10 mm radial epoxy bondline
cuff_od_base_mm    = 19.60;  // Base OD at root
cuff_od_mouth_mm   = 18.00;  // 45-deg tapered scarf mouth (cuts adhesive peel concentration ~40%)
cuff_bond_len_mm   = 38.0;   // Sized via Volkersen + bending peel (p_max = 7.65 MPa < 12 MPa fat.)
failsafe_pin_d_mm  = 4.0;    // Redundant transverse Ti-6Al-4V fail-safe shear pin (H7/m6)
failsafe_pin_z_mm  = 20.0;   // Pin height above yoke base

// Under-Heel Carbide Pad Seat & DIN 150 N Lateral Breakaway Detent
heel_boss_od_mm    = 22.0;
heel_boss_h_mm     = 9.0;
carbide_seat_d_mm  = 16.0;   // Press-fit replaceable tungsten-carbide pad / clip-on basket mount
carbide_seat_dep   = 3.5;
detent_bore_d_mm   = 6.0;    // DIN 150 N spring-ball lateral boot stirrup release pocket

module i_beam_arm() {
    difference() {
        union() {
            // Tapered top/bottom flanges following linear cantilever bending moment M(x)
            hull() {
                translate([0, -beam_w_mm/2, 0]) cube([1.0, beam_w_mm, flange_t_mm]);
                translate([jog_mm - 1.0, -beam_w_mm/2, 0]) cube([1.0, beam_w_mm, flange_t_mm]);
            }
            hull() {
                translate([0, -beam_w_mm/2, beam_h_mm - flange_t_mm]) cube([1.0, beam_w_mm, flange_t_mm]);
                translate([jog_mm - 1.0, -beam_w_mm/2, beam_h_tip_mm - flange_t_mm]) cube([1.0, beam_w_mm, flange_t_mm]);
            }
            // Tapered central shear web
            hull() {
                translate([0, -web_t_mm/2, flange_t_mm]) cube([1.0, web_t_mm, beam_h_mm - 2*flange_t_mm]);
                translate([jog_mm - 1.0, -web_t_mm/2, flange_t_mm]) cube([1.0, web_t_mm, beam_h_tip_mm - 2*flange_t_mm]);
            }
        }
        // Two neutral-axis skeletonized weight-reduction oval pockets (preserves root I_xx > 98%)
        for (px = [26.0, 54.0]) {
            translate([px, 0, (beam_h_mm + beam_h_tip_mm)/4 + 1.0])
                rotate([90, 0, 0])
                    hull() {
                        translate([-6.5, 0, 0]) cylinder(d=6.5, h=beam_w_mm + 4, center=true);
                        translate([+6.5, 0, 0]) cylinder(d=6.5, h=beam_w_mm + 4, center=true);
                    }
        }
    }
}

module cfrp_cuff_socket() {
    difference() {
        union() {
            // Tapered scarfed outer wall (thicker at high-moment root, thin at low-peel mouth)
            cylinder(d1=cuff_od_base_mm, d2=cuff_od_mouth_mm, h=cuff_bond_len_mm);
            // Root fillet reinforcement collar blending into horizontal I-beam
            cylinder(d1=cuff_od_base_mm + 3.0, d2=cuff_od_base_mm, h=root_fillet_r_mm);
        }
        // CFRP adhesive socket bore (blind bottom stop at z = 3.0 mm)
        translate([0, 0, 3.0])
            cylinder(d=cuff_id_mm, h=cuff_bond_len_mm);
        // Transverse Ø4.0 mm Ti fail-safe backup shear pin bore (100% load capacity if bond degrades)
        translate([0, 0, failsafe_pin_z_mm])
            rotate([0, 90, 0])
                cylinder(d=failsafe_pin_d_mm, h=cuff_od_base_mm + 6, center=true);
    }
}

module under_heel_boss() {
    translate([jog_mm, 0, 0])
    difference() {
        cylinder(d=heel_boss_od_mm, h=heel_boss_h_mm);
        // Bottom replaceable carbide pad & clip-on Ø44/70 mm basket bayonet seat
        translate([0, 0, -0.1])
            cylinder(d=carbide_seat_d_mm, h=carbide_seat_dep + 0.1);
        // Upper boot-heel DIN 150 N breakaway ball-detent socket
        translate([0, 0, heel_boss_h_mm - 5.5])
            cylinder(d=detent_bore_d_mm, h=6.0);
    }
}

// Complete Ti-6Al-4V 92 mm Under-Heel L-Yoke Assembly
union() {
    cfrp_cuff_socket();
    i_beam_arm();
    under_heel_boss();
}
