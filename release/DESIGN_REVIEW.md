# TerraBeest Gen 3.1 — Plain-English Design Review

> **Status at a Glance:** TerraBeest Gen 3.1 (`4.18 kg` dry frame, zero motors, zero batteries) is **verified in full 3D multibody physics** (`13/14` strict trail tests PASS, `0` collisions, `0.00%` force-balance error) and **CAD-sized for benchtop prototyping** (`$1,624` prototype / `~$617` volume estimate). **No physical hardware has been built or worn by a real human yet** — all four benchtop test rigs are specified and ready to build.

---

## 1. The 30-Second Summary: What Is It & Does It Work?

Carrying a heavy **25 kg (55 lb)** backpack hurts your body for two separate reasons:
1. **Direct vertical weight** crushes your spine, hips, and knees with every step.
2. **Backward leverage:** Because a normal pack hangs ~15 cm (6 inches) behind your spine, your lower-back muscles have to pull hard across a tiny 6 cm (2.4 inch) lever just to keep you from tipping backward.

**TerraBeest Gen 3.1** solves both using pure mechanics — **no motors, no batteries, no sensors**:
- It routes **`98.6%`** of the pack and frame weight straight into the ground through two carbon leg struts and two trekking poles (holding steady across a full 5-minute endurance walk with zero drift).
- It wraps 16 kg of cargo into slim hip-hugging saddle pods just **3 cm** behind your hips, cutting lower-back L5/S1 disc compression by **53.8%** (`1,226 N → 566 N` — much closer to walking empty-handed at `368 N`).
- A tiny **140-gram titanium seesaw (`R1` rocker)** connects the left and right struts so **`27.4 W`** of spring energy passes directly from your lifting foot to your landing foot instead of turning into wasted heat — cutting mechanical effort by **63.6%** compared to Generation 2 (`106.5 W → 38.8 W`).

![How TerraBeest Gen 3.1 Works — Anatomy & Weight Routing](visuals/01_how_it_works_anatomy.svg)

---

## 2. Honest Traffic-Light Verdict

| Status | Area | Plain-English Reality |
| :---: | :--- | :--- |
| **GREEN** | **Core Trail Performance** *(Simulated)* | **8/8 Core** and **5/6 Frozen Blind Holdouts PASS** (`13/14` total): flat 60 s & 5-min walks, speed changes, +10° climbs, −20° dry descents, 20° side slopes, 45 cm logs & boulders, 12 kg brisk walks, 35 kg heavy loads, and jammed-strut emergency quick-release. **`0` collisions** and **`0.0%` impossible limb stretches** across every scenario. |
| **GREEN** | **Random Trail Robustness** *(Simulated)* | **99/100 PASS** (`100/100` zero collisions) when simultaneously scrambling pack weight (`12–35 kg`), bad packing (`±3 cm`), grades (`±8°`), friction (`±15%`), and stride speed (`±8%`). |
| **AMBER** | **Calorie / Oxygen Trade-Off** *(Model Estimate, Unvalidated)* | Swinging the frame still takes `38.8 W` of mechanical effort. Because human muscles are only ~25% efficient, an unvalidated metabolic model estimates TerraBeest still burns ~**`+87 W`** more oxygen than a normal 25 kg pack on flat ground (narrowing to **`+49 W`** at 35 kg). TerraBeest clearly saves your **spine and knees**, while cutting lung effort further is the goal of Gen 4 (`30.6 W` simulated probe). |
| **AMBER** | **Soft Dirt vs. Rock** *(Simulated)* | Bare carbide tips punch into soft forest dirt, dropping support from `98.5% → 27.3%`. **Clip-on nylon mud/scree baskets (~20 g each) are mandatory on natural trails** and restore **`94–99%`** support immediately. Deep dry loose sand/scree still peaks at `45%` and needs snowshoe-sized pads. |
| **RED** | **Steep Muddy −22° Descents** *(Open Limit)* | **`HOLD_03_WetMudDesc22` FAILS** (`41.3%` ground support): on slick mud (`μ = 0.55` ground, `μ = 0.105` wet cable), tips slide before locking. Surprise ice patches on −15° descents also hit hip-force limits in `5/15` trials. |
| **RED** | **Physical Hardware** *(Unexecuted)* | **0 of 4 benchtop rigs built yet.** OpenSCAD CAD, safety-factor math, and data-reduction scripts are complete, but real titanium fatigue, wet-mud friction, and human treadmill oxygen trials have not been executed. |

---

## 3. Why Your Back Hurts Less & How Effort Dropped 64%

![Spine Compression Comparison & 7-Step Effort Reduction Waterfall](visuals/02_spine_and_effort_story.svg)

In Generation 2, five avoidable mechanical flaws drove level-walking effort up to `106.5 W`:
1. **Over-lumped tip weight math** (`106.5 → 73.7 W`): Gen 2's model placed 100% of tube mass at the ground tip. Fixing this to exact distributed-tube inertia (`I/L²`) was applied identically to both Gen 2 and Gen 3 for a fair comparison.
2. **Awkward strut angles** (`73.7 → 63.8 W`): Aligning boot pivots with the hip and shifting pole pivots forward to the sternum stopped struts from dragging backward.
3. **Always-on level cam pumping** (`63.8 → 63.0 W`): Gen 2 pumped the pack upward on flat ground into its own brake valve. Gen 3's **self-gated Notch 1** stays completely asleep unless the pack sags more than `10 mm`.
4. **Rigid harness fighting natural hip motion + hip-pod pack packaging** (`63.0 → 54.8 W`): Adding a `±5 cm` soft Delrin glide track, free-pivoting cork pole grips (`0.0 W` wrist braking), and hip-hugging saddle pods cut net wasted energy nearly in half and cut spine compression to `643 N`.
5. **R1 Titanium Seesaw + Gen 3.1 Tapered Carbon** (`54.8 → 41.6 W [Gen 3.0] → 38.3 W [Gen 3.1]`): Recycling `27.4 W` directly between left and right struts slashed rope-clutch slip by **90%**, while tapered carbon tubes (`4.18 kg` total) and a `0.36 m` grip position solved the brisk 12 kg holdout (`49.2 W → 38.6 W PASS`).

---

## 4. Complete 14-Test Trail Scorecard & Deformable Soil Findings

![14-Test Trail Scorecard & Rock vs Dirt Soil Comparison](visuals/03_trail_scorecard_and_soil.svg)

- **Flat & Endurance:** `98.6%` support, `38.8 W` effort, `566 N` L5/S1 spine load, `30.7°C` max drum temperature after 5 continuous minutes.
- **Steep +10° Climb (Notch 2):** `87.9%` ground support, `78.8 W` effort, `1,173 N` spine load — honestly classified as *Human-Powered Mechanical Actuation* (your hip swing drives a mechanical cam-jack with `88%` efficiency; there is no free energy uphill).
- **Obstacles & Emergency Safety:** Steps cleanly over a **45 cm log** (`83.5%` support) and climbs a **45 cm boulder** (`90.2%` support) with zero hits; passes **jammed-strut quick-release eject** (`HOLD_06`) with **0 phantom forces** across detached links.
- **Open Boundary (`HOLD_03`):** Steep **−22° wet mud** stays candidly **OPEN** (`41.3%` support) until Bench Rig 2 measures real wet rope-lock friction and mud-basket/crampon traction.

---

## 5. Weight, Cost, Structural Margins & What Happens Next

![Weight & Cost Breakdown & 4-Rig Hardware Test Plan](visuals/04_mass_cost_and_hardware_roadmap.svg)

- **Total Dry Mass:** **`4.180 kg`** (`3.42 kg` central chassis + `0.35 kg` carbon boot struts & Ti yokes + `0.41 kg` carbon trekking poles) — **`0.82 kg` below the 5.0 kg target**, with `0.0 g` accounting error between BOM and 3D simulator.
- **Estimated Cost:** **`$1,624`** one-off machined prototype / **`~$617`** estimated volume manufacturing.
- **Calculated CAD Safety Margins:** Forged Ti-6Al-4V under-heel L-yoke (`33.6 g`, `6.37×` yield / `4.11×` at `10^6` cycles) + `38 mm` epoxy bond (`1.49×` fatigue) + redundant `Ø4 mm` Ti fail-safe pin (`10.7×` even if glue fails completely); hollow `Ø7.4/5.4 mm` Ti `R1` torsion tube (`2.11×` walking fatigue); finned `7075-T6` capstan hub (`5.24×` walking torque, `34.8°C` after 5-min steep descent).
- **Next Milestone (Track D Bench Hardware):** Build and execute **Rig 1** (million-cycle leg fatigue), **Rig 2** (wet mud lock & soil traction), and **Rig 3** (500k-cycle seesaw efficiency). Only after all three pass 100% — plus 50/50 quick-release drop-clear checks — does **Rig 4** (human treadmill force-plate + EMG + oxygen study) begin.

---

## 6. How to Run the Self-Contained Simulator

1. **All-in-One Interactive Release (Zero Internet Required):** Double-click **`terrabeest_g3_1_release.html`** in any desktop or mobile browser. Read the plain-English review, click the anatomy hotspots and charts, or switch to **Tab 5: Live 3D Simulator** to test any scenario live (including side-by-side Gen 3.1 vs. Gen 2 comparison!).
2. **Verify Bit-Exact Integrity (Optional CLI):**
   ```bash
   sha256sum -c SHA256SUMS.txt
   node verify_release.js
   ```
