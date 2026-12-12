// TerraBeest RFC #23. Analytical geometry only, dimensions in mm.
// Keep the original 58 mm rocker, 10 mm bosses and continuous bore.
// Render the shaft alone with openscad -D 'shaft_only=true' -o tube.stl ...
use <r1_rocker_diff.scad>

$fn = 128;
shaft_only = false;
torsion_bar_d_mm = 6.80;
torsion_bar_id_mm = 5.10;
torsion_bar_len_mm = 250.0;
spline_boss_od_mm = 10.00;
spline_boss_len_mm = 12.0;

module v4_tube() {
    assert(0 < torsion_bar_id_mm && torsion_bar_id_mm < torsion_bar_d_mm);
    assert(torsion_bar_d_mm < spline_boss_od_mm);
    assert(torsion_bar_len_mm > 0 && spline_boss_len_mm > 0);
    rotate([0, 90, 0]) difference() {
        union() {
            cylinder(d=torsion_bar_d_mm, h=torsion_bar_len_mm, center=true);
            for (s = [-1, 1])
                translate([0, 0, s * (torsion_bar_len_mm + spline_boss_len_mm) / 2])
                    cylinder(d=spline_boss_od_mm, h=spline_boss_len_mm, center=true);
        }
        cylinder(d=torsion_bar_id_mm, h=torsion_bar_len_mm + 2*spline_boss_len_mm + 2, center=true);
    }
}

color("slategray") v4_tube();
if (!shaft_only) {
    // The imported beam is located on the unchanged drive boss.
    assert(torsion_bar_len_mm == 250 && spline_boss_len_mm == 12 && spline_boss_od_mm == 10);
    color("silver") rocker_balance_beam_7075();
}
