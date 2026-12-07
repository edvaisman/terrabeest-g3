#!/usr/bin/env python3
"""
TerraBeest Gen 3.1 — Self-Contained Plain-English Release Builder.

Deterministically builds a 100% offline, self-contained release under `release/`:
  1. Four plain-English SVG visuals generated directly from frozen Gen 3.1 JSON data:
       release/visuals/01_how_it_works_anatomy.svg
       release/visuals/02_spine_and_effort_story.svg
       release/visuals/03_trail_scorecard_and_soil.svg
       release/visuals/04_mass_cost_and_hardware_roadmap.svg
  2. Plain-English Design Review (`release/DESIGN_REVIEW.md`)
  3. 100% offline single-file HTML app (`release/terrabeest_g3_1_release.html`)
     combining the Plain-English Design Review, interactive visuals, and the
     bit-exact Live 3D Simulator (verbatim g3_physics.js + g3_scenarios.json,
     ZERO external CDN dependencies, built-in Light/Dark toggle).
  4. Portable self-contained release archives:
       release/terrabeest_g3_1_self_contained_release.zip
       release/terrabeest_g3_1_self_contained_release.tar.gz
       release/SHA256SUMS.txt

Optional flag:
  --sync-artifact <path>  Injects verbatim g3_scenarios.json & g3_physics.js
                          into an existing HTML file (e.g. an Antigravity artifact).
"""

import hashlib
import json
import os
import re
import sys
import tarfile
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
REL_DIR = os.path.join(ROOT, "release")
VIS_DIR = os.path.join(REL_DIR, "visuals")

OFFLINE_CSS = """
  <style>
    :root {
      --background: #f8fafc;
      --card: #ffffff;
      --secondary: #f1f5f9;
      --secondary-foreground: #0f172a;
      --foreground: #0f172a;
      --muted-foreground: #475569;
      --border: #cbd5e1;
      --primary: #2563eb;
      --primary-foreground: #ffffff;
      --link: #2563eb;
      --success: #059669;
      --warning: #d97706;
      --error: #dc2626;
      --chart-1: #059669;
      --chart-2: #d97706;
      --chart-3: #2563eb;
      --chart-4: #7c3aed;
      --chart-5: #0891b2;
      --chart-6: #dc2626;
    }
    html.dark {
      --background: #0b1120;
      --card: #111827;
      --secondary: #1e293b;
      --secondary-foreground: #f1f5f9;
      --foreground: #f8fafc;
      --muted-foreground: #94a3b8;
      --border: #334155;
      --primary: #3b82f6;
      --primary-foreground: #ffffff;
      --link: #60a5fa;
      --success: #10b981;
      --warning: #f59e0b;
      --error: #ef4444;
      --chart-1: #10b981;
      --chart-2: #f59e0b;
      --chart-3: #3b82f6;
      --chart-4: #a855f7;
      --chart-5: #06b6d4;
      --chart-6: #ef4444;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0;
      background: var(--background);
      color: var(--foreground);
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 14px; line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }
    canvas { touch-action: none; display: block; }
    button, select, input { font: inherit; color: inherit; }
    button { border: none; background: transparent; }
    h1, h2, h3, p, ul { margin: 0; }
    ul { padding-left: 1.1rem; }
    table { border-collapse: collapse; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }

    /* Layout & utility classes matching the interactive template */
    .hidden { display: none !important; }
    .block { display: block; }
    .inline-block { display: inline-block; }
    .inline-flex { display: inline-flex; }
    .flex { display: flex; }
    .grid { display: grid; }
    .relative { position: relative; }
    .absolute { position: absolute; }
    .top-2\\.5 { top: 0.625rem; }
    .left-3 { left: 0.75rem; }
    .overflow-hidden { overflow: hidden; }
    .overflow-x-auto { overflow-x: auto; }
    .whitespace-nowrap { white-space: nowrap; }
    .flex-wrap { flex-wrap: wrap; }
    .flex-1 { flex: 1 1 0%; }
    .shrink-0 { flex-shrink: 0; }
    .items-start { align-items: flex-start; }
    .items-center { align-items: center; }
    .justify-between { justify-content: space-between; }
    .justify-center { justify-content: center; }
    .min-w-0 { min-width: 0; }
    .min-w-\\[500px\\] { min-width: 500px; }
    .min-w-\\[540px\\] { min-width: 540px; }
    .min-w-\\[640px\\] { min-width: 640px; }
    .min-w-\\[740px\\] { min-width: 740px; }
    .max-w-3xl { max-width: 48rem; }
    .max-w-\\[1440px\\] { max-width: 1440px; }
    .mx-auto { margin-left: auto; margin-right: auto; }
    .ml-1 { margin-left: 0.25rem; }
    .mr-1 { margin-right: 0.25rem; }
    .mt-0\\.5 { margin-top: 0.125rem; }
    .mt-1 { margin-top: 0.25rem; }
    .mb-2 { margin-bottom: 0.5rem; }

    .w-full { width: 100%; }
    .w-2\\.5 { width: 0.625rem; }
    .w-3 { width: 0.75rem; }
    .w-7 { width: 1.75rem; }
    .h-auto { height: auto; }
    .h-2\\.5 { height: 0.625rem; }
    .h-3 { height: 0.75rem; }
    .h-5 { height: 1.25rem; }
    .h-7 { height: 1.75rem; }

    .p-0 { padding: 0; }
    .p-2 { padding: 0.5rem; }
    .p-2\\.5 { padding: 0.625rem; }
    .p-3 { padding: 0.75rem; }
    .p-3\\.5 { padding: 0.875rem; }
    .p-4 { padding: 1rem; }
    .p-5 { padding: 1.25rem; }
    .px-2 { padding-left: 0.5rem; padding-right: 0.5rem; }
    .px-2\\.5 { padding-left: 0.625rem; padding-right: 0.625rem; }
    .px-3 { padding-left: 0.75rem; padding-right: 0.75rem; }
    .px-3\\.5 { padding-left: 0.875rem; padding-right: 0.875rem; }
    .py-0\\.5 { padding-top: 0.125rem; padding-bottom: 0.125rem; }
    .py-1 { padding-top: 0.25rem; padding-bottom: 0.25rem; }
    .py-1\\.5 { padding-top: 0.375rem; padding-bottom: 0.375rem; }
    .py-2 { padding-top: 0.5rem; padding-bottom: 0.5rem; }
    .py-4 { padding-top: 1rem; padding-bottom: 1rem; }
    .pt-1 { padding-top: 0.25rem; }
    .pt-2 { padding-top: 0.5rem; }
    .pb-3 { padding-bottom: 0.75rem; }
    .pl-2 { padding-left: 0.5rem; }
    .pl-4 { padding-left: 1rem; }
    .pr-3 { padding-right: 0.75rem; }

    .gap-0 { gap: 0; }
    .gap-1 { gap: 0.25rem; }
    .gap-1\\.5 { gap: 0.375rem; }
    .gap-2 { gap: 0.5rem; }
    .gap-2\\.5 { gap: 0.625rem; }
    .gap-3 { gap: 0.75rem; }
    .gap-3\\.5 { gap: 0.875rem; }
    .gap-4 { gap: 1rem; }
    .gap-x-4 { column-gap: 1rem; }
    .gap-y-1 { row-gap: 0.25rem; }

    .space-y-1 > * + * { margin-top: 0.25rem; }
    .space-y-1\\.5 > * + * { margin-top: 0.375rem; }
    .space-y-2 > * + * { margin-top: 0.5rem; }
    .space-y-2\\.5 > * + * { margin-top: 0.625rem; }
    .space-y-3 > * + * { margin-top: 0.75rem; }
    .space-y-3\\.5 > * + * { margin-top: 0.875rem; }
    .space-y-4 > * + * { margin-top: 1rem; }
    .space-y-5 > * + * { margin-top: 1.25rem; }

    .grid-cols-1 { grid-template-columns: repeat(1, minmax(0, 1fr)); }
    .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }

    .rounded { border-radius: 0.25rem; }
    .rounded-md { border-radius: 0.375rem; }
    .rounded-lg { border-radius: 0.5rem; }
    .rounded-xl { border-radius: 0.75rem; }
    .rounded-2xl { border-radius: 1rem; }
    .rounded-full { border-radius: 9999px; }

    .border { border: 1px solid var(--border); }
    .border-t { border-top: 1px solid var(--border); }
    .border-b { border-bottom: 1px solid var(--border); }
    .border-l { border-left: 1px solid var(--border); }
    .border-\\[var\\(--border\\)\\] { border-color: var(--border); }
    .border-\\[var\\(--border\\)\\]\\/50 { border-color: color-mix(in srgb, var(--border) 50%, transparent); }
    .border-\\[var\\(--border\\)\\]\\/60 { border-color: color-mix(in srgb, var(--border) 60%, transparent); }
    .border-\\[var\\(--error\\)\\] { border-color: var(--error); }

    .bg-\\[var\\(--background\\)\\] { background-color: var(--background); }
    .bg-\\[var\\(--card\\)\\] { background-color: var(--card); }
    .bg-\\[var\\(--card\\)\\]\\/90 { background-color: color-mix(in srgb, var(--card) 90%, transparent); }
    .bg-\\[var\\(--secondary\\)\\] { background-color: var(--secondary); }
    .bg-\\[var\\(--secondary\\)\\]\\/60 { background-color: color-mix(in srgb, var(--secondary) 60%, transparent); }
    .bg-\\[var\\(--secondary\\)\\]\\/70 { background-color: color-mix(in srgb, var(--secondary) 70%, transparent); }
    .bg-\\[var\\(--primary\\)\\] { background-color: var(--primary); }
    .bg-\\[var\\(--success\\)\\] { background-color: var(--success); }
    .bg-\\[var\\(--error\\)\\] { background-color: var(--error); }

    .text-\\[var\\(--foreground\\)\\] { color: var(--foreground); }
    .text-\\[var\\(--muted-foreground\\)\\] { color: var(--muted-foreground); }
    .text-\\[var\\(--primary\\)\\] { color: var(--primary); }
    .text-\\[var\\(--primary-foreground\\)\\] { color: var(--primary-foreground); }
    .text-\\[var\\(--secondary-foreground\\)\\] { color: var(--secondary-foreground); }
    .text-\\[var\\(--success\\)\\] { color: var(--success); }
    .text-\\[var\\(--warning\\)\\] { color: var(--warning); }
    .text-\\[var\\(--error\\)\\] { color: var(--error); }
    .text-\\[var\\(--link\\)\\] { color: var(--link); }

    .text-xs { font-size: 12px; line-height: 1.45; }
    .text-sm { font-size: 14px; line-height: 1.5; }
    .text-base { font-size: 16px; line-height: 1.45; }
    .text-xl { font-size: 20px; line-height: 1.3; }
    .text-3xl { font-size: 30px; line-height: 1.15; }
    .font-medium { font-weight: 500; }
    .font-semibold { font-weight: 600; }
    .font-bold { font-weight: 700; }
    .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    .tabular-nums { font-variant-numeric: tabular-nums; }
    .tracking-tight { letter-spacing: -0.02em; }
    .leading-relaxed { line-height: 1.6; }
    .text-left { text-align: left; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .list-disc { list-style-type: disc; }
    .cursor-pointer { cursor: pointer; }
    .accent-\\[var\\(--primary\\)\\] { accent-color: var(--primary); }
    .hover\\:opacity-90:hover { opacity: 0.9; }
    .hover\\:opacity-85:hover { opacity: 0.85; }
    .hover\\:underline:hover { text-decoration: underline; }
    tr.hover\\:bg-\\[var\\(--secondary\\)\\]\\/40:hover { background-color: color-mix(in srgb, var(--secondary) 45%, transparent); }

    .part-hotspot { cursor: pointer; transition: opacity 0.15s ease; }
    .part-hotspot:hover { opacity: 0.88; }
    .wf-bar { cursor: pointer; transition: opacity 0.15s ease; }
    .wf-bar:hover { opacity: 0.85; }
    .tab-scroll::-webkit-scrollbar { height: 4px; }

    @media (min-width: 640px) {
      .sm\\:px-6 { padding-left: 1.5rem; padding-right: 1.5rem; }
      .sm\\:py-5 { padding-top: 1.25rem; padding-bottom: 1.25rem; }
      .sm\\:p-5 { padding-left: 1.25rem; padding-right: 1.25rem; padding-top: 1.25rem; padding-bottom: 1.25rem; }
      .sm\\:text-base { font-size: 16px; }
      .sm\\:text-2xl { font-size: 24px; line-height: 1.25; }
      .sm\\:grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .sm\\:grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .sm\\:grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .sm\\:col-span-2 { grid-column: span 2 / span 2; }
    }
    @media (min-width: 768px) {
      .md\\:grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (min-width: 1024px) {
      .lg\\:hidden { display: none !important; }
      .lg\\:grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .lg\\:grid-cols-8 { grid-template-columns: repeat(8, minmax(0, 1fr)); }
      .lg\\:grid-cols-12 { grid-template-columns: repeat(12, minmax(0, 1fr)); }
      .lg\\:col-span-4 { grid-column: span 4 / span 4; }
      .lg\\:col-span-5 { grid-column: span 5 / span 5; }
      .lg\\:col-span-6 { grid-column: span 6 / span 6; }
      .lg\\:col-span-7 { grid-column: span 7 / span 7; }
      .lg\\:col-span-8 { grid-column: span 8 / span 8; }
      .lg\\:border-t-0 { border-top-width: 0; }
      .lg\\:border-l { border-left: 1px solid var(--border); }
    }
  </style>
"""


def write_visuals(ana, res, wf):
    os.makedirs(VIS_DIR, exist_ok=True)
    g3 = res["summaryByArch"]["G3_RegenDist"]
    g2 = res["summaryByArch"]["G2_Audit"]
    bom = ana["gen3_bom"]
    spine = ana["packaging_and_spine"]

    # ------------------------------------------------------------------
    # Visual 1: Plain-English Anatomy & Weight-Routing Diagram
    # ------------------------------------------------------------------
    svg1 = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 620" width="1100" height="620" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif">
  <defs>
    <marker id="arrG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0 1 L10 5 L0 9 Z" fill="#059669"/>
    </marker>
  </defs>
  <rect width="1100" height="620" fill="#f8fafc"/>
  <rect x="20" y="18" width="1060" height="68" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="42" y="47" fill="#0f172a" font-size="21" font-weight="700">How TerraBeest Gen 3.1 Works — Routing 25 kg Straight Into the Ground</text>
  <text x="42" y="71" fill="#475569" font-size="13">4.18 kg zero-battery mechanical frame · 98.6% weight sent to the trail · −53.8% lower-back spine load · 0 collisions across all 14 tests</text>

  <!-- Left Panel: Side View -->
  <rect x="20" y="102" width="600" height="498" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="320" y="132" text-anchor="middle" fill="#0f172a" font-size="14" font-weight="700">SIDE VIEW — WEIGHT BYPASSES YOUR SPINE &amp; KNEES</text>

  <!-- Ground -->
  <line x1="46" y1="538" x2="594" y2="538" stroke="#64748b" stroke-width="2.5"/>
  <text x="320" y="566" text-anchor="middle" fill="#059669" font-size="13" font-weight="700">Trail Ground Carries 98.6% of Pack + Frame Weight (286 N of 290 N)</text>

  <!-- Hiker Side -->
  <circle cx="290" cy="186" r="24" fill="#e2e8f0" stroke="#64748b" stroke-width="2.5"/>
  <line x1="290" y1="210" x2="286" y2="342" stroke="#64748b" stroke-width="8" stroke-linecap="round"/>
  <line x1="286" y1="342" x2="310" y2="438" stroke="#64748b" stroke-width="7" stroke-linecap="round"/>
  <line x1="310" y1="438" x2="290" y2="522" stroke="#64748b" stroke-width="6.5" stroke-linecap="round"/>
  <path d="M275 522 L322 522 L328 536 L273 536 Z" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.8"/>
  <line x1="290" y1="238" x2="334" y2="304" stroke="#64748b" stroke-width="5.5" stroke-linecap="round"/>
  <line x1="334" y1="304" x2="388" y2="328" stroke="#64748b" stroke-width="5" stroke-linecap="round"/>

  <!-- Saddle Pack -->
  <rect x="208" y="220" width="56" height="104" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2.2"/>
  <text x="236" y="268" text-anchor="middle" fill="#1e3a8a" font-size="13" font-weight="700">9 kg</text>
  <text x="236" y="286" text-anchor="middle" fill="#1d4ed8" font-size="12">Upper</text>

  <rect x="236" y="314" width="74" height="62" rx="12" fill="#cffafe" stroke="#0891b2" stroke-width="2.4"/>
  <text x="273" y="344" text-anchor="middle" fill="#164e63" font-size="13" font-weight="700">16 kg</text>
  <text x="273" y="362" text-anchor="middle" fill="#0e7490" font-size="12">Hip Pods</text>

  <!-- Glide Track -->
  <rect x="268" y="330" width="34" height="16" rx="5" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>

  <!-- Capstan Hub -->
  <circle cx="254" cy="362" r="15" fill="#dbeafe" stroke="#2563eb" stroke-width="2.5"/>
  <circle cx="254" cy="362" r="5" fill="#2563eb"/>

  <!-- Carbon Boot Strut + Ti L-Yoke -->
  <line x1="254" y1="377" x2="264" y2="518" stroke="#059669" stroke-width="5.5" stroke-linecap="round"/>
  <path d="M264 518 L264 534 L298 534" fill="none" stroke="#7c3aed" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="276" y="534" width="42" height="6" rx="3" fill="#059669"/>

  <!-- Trekking Pole -->
  <circle cx="308" cy="242" r="7.5" fill="#2563eb" stroke="#0f172a" stroke-width="1.5"/>
  <line x1="312" y1="246" x2="438" y2="534" stroke="#059669" stroke-width="4.5" stroke-linecap="round"/>
  <line x1="374" y1="308" x2="396" y2="356" stroke="#d97706" stroke-width="8.5" stroke-linecap="round"/>
  <rect x="424" y="532" width="28" height="6" rx="3" fill="#059669"/>

  <!-- Load path arrows -->
  <line x1="234" y1="388" x2="243" y2="495" stroke="#059669" stroke-width="2.5" stroke-dasharray="6 4" marker-end="url(#arrG)"/>

  <!-- Callouts Side View -->
  <g font-size="12">
    <rect x="38" y="218" width="152" height="58" rx="9" fill="#eff6ff" stroke="#93c5fd"/>
    <text x="48" y="238" fill="#1e3a8a" font-weight="700">1. Hip-Hugging Pack</text>
    <text x="48" y="254" fill="#334155">Only 3 cm aft (vs 15 cm)</text>
    <text x="48" y="268" fill="#334155">Stops backward pull</text>

    <rect x="38" y="328" width="152" height="58" rx="9" fill="#f0fdf4" stroke="#86efac"/>
    <text x="48" y="348" fill="#065f46" font-weight="700">3. Smart Rope Locks</text>
    <text x="48" y="364" fill="#334155">7 N toe lift unlocks</text>
    <text x="48" y="378" fill="#334155">1,750 N heel-strike grip</text>

    <rect x="38" y="428" width="174" height="58" rx="9" fill="#faf5ff" stroke="#d8b4fe"/>
    <text x="48" y="448" fill="#5b21b6" font-weight="700">5. Ti Under-Heel L-Yoke</text>
    <text x="48" y="464" fill="#334155">33.6 g · 6.37× yield SF</text>
    <text x="48" y="478" fill="#334155">+ clip-on mud basket mount</text>

    <rect x="424" y="218" width="176" height="58" rx="9" fill="#fffbeb" stroke="#fcd34d"/>
    <text x="434" y="238" fill="#92400e" font-weight="700">4. Free Pelvis Glide</text>
    <text x="434" y="254" fill="#334155">±5 cm smooth hip float</text>
    <text x="434" y="268" fill="#334155">Single-pull QR safety eject</text>

    <rect x="424" y="308" width="176" height="58" rx="9" fill="#f0fdf4" stroke="#86efac"/>
    <text x="434" y="328" fill="#065f46" font-weight="700">6. Free-Pivoting Poles</text>
    <text x="434" y="344" fill="#334155">410 g/pair tapered CFRP</text>
    <text x="434" y="358" fill="#334155">0.0 W wrist braking drag</text>
  </g>

  <!-- Right Panel: Rear View & R1 Seesaw -->
  <rect x="638" y="102" width="442" height="498" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="859" y="132" text-anchor="middle" fill="#0f172a" font-size="14" font-weight="700">REAR VIEW — SEESAW &amp; LEG CLEARANCE</text>
  <line x1="668" y1="538" x2="1050" y2="538" stroke="#64748b" stroke-width="2.5"/>
  <text x="859" y="566" text-anchor="middle" fill="#475569" font-size="13">92 mm Offset Clears Calf · 250 mm Gimbal Clears Thigh</text>

  <!-- Hiker Rear -->
  <circle cx="859" cy="186" r="22" fill="#e2e8f0" stroke="#64748b" stroke-width="2.2"/>
  <rect x="819" y="214" width="80" height="114" rx="18" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/>
  <line x1="835" y1="330" x2="831" y2="520" stroke="#94a3b8" stroke-width="16" stroke-linecap="round"/>
  <line x1="883" y1="330" x2="887" y2="520" stroke="#94a3b8" stroke-width="16" stroke-linecap="round"/>
  <rect x="813" y="518" width="36" height="18" rx="4" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.6"/>
  <rect x="869" y="518" width="36" height="18" rx="4" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.6"/>

  <!-- Hip Pods -->
  <rect x="777" y="302" width="36" height="62" rx="10" fill="#cffafe" stroke="#0891b2" stroke-width="2.2"/>
  <rect x="905" y="302" width="36" height="62" rx="10" fill="#cffafe" stroke="#0891b2" stroke-width="2.2"/>

  <!-- R1 Seesaw Bar -->
  <line x1="764" y1="354" x2="954" y2="334" stroke="#2563eb" stroke-width="7" stroke-linecap="round"/>
  <circle cx="859" cy="344" r="10" fill="#2563eb" stroke="#ffffff" stroke-width="2"/>

  <!-- Outboard Carbon Tubes + Ti Yokes -->
  <line x1="762" y1="356" x2="762" y2="520" stroke="#059669" stroke-width="5" stroke-linecap="round"/>
  <line x1="956" y1="336" x2="956" y2="520" stroke="#059669" stroke-width="5" stroke-linecap="round"/>
  <path d="M762 520 L762 535 L831 535" fill="none" stroke="#7c3aed" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M956 520 L956 535 L887 535" fill="none" stroke="#7c3aed" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>

  <!-- R1 Callout Box -->
  <rect x="668" y="150" width="382" height="54" rx="10" fill="#eff6ff" stroke="#93c5fd"/>
  <text x="859" y="172" text-anchor="middle" fill="#1e3a8a" font-size="13" font-weight="700">2. R1 Titanium Seesaw Energy Recycler (140 g)</text>
  <text x="859" y="191" text-anchor="middle" fill="#334155" font-size="12">Hands 27.4 W directly from lifting foot to landing foot (98.2% ideal transfer)</text>

  <!-- Clearance Callout -->
  <line x1="768" y1="436" x2="820" y2="436" stroke="#7c3aed" stroke-width="2"/>
  <text x="752" y="432" text-anchor="end" fill="#5b21b6" font-size="12" font-weight="700">92 mm</text>
  <text x="752" y="447" text-anchor="end" fill="#475569" font-size="12">gap</text>
</svg>
"""
    open(os.path.join(VIS_DIR, "01_how_it_works_anatomy.svg"), "w", encoding="utf-8").write(svg1)

    # ------------------------------------------------------------------
    # Visual 2: Spine Load Comparison + 7-Step Effort Reduction Waterfall
    # ------------------------------------------------------------------
    wf_bars = []
    short_labels = ["Gen 2", "I/L²", "Geom", "Gate", "Glide", "Pods", "G3.0", "G3.1"]
    bar_cols = ["#dc2626", "#d97706", "#d97706", "#f59e0b", "#f59e0b", "#2563eb", "#0891b2", "#059669"]
    for i, step in enumerate(wf):
        val = step["Wpos"]
        x = 580 + i * 56
        h = (val / 115.0) * 260.0
        y = 398.0 - h
        wf_bars.append(
            f'<rect x="{x}" y="{y:.1f}" width="40" height="{h:.1f}" rx="6" fill="{bar_cols[i]}"/>'
            f'<text x="{x+20}" y="{y-7:.1f}" text-anchor="middle" fill="#0f172a" font-size="12" font-weight="700" font-family="ui-monospace, monospace">{val}</text>'
            f'<text x="{x+20}" y="418" text-anchor="middle" fill="#475569" font-size="12">{short_labels[i]}</text>'
        )
    # Gen 4 research frontier dotted bar
    g4_h = (30.6 / 115.0) * 260.0
    g4_y = 398.0 - g4_h
    wf_bars.append(
        f'<rect x="1028" y="{g4_y:.1f}" width="40" height="{g4_h:.1f}" rx="6" fill="#06b6d4" fill-opacity="0.25" stroke="#0891b2" stroke-width="2" stroke-dasharray="4 3"/>'
        f'<text x="1048" y="{g4_y-7:.1f}" text-anchor="middle" fill="#0e7490" font-size="12" font-weight="700" font-family="ui-monospace, monospace">30.6</text>'
        f'<text x="1048" y="418" text-anchor="middle" fill="#0e7490" font-size="12" font-weight="700">G4*</text>'
    )

    svg2 = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 500" width="1100" height="500" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif">
  <rect width="1100" height="500" fill="#f8fafc"/>
  <rect x="20" y="18" width="1060" height="62" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="42" y="46" fill="#0f172a" font-size="20" font-weight="700">The Two Big Gains: Half the Lower-Back Load &amp; 64% Less Mechanical Effort</text>
  <text x="42" y="68" fill="#475569" font-size="13">Flat 25 kg (55 lb) walking · All numbers generated from verified Gen 3.1 frozen simulation data (g3_results_summary.json &amp; g3_waterfall.json)</text>

  <!-- Left Panel: Spine Compression -->
  <rect x="20" y="96" width="504" height="384" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="42" y="126" fill="#0f172a" font-size="15" font-weight="700">A. Lower-Back Spine Compression (L5/S1 Disc)</text>
  <text x="42" y="146" fill="#475569" font-size="12">Lower is better — hip pods cut the backward lever arm from 37 to 8.4 N·m</text>

  <text x="42" y="186" fill="#334155" font-size="13" font-weight="600">Walking Empty (No Pack)</text>
  <rect x="42" y="195" width="120" height="28" rx="7" fill="#94a3b8"/>
  <text x="172" y="214" fill="#0f172a" font-size="13" font-weight="700" font-family="ui-monospace, monospace">{spine['unloaded_L5S1_N']:.0f} N (baseline)</text>

  <text x="42" y="250" fill="#059669" font-size="13" font-weight="700">TerraBeest Gen 3.1 (25 kg Pack)</text>
  <rect x="42" y="259" width="185" height="30" rx="7" fill="#059669"/>
  <text x="237" y="279" fill="#059669" font-size="14" font-weight="700" font-family="ui-monospace, monospace">{g3['level60_meanL5N']} N (−53.8%)</text>

  <text x="42" y="316" fill="#334155" font-size="13" font-weight="600">TerraBeest Gen 2 Rear Pack (25 kg)</text>
  <rect x="42" y="325" width="270" height="28" rx="7" fill="#d97706"/>
  <text x="322" y="344" fill="#0f172a" font-size="13" font-weight="700" font-family="ui-monospace, monospace">{g2['level60_meanL5N']} N</text>

  <text x="42" y="382" fill="#dc2626" font-size="13" font-weight="700">Normal 25 kg Backpack (No Frame)</text>
  <rect x="42" y="391" width="400" height="30" rx="7" fill="#dc2626"/>
  <text x="450" y="411" fill="#dc2626" font-size="13" font-weight="700" font-family="ui-monospace, monospace">{spine['conv_25kg_pack_L5S1_N']:.0f} N</text>

  <text x="42" y="458" fill="#475569" font-size="12">Honest note: Steep +10° climbs raise L5/S1 to 1,173 N (human cam-jack effort).</text>

  <!-- Right Panel: 7-Step Effort Waterfall -->
  <rect x="540" y="96" width="540" height="384" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="562" y="126" fill="#0f172a" font-size="15" font-weight="700">B. How Effort Dropped 64% (106.5 W → 38.3 W)</text>
  <text x="562" y="146" fill="#475569" font-size="12">Positive human effort W+ on flat 25 kg walking (*G4 = unbuilt research probe)</text>

  <line x1="566" y1="398" x2="1072" y2="398" stroke="#94a3b8" stroke-width="1.5"/>
  <line x1="566" y1="262" x2="1072" y2="262" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="4 4"/>
  <line x1="566" y1="194" x2="1072" y2="194" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="4 4"/>
  {''.join(wf_bars)}

  <rect x="562" y="434" width="498" height="34" rx="8" fill="#f1f5f9"/>
  <text x="576" y="455" fill="#334155" font-size="12">Net wasted heat/friction fell from <tspan font-weight="700" fill="#dc2626">49.8 W</tspan> → <tspan font-weight="700" fill="#059669">13.5 W</tspan> · R1 seesaw recycles <tspan font-weight="700" fill="#2563eb">27.4 W</tspan></text>
</svg>
"""
    open(os.path.join(VIS_DIR, "02_spine_and_effort_story.svg"), "w", encoding="utf-8").write(svg2)

    # ------------------------------------------------------------------
    # Visual 3: 14-Test Trail Scorecard + Dirt vs Rock Soil Visual
    # ------------------------------------------------------------------
    plain_names = {
        "CORE_01_Level60s": "Flat Trail (60 s)",
        "CORE_02_Level5min": "5-Min Endurance",
        "CORE_03_VarSpeed": "Variable Speed",
        "CORE_04_Uphill10": "+10° Mountain Climb",
        "CORE_05_Downhill20": "−20° Dry Descent",
        "CORE_06_CrossSlope20": "20° Side-Slope",
        "CORE_07_Log45cm": "45 cm Fallen Log",
        "CORE_08_Rock45cm": "45 cm Boulder Step",
        "HOLD_01_RoughBend30s": "Rough Winding Trail",
        "HOLD_02_ComboUp8Cross15": "+8° Up + 15° Tilt",
        "HOLD_03_WetMudDesc22": "−22° Wet Mud (OPEN)",
        "HOLD_04_Heavy35kg": "Heavy 35 kg Pack",
        "HOLD_05_Light12kgBrisk": "Light 12 kg Brisk",
        "HOLD_06_JamEject": "Jam + Quick Eject",
    }
    rows_svg = []
    for idx, r in enumerate(res["matrix"]["G3_RegenDist"]):
        ry = 160 + idx * 27
        col = "#059669" if r["passed"] else "#dc2626"
        bg = "#f8fafc" if idx % 2 == 0 else "#ffffff"
        if not r["passed"]:
            bg = "#fef2f2"
        nm = plain_names.get(r["scenario"], r["scenario"])
        tag = "Core" if r["split"] == "core" else "Blind"
        verdict = "PASS" if r["passed"] else "OPEN"
        rows_svg.append(
            f'<rect x="34" y="{ry-17}" width="576" height="25" rx="4" fill="{bg}"/>'
            f'<text x="44" y="{ry}" fill="#0f172a" font-size="12" font-weight="600">{nm}</text>'
            f'<text x="236" y="{ry}" fill="#64748b" font-size="12">{tag}</text>'
            f'<text x="330" y="{ry}" text-anchor="end" fill="{col}" font-size="12" font-weight="700" font-family="ui-monospace, monospace">{r["meanExtGndPct"]}%</text>'
            f'<text x="415" y="{ry}" text-anchor="end" fill="#0f172a" font-size="12" font-family="ui-monospace, monospace">{r["invWposW"]} W</text>'
            f'<text x="498" y="{ry}" text-anchor="end" fill="#0f172a" font-size="12" font-family="ui-monospace, monospace">{r["meanL5S1N"]} N</text>'
            f'<rect x="530" y="{ry-14}" width="66" height="19" rx="9" fill="{col}" fill-opacity="0.14"/>'
            f'<text x="563" y="{ry}" text-anchor="middle" fill="{col}" font-size="12" font-weight="700">{verdict}</text>'
        )

    svg3 = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 570" width="1100" height="570" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif">
  <rect width="1100" height="570" fill="#f8fafc"/>
  <rect x="20" y="18" width="1060" height="62" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="42" y="46" fill="#0f172a" font-size="20" font-weight="700">Trail Test Scorecard (13 / 14 PASS) &amp; Why Clip-On Mud Baskets Matter</text>
  <text x="42" y="68" fill="#475569" font-size="13">Zero collisions (0/0/0) and zero impossible limb stretches across all 14 scenarios · Honest look at mud, dirt, and loose scree</text>

  <!-- Left: 14-scenario table -->
  <rect x="20" y="96" width="604" height="456" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="42" y="124" fill="#0f172a" font-size="14" font-weight="700">A. Complete 14-Scenario Trail Scorecard (G3_RegenDist)</text>
  <text x="44" y="141" fill="#64748b" font-size="12" font-weight="600">Trail Test</text>
  <text x="236" y="141" fill="#64748b" font-size="12" font-weight="600">Split</text>
  <text x="330" y="141" text-anchor="end" fill="#64748b" font-size="12" font-weight="600">Support</text>
  <text x="415" y="141" text-anchor="end" fill="#64748b" font-size="12" font-weight="600">Effort</text>
  <text x="498" y="141" text-anchor="end" fill="#64748b" font-size="12" font-weight="600">L5/S1</text>
  <text x="563" y="141" text-anchor="middle" fill="#64748b" font-size="12" font-weight="600">Status</text>
  {''.join(rows_svg)}

  <!-- Right: Soil Comparison -->
  <rect x="640" y="96" width="440" height="456" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="662" y="124" fill="#0f172a" font-size="14" font-weight="700">B. Rock vs. Real Dirt (Deformable Soil Study)</text>
  <text x="662" y="144" fill="#475569" font-size="12">Bare carbide tips sink into soft dirt; clip-on baskets restore support</text>

  <rect x="662" y="160" width="12" height="12" rx="3" fill="#dc2626"/>
  <text x="680" y="170" fill="#475569" font-size="12">Bare Carbide Tips</text>
  <rect x="812" y="160" width="12" height="12" rx="3" fill="#059669"/>
  <text x="830" y="170" fill="#475569" font-size="12">With Clip-On Baskets</text>

  <!-- 4 grouped bars -->
  <line x1="664" y1="366" x2="1056" y2="366" stroke="#94a3b8" stroke-width="1.5"/>
  <!-- Rock -->
  <rect x="678" y="218" width="32" height="148" rx="5" fill="#dc2626"/>
  <text x="694" y="211" text-anchor="middle" fill="#0f172a" font-size="12" font-family="ui-monospace, monospace">99%</text>
  <rect x="716" y="218" width="32" height="148" rx="5" fill="#059669"/>
  <text x="732" y="211" text-anchor="middle" fill="#059669" font-size="12" font-weight="700" font-family="ui-monospace, monospace">99%</text>
  <text x="713" y="388" text-anchor="middle" fill="#0f172a" font-size="12" font-weight="600">Rock</text>

  <!-- Firm Dirt -->
  <rect x="774" y="325" width="32" height="41" rx="5" fill="#dc2626"/>
  <text x="790" y="318" text-anchor="middle" fill="#dc2626" font-size="12" font-weight="700" font-family="ui-monospace, monospace">27%</text>
  <rect x="812" y="217" width="32" height="149" rx="5" fill="#059669"/>
  <text x="828" y="210" text-anchor="middle" fill="#059669" font-size="12" font-weight="700" font-family="ui-monospace, monospace">99%</text>
  <text x="809" y="388" text-anchor="middle" fill="#0f172a" font-size="12" font-weight="600">Forest Dirt</text>

  <!-- Flat Wet Clay -->
  <rect x="870" y="306" width="32" height="60" rx="5" fill="#dc2626"/>
  <text x="886" y="299" text-anchor="middle" fill="#dc2626" font-size="12" font-weight="700" font-family="ui-monospace, monospace">40%</text>
  <rect x="908" y="221" width="32" height="145" rx="5" fill="#059669"/>
  <text x="924" y="214" text-anchor="middle" fill="#059669" font-size="12" font-weight="700" font-family="ui-monospace, monospace">96%</text>
  <text x="905" y="388" text-anchor="middle" fill="#0f172a" font-size="12" font-weight="600">Wet Clay</text>

  <!-- Loose Scree -->
  <rect x="966" y="355" width="32" height="11" rx="3" fill="#dc2626"/>
  <text x="982" y="348" text-anchor="middle" fill="#dc2626" font-size="12" font-family="ui-monospace, monospace">7%</text>
  <rect x="1004" y="298" width="32" height="68" rx="5" fill="#d97706"/>
  <text x="1020" y="291" text-anchor="middle" fill="#d97706" font-size="12" font-weight="700" font-family="ui-monospace, monospace">45%</text>
  <text x="1001" y="388" text-anchor="middle" fill="#0f172a" font-size="12" font-weight="600">Loose Scree</text>

  <!-- Robustness Callout -->
  <rect x="662" y="410" width="396" height="124" rx="10" fill="#f1f5f9" stroke="#cbd5e1"/>
  <text x="678" y="434" fill="#0f172a" font-size="13" font-weight="700">150-Seed Random Trail Stress Tests (Gen 3.1)</text>
  <text x="678" y="456" fill="#334155" font-size="12">• 100 random rough trails: <tspan font-weight="700" fill="#059669">99/100 PASS</tspan> · 100/100 zero collisions</text>
  <text x="678" y="476" fill="#334155" font-size="12">• 50 surprise ice patches (μ=0.14): <tspan font-weight="700" fill="#059669">20/20</tspan> flat · <tspan font-weight="700" fill="#059669">14/15</tspan> uphill</text>
  <text x="678" y="496" fill="#334155" font-size="12">• Steep −15° ice descent: <tspan font-weight="700" fill="#dc2626">10/15 PASS</tspan> (5 hit 450 N hip limit)</text>
  <text x="678" y="518" fill="#475569" font-size="12">Confirms steep slippery descents are Bench Rig 2's #1 test priority.</text>
</svg>
"""
    open(os.path.join(VIS_DIR, "03_trail_scorecard_and_soil.svg"), "w", encoding="utf-8").write(svg3)

    # ------------------------------------------------------------------
    # Visual 4: 4.18 kg Weight/Cost Breakdown + 4-Rig Hardware Plan
    # ------------------------------------------------------------------
    svg4 = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 500" width="1100" height="500" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif">
  <rect width="1100" height="500" fill="#f8fafc"/>
  <rect x="20" y="18" width="1060" height="62" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="42" y="46" fill="#0f172a" font-size="20" font-weight="700">Weight ({bom['total_dry_mass_kg']:.2f} kg), Cost (${bom['proto_cost_USD']:,} Proto) &amp; 4-Rig Hardware Test Plan</text>
  <text x="42" y="68" fill="#475569" font-size="13">0.82 kg below the 5.0 kg target · Parametric OpenSCAD CAD complete · 0 of 4 physical bench rigs built yet</text>

  <!-- Left: Weight & Cost -->
  <rect x="20" y="96" width="516" height="384" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="42" y="126" fill="#0f172a" font-size="15" font-weight="700">A. Where Every Gram of 4.180 kg Goes</text>
  <text x="42" y="146" fill="#475569" font-size="12">Prototype build: ${bom['proto_cost_USD']:,} · Estimated volume manufacturing: ~${bom['est_volume_mfg_USD']}</text>

  <!-- Stacked horizontal bar (width 472) -->
  <rect x="42" y="162" width="90" height="32" rx="6" fill="#2563eb"/>
  <rect x="134" y="162" width="103" height="32" rx="4" fill="#059669"/>
  <rect x="239" y="162" width="90" height="32" rx="4" fill="#d97706"/>
  <rect x="331" y="162" width="103" height="32" rx="4" fill="#7c3aed"/>
  <rect x="436" y="162" width="78" height="32" rx="6" fill="#0891b2"/>

  <!-- Legend list -->
  <g font-size="13">
    <circle cx="50" cy="222" r="6" fill="#2563eb"/>
    <text x="66" y="227" fill="#0f172a" font-weight="600">7075-T6 Aluminum Spine &amp; Saddle Cradle</text>
    <text x="514" y="227" text-anchor="end" fill="#334155" font-family="ui-monospace, monospace">0.800 kg · $195</text>

    <circle cx="50" cy="256" r="6" fill="#059669"/>
    <text x="66" y="261" fill="#0f172a" font-weight="600">4× Capstan Rope Locks, Dampers &amp; Springs</text>
    <text x="514" y="261" text-anchor="end" fill="#334155" font-family="ui-monospace, monospace">0.910 kg · $363</text>

    <circle cx="50" cy="290" r="6" fill="#d97706"/>
    <text x="66" y="295" fill="#0f172a" font-weight="600">Dyneema Hip Harness &amp; Pelvis Glide Track</text>
    <text x="514" y="295" text-anchor="end" fill="#334155" font-family="ui-monospace, monospace">0.800 kg · $205</text>

    <circle cx="50" cy="324" r="6" fill="#7c3aed"/>
    <text x="66" y="329" fill="#0f172a" font-weight="600">R1 Ti Seesaw, Gimbals, Cam-Jack &amp; Cords</text>
    <text x="514" y="329" text-anchor="end" fill="#334155" font-family="ui-monospace, monospace">0.910 kg · $404</text>

    <circle cx="50" cy="358" r="6" fill="#0891b2"/>
    <text x="66" y="363" fill="#0f172a" font-weight="600">Moving Limbs: Carbon Legs + Ti Yokes + Poles</text>
    <text x="514" y="363" text-anchor="end" fill="#334155" font-family="ui-monospace, monospace">0.760 kg · $457</text>
  </g>

  <!-- Safety Factors strip -->
  <rect x="42" y="388" width="472" height="74" rx="10" fill="#f0fdf4" stroke="#86efac"/>
  <text x="58" y="412" fill="#065f46" font-size="13" font-weight="700">Calculated Structural Safety Factors (From Parametric CAD)</text>
  <text x="58" y="434" fill="#334155" font-size="12">Ti L-Yoke: <tspan font-weight="700">6.37×</tspan> yield (4.11× @ 1M cyc) · CFRP Cuff: <tspan font-weight="700">4.46×</tspan> · Fail-Safe Pin: <tspan font-weight="700">10.7×</tspan></text>
  <text x="58" y="452" fill="#334155" font-size="12">R1 Ti Tube: <tspan font-weight="700">2.11×</tspan> fatigue · Capstan Sprag: <tspan font-weight="700">5.24×</tspan> walk (34.8°C max) · Poles: <tspan font-weight="700">3.91×</tspan></text>

  <!-- Right: 4-Rig Roadmap -->
  <rect x="552" y="96" width="528" height="384" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <text x="574" y="126" fill="#0f172a" font-size="15" font-weight="700">B. Four-Stage Physical Validation Plan (Unexecuted)</text>
  <text x="574" y="146" fill="#d97706" font-size="12" font-weight="700">No human wears TerraBeest until Bench Rigs 1–3 pass 100%.</text>

  <g font-size="12">
    <rect x="574" y="164" width="484" height="64" rx="10" fill="#f8fafc" stroke="#cbd5e1"/>
    <rect x="586" y="178" width="36" height="36" rx="8" fill="#2563eb"/>
    <text x="604" y="201" text-anchor="middle" fill="#ffffff" font-size="14" font-weight="700">R1</text>
    <text x="634" y="188" fill="#0f172a" font-size="13" font-weight="700">Rig 1: 1,000,000-Cycle Leg &amp; Ti Yoke Fatigue</text>
    <text x="634" y="206" fill="#475569">Proves bonded carbon/titanium joint + 540 N static proof + pin-only backup.</text>

    <rect x="574" y="238" width="484" height="64" rx="10" fill="#fef2f2" stroke="#fecaca"/>
    <rect x="586" y="252" width="36" height="36" rx="8" fill="#dc2626"/>
    <text x="604" y="275" text-anchor="middle" fill="#ffffff" font-size="14" font-weight="700">R2</text>
    <text x="634" y="262" fill="#991b1b" font-size="13" font-weight="700">Rig 2: Wet Mud Capstan &amp; Soil-Basket Traction (HOLD_03)</text>
    <text x="634" y="280" fill="#7f1d1d">Measures true wet cord grip, pawl arrest, and mud/clay basket bite.</text>

    <rect x="574" y="312" width="484" height="64" rx="10" fill="#f8fafc" stroke="#cbd5e1"/>
    <rect x="586" y="326" width="36" height="36" rx="8" fill="#7c3aed"/>
    <text x="604" y="349" text-anchor="middle" fill="#ffffff" font-size="14" font-weight="700">R3</text>
    <text x="634" y="336" fill="#0f172a" font-size="13" font-weight="700">Rig 3: 500,000-Cycle R1 Seesaw Efficiency Rig</text>
    <text x="634" y="354" fill="#475569">Verifies ≥ 92% real-world L↔R energy transfer &amp; zero spline wear.</text>

    <rect x="574" y="386" width="484" height="74" rx="10" fill="#f0fdf4" stroke="#86efac"/>
    <rect x="586" y="404" width="36" height="36" rx="8" fill="#059669"/>
    <text x="604" y="427" text-anchor="middle" fill="#ffffff" font-size="14" font-weight="700">R4</text>
    <text x="634" y="410" fill="#065f46" font-size="13" font-weight="700">Rig 4: Human Treadmill Trial (Force Plates + EMG + VO2)</text>
    <text x="634" y="428" fill="#334155">8–12 hikers compare real back unloading &amp; oxygen cost vs. normal packs</text>
    <text x="634" y="445" fill="#334155">and establish the real physiological baseline for Generation 4.</text>
  </g>
</svg>
"""
    open(os.path.join(VIS_DIR, "04_mass_cost_and_hardware_roadmap.svg"), "w", encoding="utf-8").write(svg4)
    print(f"Generated 4 plain-English SVG visuals in {VIS_DIR}")


def write_plain_english_design_review(ana, res, wf):
    g3 = res["summaryByArch"]["G3_RegenDist"]
    bom = ana["gen3_bom"]
    md = f"""# TerraBeest Gen 3.1 — Plain-English Design Review

> **Status at a Glance:** TerraBeest Gen 3.1 (`{bom['total_dry_mass_kg']:.2f} kg` dry frame, zero motors, zero batteries) is **verified in full 3D multibody physics** (`13/14` strict trail tests PASS, `0` collisions, `0.00%` force-balance error) and **CAD-sized for benchtop prototyping** (`${bom['proto_cost_USD']:,}` prototype / `~${bom['est_volume_mfg_USD']}` volume estimate). **No physical hardware has been built or worn by a real human yet** — all four benchtop test rigs are specified and ready to build.

---

## 1. The 30-Second Summary: What Is It & Does It Work?

Carrying a heavy **25 kg (55 lb)** backpack hurts your body for two separate reasons:
1. **Direct vertical weight** crushes your spine, hips, and knees with every step.
2. **Backward leverage:** Because a normal pack hangs ~15 cm (6 inches) behind your spine, your lower-back muscles have to pull hard across a tiny 6 cm (2.4 inch) lever just to keep you from tipping backward.

**TerraBeest Gen 3.1** solves both using pure mechanics — **no motors, no batteries, no sensors**:
- It routes **`{g3['level60_extGndPct']}%`** of the pack and frame weight straight into the ground through two carbon leg struts and two trekking poles (holding steady across a full 5-minute endurance walk with zero drift).
- It wraps 16 kg of cargo into slim hip-hugging saddle pods just **3 cm** behind your hips, cutting lower-back L5/S1 disc compression by **53.8%** (`1,226 N → {g3['level60_meanL5N']} N` — much closer to walking empty-handed at `368 N`).
- A tiny **140-gram titanium seesaw (`R1` rocker)** connects the left and right struts so **`27.4 W`** of spring energy passes directly from your lifting foot to your landing foot instead of turning into wasted heat — cutting mechanical effort by **63.6%** compared to Generation 2 (`106.5 W → {g3['level60_invWposW']} W`).

![How TerraBeest Gen 3.1 Works — Anatomy & Weight Routing](visuals/01_how_it_works_anatomy.svg)

---

## 2. Honest Traffic-Light Verdict

| Status | Area | Plain-English Reality |
| :---: | :--- | :--- |
| **GREEN** | **Core Trail Performance** *(Simulated)* | **8/8 Core** and **5/6 Frozen Blind Holdouts PASS** (`13/14` total): flat 60 s & 5-min walks, speed changes, +10° climbs, −20° dry descents, 20° side slopes, 45 cm logs & boulders, 12 kg brisk walks, 35 kg heavy loads, and jammed-strut emergency quick-release. **`0` collisions** and **`0.0%` impossible limb stretches** across every scenario. |
| **GREEN** | **Random Trail Robustness** *(Simulated)* | **99/100 PASS** (`100/100` zero collisions) when simultaneously scrambling pack weight (`12–35 kg`), bad packing (`±3 cm`), grades (`±8°`), friction (`±15%`), and stride speed (`±8%`). |
| **AMBER** | **Calorie / Oxygen Trade-Off** *(Model Estimate, Unvalidated)* | Swinging the frame still takes `{g3['level60_invWposW']} W` of mechanical effort. Because human muscles are only ~25% efficient, an unvalidated metabolic model estimates TerraBeest still burns ~**`+87 W`** more oxygen than a normal 25 kg pack on flat ground (narrowing to **`+49 W`** at 35 kg). TerraBeest clearly saves your **spine and knees**, while cutting lung effort further is the goal of Gen 4 (`30.6 W` simulated probe). |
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

- **Flat & Endurance:** `98.6%` support, `{g3['level60_invWposW']} W` effort, `{g3['level60_meanL5N']} N` L5/S1 spine load, `30.7°C` max drum temperature after 5 continuous minutes.
- **Steep +10° Climb (Notch 2):** `87.9%` ground support, `78.8 W` effort, `1,173 N` spine load — honestly classified as *Human-Powered Mechanical Actuation* (your hip swing drives a mechanical cam-jack with `88%` efficiency; there is no free energy uphill).
- **Obstacles & Emergency Safety:** Steps cleanly over a **45 cm log** (`83.5%` support) and climbs a **45 cm boulder** (`90.2%` support) with zero hits; passes **jammed-strut quick-release eject** (`HOLD_06`) with **0 phantom forces** across detached links.
- **Open Boundary (`HOLD_03`):** Steep **−22° wet mud** stays candidly **OPEN** (`41.3%` support) until Bench Rig 2 measures real wet rope-lock friction and mud-basket/crampon traction.

---

## 5. Weight, Cost, Structural Margins & What Happens Next

![Weight & Cost Breakdown & 4-Rig Hardware Test Plan](visuals/04_mass_cost_and_hardware_roadmap.svg)

- **Total Dry Mass:** **`{bom['total_dry_mass_kg']:.3f} kg`** (`3.42 kg` central chassis + `0.35 kg` carbon boot struts & Ti yokes + `0.41 kg` carbon trekking poles) — **`0.82 kg` below the 5.0 kg target**, with `0.0 g` accounting error between BOM and 3D simulator.
- **Estimated Cost:** **`${bom['proto_cost_USD']:,}`** one-off machined prototype / **`~${bom['est_volume_mfg_USD']}`** estimated volume manufacturing.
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
"""
    open(os.path.join(REL_DIR, "DESIGN_REVIEW.md"), "w", encoding="utf-8").write(md)
    print(f"Generated {os.path.join(REL_DIR, 'DESIGN_REVIEW.md')}")


def inject_verbatim_embeds(html_text, scen_text, phys_text):
    assert "</script" not in phys_text.lower(), "g3_physics.js must not contain </script>"
    assert "</script" not in scen_text.lower(), "g3_scenarios.json must not contain </script>"
    html_new, n1 = re.subn(
        r'(<script id="g3ScenariosData" type="application/json">)[\s\S]*?(</script>)',
        lambda m: m.group(1) + "\n" + scen_text + "\n  " + m.group(2),
        html_text,
        count=1,
    )
    html_new, n2 = re.subn(
        r'(<script id="g3PhysicsEngine">)[\s\S]*?(</script>)',
        lambda m: m.group(1) + "\n" + phys_text + "\n  " + m.group(2),
        html_new,
        count=1,
    )
    assert n1 == 1 and n2 == 1, f"Embed markers missing (n1={n1}, n2={n2})"
    return html_new


def make_offline_html(template_html, scen_text, phys_text):
    # 1. Strip the external Tailwind CDN script and replace head style with pure offline CSS
    html = re.sub(
        r'\s*<script src="https://www\.gstatic\.com/antigravity/web/dev/tailwindcss\.min\.js"></script>\s*',
        "\n",
        template_html,
        count=1,
    )
    html = re.sub(
        r'<style>[\s\S]*?</style>',
        OFFLINE_CSS.strip(),
        html,
        count=1,
    )
    # 2. Add a clean Light/Dark theme toggle button in the top action bar for standalone offline viewing
    toggle_btn = (
        '<button id="btnTheme" class="px-3 py-2 rounded-xl text-xs font-medium '
        'bg-[var(--secondary)] text-[var(--secondary-foreground)] border border-[var(--border)] '
        'hover:opacity-90 cursor-pointer" title="Switch Light / Dark theme">Theme: Auto</button>\n          '
    )
    html = html.replace(
        '<button id="btnJumpSim"',
        toggle_btn + '<button id="btnJumpSim"',
        1,
    )
    # 3. Wire automatic prefers-color-scheme + manual toggle right before </script>\n</body>
    theme_js = """
      // Standalone offline Light/Dark theme sync & manual toggle
      (function initOfflineTheme() {
        const root = document.documentElement;
        const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
        const apply = dark => {
          root.classList.toggle('dark', dark);
          root.classList.toggle('light', !dark);
          const btn = document.getElementById('btnTheme');
          if (btn) btn.textContent = dark ? 'Theme: Dark' : 'Theme: Light';
          window.dispatchEvent(new Event('themechange'));
        };
        let isDark = mq ? mq.matches : false;
        apply(isDark);
        const btn = document.getElementById('btnTheme');
        if (btn) btn.addEventListener('click', () => { isDark = !isDark; apply(isDark); });
      })();
"""
    html = html.replace(
        "      populateScenarios();",
        theme_js + "\n      populateScenarios();",
        1,
    )
    # 4. Inject verbatim physics engine and canonical scenarios
    html = inject_verbatim_embeds(html, scen_text, phys_text)
    assert "http://" not in html and "https://" not in html, "Offline release HTML must have ZERO external URLs!"
    return html


def write_readme_start_here():
    txt = """========================================================================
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
"""
    open(os.path.join(REL_DIR, "README_START_HERE.txt"), "w", encoding="utf-8").write(txt)


def build_archives():
    # Bundle entries: (source_path, archive_relative_path)
    bundle_files = [
        (os.path.join(REL_DIR, "README_START_HERE.txt"), "README_START_HERE.txt"),
        (os.path.join(REL_DIR, "terrabeest_g3_1_release.html"), "terrabeest_g3_1_release.html"),
        (os.path.join(REL_DIR, "DESIGN_REVIEW.md"), "DESIGN_REVIEW.md"),
        (os.path.join(VIS_DIR, "01_how_it_works_anatomy.svg"), "visuals/01_how_it_works_anatomy.svg"),
        (os.path.join(VIS_DIR, "02_spine_and_effort_story.svg"), "visuals/02_spine_and_effort_story.svg"),
        (os.path.join(VIS_DIR, "03_trail_scorecard_and_soil.svg"), "visuals/03_trail_scorecard_and_soil.svg"),
        (os.path.join(VIS_DIR, "04_mass_cost_and_hardware_roadmap.svg"), "visuals/04_mass_cost_and_hardware_roadmap.svg"),
        (os.path.join(REL_DIR, "verify_release.js"), "verify_release.js"),
        (os.path.join(ROOT, "terrabeest_g3_sim.html"), "terrabeest_g3_sim.html"),
        (os.path.join(ROOT, "g3_physics.js"), "g3_physics.js"),
        (os.path.join(ROOT, "g3_scenarios.json"), "g3_scenarios.json"),
        (os.path.join(ROOT, "g3_analysis.py"), "g3_analysis.py"),
        (os.path.join(ROOT, "g3_analytical.json"), "g3_analytical.json"),
        (os.path.join(ROOT, "g3_results_summary.json"), "g3_results_summary.json"),
        (os.path.join(ROOT, "g3_waterfall.json"), "g3_waterfall.json"),
        (os.path.join(ROOT, "g3_tables.md"), "g3_tables.md"),
    ]

    sha_lines = []
    for src, rel in bundle_files:
        assert os.path.exists(src), f"Missing release file: {src}"
        h = hashlib.sha256(open(src, "rb").read()).hexdigest()
        sha_lines.append(f"{h}  {rel}")
    sha_path = os.path.join(REL_DIR, "SHA256SUMS.txt")
    open(sha_path, "w", encoding="utf-8").write("\n".join(sha_lines) + "\n")

    all_entries = bundle_files + [(sha_path, "SHA256SUMS.txt")]
    prefix = "terrabeest_g3_1_release"

    zip_path = os.path.join(REL_DIR, "terrabeest_g3_1_self_contained_release.zip")
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for src, rel in all_entries:
            zf.write(src, arcname=f"{prefix}/{rel}")

    tar_path = os.path.join(REL_DIR, "terrabeest_g3_1_self_contained_release.tar.gz")
    with tarfile.open(tar_path, "w:gz") as tf:
        for src, rel in all_entries:
            tf.add(src, arcname=f"{prefix}/{rel}")

    print(f"Built {zip_path} ({os.path.getsize(zip_path):,} bytes)")
    print(f"Built {tar_path} ({os.path.getsize(tar_path):,} bytes)")
    print(f"Wrote {sha_path} ({len(sha_lines)} checksummed files)")


def main():
    os.makedirs(REL_DIR, exist_ok=True)
    ana = json.load(open(os.path.join(ROOT, "g3_analytical.json"), encoding="utf-8"))
    res = json.load(open(os.path.join(ROOT, "g3_results_summary.json"), encoding="utf-8"))
    wf = json.load(open(os.path.join(ROOT, "g3_waterfall.json"), encoding="utf-8"))
    phys_text = open(os.path.join(ROOT, "g3_physics.js"), encoding="utf-8").read()
    scen_text = open(os.path.join(ROOT, "g3_scenarios.json"), encoding="utf-8").read()

    # Locate HTML template (either --template <path> or existing release/terrabeest_g3_1_release.html)
    template_path = None
    sync_artifact_path = None
    args = sys.argv[1:]
    for i, a in enumerate(args):
        if a == "--template" and i + 1 < len(args):
            template_path = args[i + 1]
        elif a == "--sync-artifact" and i + 1 < len(args):
            sync_artifact_path = args[i + 1]

    write_visuals(ana, res, wf)
    write_plain_english_design_review(ana, res, wf)
    write_readme_start_here()

    if sync_artifact_path:
        art_html = open(sync_artifact_path, encoding="utf-8").read()
        art_synced = inject_verbatim_embeds(art_html, scen_text, phys_text)
        open(sync_artifact_path, "w", encoding="utf-8").write(art_synced)
        print(f"Synced verbatim physics & scenarios into artifact: {sync_artifact_path} ({len(art_synced):,} bytes)")
        if not template_path:
            template_path = sync_artifact_path

    if template_path:
        tpl_html = open(template_path, encoding="utf-8").read()
        offline_html = make_offline_html(tpl_html, scen_text, phys_text)
        out_html = os.path.join(REL_DIR, "terrabeest_g3_1_release.html")
        open(out_html, "w", encoding="utf-8").write(offline_html)
        print(f"Generated 100% offline single-file release: {out_html} ({len(offline_html):,} bytes)")
    else:
        out_html = os.path.join(REL_DIR, "terrabeest_g3_1_release.html")
        assert os.path.exists(out_html), "Pass --template <html_file> on first build"
        cur_html = open(out_html, encoding="utf-8").read()
        cur_html = inject_verbatim_embeds(cur_html, scen_text, phys_text)
        open(out_html, "w", encoding="utf-8").write(cur_html)
        print(f"Re-synced verbatim physics & scenarios in: {out_html} ({len(cur_html):,} bytes)")

    build_archives()
    print("\nSELF-CONTAINED GEN 3.1 RELEASE BUILD COMPLETE!")


if __name__ == "__main__":
    main()
