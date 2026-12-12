# TerraBeest v4 | R1 and rigid-contact feasibility

**Hold the proposed hardware.** The 6.80/5.10 mm tube meets the center stiffness target but misses the full-span linearity and simulated travel margins. This is an analytical design screen against [RFC #23](https://github.com/edvaisman/terrabeest-g3/issues/23). No part has been built, worn or bench tested.

## Reproduce from the repository root

Use the pinned Node 22.22.0 (Linux x64, V8 12.4.254.21-node.33) and Python 3. The audit emits JSON, including negative findings. The unit tests check the analysis itself.

```sh
python3 cad/test_v4_hardware_audit.py -v
python3 cad/v4_hardware_audit.py --inputs-only
python3 cad/v4_hardware_audit.py > /tmp/v4-hardware.json
openscad -o /tmp/v4_r1_rocker.stl cad/v4_r1_rocker.scad
openscad -D 'shaft_only=true' -o /tmp/v4_r1_shaft.stl cad/v4_r1_rocker.scad
```

## Proposed tube and static checks

The [OpenSCAD variant](v4_r1_rocker.scad) keeps the original beam, 58 mm radius, 250 mm active length, two 12 mm long bosses and 10 mm boss diameter. The continuous bore leaves a 0.85 mm wall. The shaft model omits spline teeth, shoulder fillets, boss compliance, fretting and local stress concentrations. The full assembly measures 274 mm end-to-end, so the 260 mm spine requires exposed or recessed end interfaces.

The active annulus has polar moment `J = π(D⁴ − d⁴)/32`. For titanium with shear modulus 44 GPa, `GJ/(Lr²)` gives **7,507 N/m**. Independent ±0.02 mm diameter perturbations span 7,324–7,691 N/m with fixed modulus. For a straight arm and fixed tendon direction, `q = r sin θ` and virtual work gives `F = GJθ/(Lr cos θ)`. At 18 mm the secant rate rises to **8,030 N/m**, outside the [Rig 3](../docs/benchtop_hardware_spec.md) ±5% criterion applied here to 7,500 N/m.

| Excursion | Peak shear | Yield factor | Reversed fatigue factor at one million cycles |
|---|---:|---:|---:|
| ±11 mm assumed walking | 114 MPa | 4.45 | 2.28 |
| ±12 mm rig endurance | 125 MPa | 4.07 | 2.08 |
| ±22 mm bumper onset | 233 MPa | 2.18 | 1.12 |

Use the [Gen 3.1 material assumptions](verify_hardware_sizing.py) of 508 MPa yield and 260 MPa reversed endurance in shear. Shear is `GθD/(2L)`. For biased motion the Modified Goodman factor is `1/(τa/260 + |τm|/(950/√3))` in MPa. The ultimate shear intercept is a von Mises estimate. The design screens use 2.0 yield and 1.8 walking fatigue factors.

**Mass projection.** Each bored tube including bosses weighs 23.775 g. Changing only these two parts saves 8.816 g against the original geometry. Retaining all other BOM allowances gives 131.184 g for the pair and 4.171 kg total. Another 171.2 g must come out before accounting for any added parts. The canonical simulation retains its 4.180 kg mass and inertia pending a complete redesign.

## Replayed travel and next design

[The trace](v4_r1_trace.js) samples both differentials every 0.5 ms over three complete frozen scenarios at ed17f19. The [G4-8b probe](../experiments/gen4_energy_floor_attribution.md) uses the same 15 mm setting as the proposed dual trim on these routes. The solver starts a compliant bumper at ±22 mm and allows additional motion. The table maps that motion to the straight arm offline. The nonlinear restoring force was not fed back into the solver.

| Case | Gen 3.1 peak | G4-8b peak | G4-8b time beyond 22 mm | Projected yield factor |
|---|---:|---:|---:|---:|
| 60 s level, boots | 22.61 mm | 25.89 mm | 27.97% | 1.83 |
| 60 s level, poles | 23.11 mm | 25.59 mm | 16.97% | 1.86 |
| 45 cm log, poles | 26.71 mm | 28.77 mm | 6.41% | 1.64 |
| Jam and eject, boots | 41.38 mm | 37.56 mm | 19.28% | 1.21 |

Repeating the level boot envelope from −25.89 to +25.69 mm gives a Goodman factor of **0.94**. Actual fatigue life requires cycle counting and material data. The jam peak at 4.215 s follows the 3.5 s ejection, so it concerns the detached machine. Treat it as a transient.

**Redesign direction.** At fixed center stiffness and arm radius, a solid circular bar minimizes diameter and surface stress. Substituting `J ≤ πD⁴/32` shows that even this best case needs at least 524 mm of active span for fully reversed ±25.89 mm at fatigue factor 1.8, or 433 mm for the jam peak at yield factor 2.0. A bore change alone cannot do this in 250 mm. Test a constant-radius take-up to remove the arm’s geometric stiffening, then evaluate a folded series spring path and an independent bypass for bumper loads. Recompute inertia, heat, stroke, packaging, mass and losses before rerunning the complete scenario suite. Rig 3 should reproduce the observed travel spectrum and measure bumper work and torsional hysteresis.

## Rigid touchdown and soil separation

For an isolated tip against rigid ground the unilateral Kelvin–Voigt model separates when `kx + cẋ` first reaches zero during rebound. At 22,000 N/m and unit incoming speed, reducing damping from 45 to 15 N·s/m changes the required boot restitution from **0.317 to 0.640** and pole restitution from **0.287 to 0.611**. The candidate returns 40.9% and 37.4% of incoming normal energy using 105 g and 85 g equivalent tip masses. These are passive, mathematically feasible values. Material feasibility remains open.

Measure the mounted tip on a rigid platen over representative approach speeds, temperature and wear. Record normal force, compression and rebound at ≥10 kHz for the predicted 5.6–6.3 ms contact windows. Fit both stiffness and damping and repeat the analysis with measured uncertainty. The isolated impact omits sustained preload and human coupling. Keep the existing [soil study](../experiments/deformable_soil_study.js) damping at 45/45/55 N·s/m for loam, scree and wet clay. Explicitly supply soil parameters because the solver can otherwise inherit the rigid damping. No soil coefficient or traction improvement was assumed.
