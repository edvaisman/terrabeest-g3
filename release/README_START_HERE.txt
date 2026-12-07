========================================================================
  TERRABEEST GEN 3.1 — SELF-CONTAINED RELEASE (PLAIN-ENGLISH + 3D SIM)
========================================================================

Everything in this folder works 100% OFFLINE — no internet, no server,
and no build step required.

QUICK START:
  1. Double-click `terrabeest_g3_1_release.html` in any browser
     (Chrome, Safari, Firefox, or Edge).
     - Tabs 1–4: Plain-English Design Review with interactive visuals
     - Tab 5:    Live Interactive 3D Simulator (exact same physics as CLI)

  2. Prefer reading Markdown + standalone vector diagrams?
     - Open `DESIGN_REVIEW.md` and the 4 SVG diagrams inside `visuals/`.

  3. Prefer the classic standalone simulator workbench?
     - Open `terrabeest_g3_sim.html`.

OPTIONAL INTEGRITY & BIT-EXACT PHYSICS VERIFICATION (Node.js 22):
  sha256sum -c SHA256SUMS.txt
  node verify_release.js

KEY VERIFIED METRICS (G3_RegenDist, Gen 3.1, 4.180 kg Dry Mass):
  - Weight routed to ground (level):  98.6% (zero drift over 5 minutes)
  - Lower-back spine load (L5/S1):    566 N (-53.8% vs normal 25 kg pack)
  - Human effort reduction vs Gen 2:  38.8 W (-63.6% from 106.5 W)
  - Strict trail test score:          13/14 PASS (8/8 Core, 5/6 Holdouts)
  - Collisions & impossible reach:    0/0/0 collisions · 0.0% reach viol
  - Open limit (candid):              HOLD_03 steep muddy -22 deg descent
  - Hardware build status:            CAD & 4 bench rigs designed; 0/4 built
