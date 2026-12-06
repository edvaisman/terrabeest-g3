#!/usr/bin/env python3
"""
TerraBeest Generation 3 — Deterministic Build, Table Regeneration & Package Verifier.

Running `python3 build_g3_package.py` executes the entire reproducible pipeline:
1. Runs independent Python analytical & ODE verification (g3_analysis.py -> g3_analytical.json)
2. Runs the full Node.js benchmark, 5-min endurance, holdout, convergence & sensitivity suite
   (g3_runner.js -> g3_results_summary.json, g3_results_raw.json)
3. Syncs verbatim g3_physics.js and g3_scenarios.json into terrabeest_g3_sim.html
4. Runs test_browser_cli_consistency.js asserting < 1e-9 discrepancy between browser HTML and CLI
5. Deterministically regenerates every quantitative Markdown table (g3_tables.md) directly from JSON
6. Creates downloadable archive terrabeest_g3_package.tar.gz containing all required files.
"""

import json
import os
import re
import subprocess
import sys
import tarfile

DIR = os.path.dirname(os.path.abspath(__file__))


def run_cmd(cmd):
    print(f"\n>>> Running: {' '.join(cmd)}")
    r = subprocess.run(cmd, cwd=DIR, check=True)
    return r


def sync_html_embeds():
    html_path = os.path.join(DIR, "terrabeest_g3_sim.html")
    if not os.path.exists(html_path):
        print("WARN: terrabeest_g3_sim.html not yet present; skipping embed sync.")
        return False
    html = open(html_path, "r", encoding="utf-8").read()
    phys = open(os.path.join(DIR, "g3_physics.js"), "r", encoding="utf-8").read()
    scen = open(os.path.join(DIR, "g3_scenarios.json"), "r", encoding="utf-8").read()

    assert "</script" not in phys.lower(), "g3_physics.js must not contain </script>"
    assert "</script" not in scen.lower(), "g3_scenarios.json must not contain </script>"

    html_new, n1 = re.subn(
        r'(<script id="g3ScenariosData" type="application/json">)[\s\S]*?(</script>)',
        lambda m: m.group(1) + "\n" + scen + "\n  " + m.group(2),
        html,
        count=1,
    )
    html_new, n2 = re.subn(
        r'(<script id="g3PhysicsEngine">)[\s\S]*?(</script>)',
        lambda m: m.group(1) + "\n" + phys + "\n  " + m.group(2),
        html_new,
        count=1,
    )
    assert n1 == 1 and n2 == 1, f"Embed markers missing in terrabeest_g3_sim.html (n1={n1}, n2={n2})"
    open(html_path, "w", encoding="utf-8").write(html_new)
    print(f"Synced verbatim g3_physics.js ({len(phys)} B) & g3_scenarios.json ({len(scen)} B) into terrabeest_g3_sim.html.")
    return True


def generate_markdown_tables():
    res = json.load(open(os.path.join(DIR, "g3_results_summary.json")))
    ana = json.load(open(os.path.join(DIR, "g3_analytical.json")))
    lines = ["# TerraBeest Generation 3 — Deterministically Generated Verification Tables", ""]

    lines.append("## Table 1: 6-Architecture Summary Scorecard (All 14 Scenarios)")
    lines.append("| Architecture | Dry Mass | Core Pass | Hold Pass | Lvl60 Ext Gnd % | Lvl60 $W^+$ | Lvl60 $W^-$ | Lvl60 Mean L5/S1 | Total Coll | Max $E_{\\text{err}}$ | Max FBal |")
    lines.append("| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |")
    for a, s in res["summaryByArch"].items():
        lines.append(
            f"| `{a}` | `{s['dryMassKg']:.2f} kg` | `{s['corePass']}/{s['coreTot']}` | `{s['holdPass']}/{s['holdTot']}` | "
            f"`{s['level60_extGndPct']}%` | `{s['level60_invWposW']} W` | `{s['level60_invWnegW']} W` | `{s['level60_meanL5N']} N` | "
            f"`{s['totalCollisions']}` | `{s['maxEerrPct']}%` | `{s['maxForceBalPct']}%` |"
        )
    lines.append("")

    lines.append("## Table 2: Selected Gen 3 (`G3_RegenDist`) Complete 14-Scenario Telemetry")
    lines.append("| Scenario | Split | Tier | Ext Gnd % | Int Strut % | Inv $W^+$ / $W^-$ (Net) | Mean L5/S1 | Pk HipZ | Pk Lumbar | Reach Viol | Max Gap (H/B) | Coll (O/L/P) | Max T | $E_{\\text{err}}$ | FBal | Verdict |")
    lines.append("| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |")
    for r in res["matrix"]["G3_RegenDist"]:
        v = "**PASS**" if r["passed"] else f"**FAIL** ({', '.join(r['fails'])})"
        lines.append(
            f"| `{r['scenario']}` | {r['split']} | {r['tier']} | `{r['meanExtGndPct']}%` | `{r['meanIntStrutPct']}%` | "
            f"`{r['invWposW']} / {r['invWnegW']} ({r['netWorkW']}) W` | `{r['meanL5S1N']} N` | `{r['pkHipZ']} N` | `{r['pkLumbarNm']} N·m` | "
            f"`{r['reachViolPct']}%` | `{r['maxHandGapCm']}/{r['maxBootGapCm']} cm` | `{r['collObs']}/{r['collHuman']}/{r['collArmPod']}` | "
            f"`{r['maxTempC']}°C` | `{r['maxEerrPct']}%` | `{r['maxForceBalPct']}%` | {v} |"
        )
    lines.append("")

    lines.append("## Table 3: 4-Level Timestep Convergence (`G3_RegenDist`)")
    lines.append("| `dt` (ms) | Level Ext Gnd | Level $W^+$ | Level $E_{\\text{err}}$ | Level FBal | Up+10° Ext Gnd | Up+10° $W^+$ | Up+10° $E_{\\text{err}}$ |")
    lines.append("| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |")
    for c in res["convergence"]:
        lines.append(
            f"| `{c['dt_ms']}` | `{c['level_extGnd']}%` | `{c['level_Wpos']} W` | `{c['level_Eerr']}%` | `{c['level_Fbal']}%` | "
            f"`{c['up10_extGnd']}%` | `{c['up10_Wpos']} W` | `{c['up10_Eerr']}%` |"
        )
    lines.append("")

    lines.append("## Table 4: Parameter Sensitivity Sweep (`G3_RegenDist`, 15 s Level)")
    lines.append("| Perturbation Case | Ext Gnd % | Inv $W^+$ | Inv $W^-$ | Mean L5/S1 | Pk Lumbar | Reach Viol | Collisions | $E_{\\text{err}}$ |")
    lines.append("| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |")
    for s in res["sensitivity"]:
        lines.append(
            f"| {s['case']} | `{s['extGndPct']}%` | `{s['invWposW']} W` | `{s['invWnegW']} W` | `{s['meanL5N']} N` | "
            f"`{s['pkLumbarNm']} N·m` | `{s['reachViolPct']}%` | `{s['collTot']}` | `{s['EerrPct']}%` |"
        )
    lines.append("")

    lines.append("## Table 5: Gen 3 Bill of Materials (`g3_analytical.json`)")
    lines.append("| Subsystem | Part Specification | Qty | Mass (kg) | Proto Cost (USD) |")
    lines.append("| :--- | :--- | :---: | :---: | :---: |")
    for it in ana["gen3_bom"]["items"]:
        lines.append(f"| {it['subsystem']} | {it['part']} | {it['qty']} | `{it['mass_kg']:.3f}` | `${it['proto_USD']}` |")
    lines.append(f"| **TOTAL** | Central `{ana['gen3_bom']['central_chassis_kg']} kg` · Boots `{ana['gen3_bom']['distal_boot_pair_kg']} kg` · Poles `{ana['gen3_bom']['distal_pole_pair_kg']} kg` | — | **`{ana['gen3_bom']['total_dry_mass_kg']:.3f} kg`** | **`${ana['gen3_bom']['proto_cost_USD']}`** (Vol est. `${ana['gen3_bom']['est_volume_mfg_USD']}`) |")

    out_md = os.path.join(DIR, "g3_tables.md")
    open(out_md, "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print(f"Deterministically regenerated {out_md} ({len(lines)} lines).")


def get_package_files():
    return [
        ("README_REPRODUCE.md", "Docs", "Reproducible build & verification guide"),
        ("g3_physics.js", "Core Engine", "3D Multibody Newton-Euler + 75 kg Coupled Dynamic Human + 92 mm Ti L-Yoke + R1 Rocker Physics Engine (UMD Node/Browser)"),
        ("g3_scenarios.json", "Core Engine", "Canonical machine-readable 8 Core Strict Benchmarks + 6 Blind Holdouts + 3-Tier Thresholds"),
        ("g3_runner.js", "Verification Engine", "Automated 6-Arch x 14-Scenario Benchmark, 5-Min Endurance, 4-Level Convergence & 8-Case Sensitivity Runner"),
        ("g3_waterfall.js", "Verification Engine", "Reproducible 6-Step Cumulative Level-Walking Energy-Reduction Waterfall Engine"),
        ("g3_analysis.py", "Analytical Engine", "Independent Python First-Principles Structural Stress (Ti L-Yoke + CFRP), L5/S1 Spine, R0/R1/R2 2-Strut ODE & 4.48 kg BOM Engine"),
        ("test_browser_cli_consistency.js", "Verification Engine", "Automated Browser HTML vs. CLI Node VM Bit-for-Bit Consistency Test (asserts < 1e-9, verified 0.00e+0)"),
        ("build_g3_package.py", "Build Pipeline", "Deterministic one-command build, HTML embed sync, table generator & archive packager"),
        ("terrabeest_g3_sim.html", "Interactive App", "Standalone Interactive 3D Biomechanical Simulator HTML (verbatim embedded g3_physics.js & g3_scenarios.json)"),
        ("terrabeest_g3_schematic.svg", "Deliverable", "Four-Panel Generation 3 Technical Blueprint, R1 Rocker, Energy Waterfall & L5/S1 Comparison SVG"),
        ("terrabeest_g3_dossier.md", "Deliverable", "Complete 10-Section TerraBeest Generation 3 Engineering Dossier & Candid 8-Question Verdict"),
        ("g3_tables.md", "Frozen Data", "Deterministically regenerated Markdown verification tables from JSON"),
        ("g3_analytical.json", "Frozen Data", "Independent Python analytical, structural stress, ODE & BOM verification outputs"),
        ("g3_results_summary.json", "Frozen Data", "Frozen canonical 6-architecture x 14-scenario, convergence & sensitivity metrics"),
        ("g3_results_raw.json", "Frozen Data", "Frozen 5 Hz time-series telemetry traces across scenarios"),
        ("g3_waterfall.json", "Frozen Data", "Frozen 6-step cumulative level-walking energy reduction waterfall dataset"),
    ]


def write_manifest_and_archives():
    import base64
    import hashlib
    import zipfile

    entries = get_package_files()
    manifest_lines = []
    meta_list = []
    for fname, cat, desc in entries:
        p = os.path.join(DIR, fname)
        assert os.path.exists(p), f"Required package file missing: {fname}"
        raw = open(p, "rb").read()
        sha = hashlib.sha256(raw).hexdigest()
        lines = raw.count(b"\n") + (1 if raw and not raw.endswith(b"\n") else 0)
        manifest_lines.append(f"{sha}  {fname}")
        meta_list.append({
            "name": fname,
            "arcname": f"terrabeest_g3/{fname}",
            "category": cat,
            "description": desc,
            "bytes": len(raw),
            "lines": lines,
            "sha256": sha,
        })

    manifest_path = os.path.join(DIR, "MANIFEST_SHA256.txt")
    manifest_txt = "\n".join(manifest_lines) + "\n"
    open(manifest_path, "w", encoding="utf-8").write(manifest_txt)
    m_raw = manifest_txt.encode("utf-8")
    m_sha = hashlib.sha256(m_raw).hexdigest()
    meta_list.append({
        "name": "MANIFEST_SHA256.txt",
        "arcname": "terrabeest_g3/MANIFEST_SHA256.txt",
        "category": "Verification",
        "description": "SHA-256 cryptographic checksums for `sha256sum -c MANIFEST_SHA256.txt`",
        "bytes": len(m_raw),
        "lines": len(manifest_lines),
        "sha256": m_sha,
    })

    all_names = [e[0] for e in entries] + ["MANIFEST_SHA256.txt"]

    tar_path = os.path.join(DIR, "terrabeest_g3_package.tar.gz")
    with tarfile.open(tar_path, "w:gz") as tf:
        for f in all_names:
            tf.add(os.path.join(DIR, f), arcname=os.path.join("terrabeest_g3", f))
    tar_bytes = open(tar_path, "rb").read()
    tar_sha = hashlib.sha256(tar_bytes).hexdigest()
    print(f"Created reproducible TAR.GZ: {tar_path} ({len(tar_bytes):,} bytes, sha256={tar_sha[:12]}...)")

    zip_path = os.path.join(DIR, "terrabeest_g3_v3_complete.zip")
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for f in all_names:
            zf.write(os.path.join(DIR, f), arcname=f"terrabeest_g3/{f}")
    zip_bytes = open(zip_path, "rb").read()
    zip_sha = hashlib.sha256(zip_bytes).hexdigest()
    print(f"Created reproducible ZIP:    {zip_path} ({len(zip_bytes):,} bytes, sha256={zip_sha[:12]}...)")

    return {
        "zip_path": zip_path,
        "zip_b64": base64.b64encode(zip_bytes).decode("ascii"),
        "zip_bytes": len(zip_bytes),
        "zip_sha256": zip_sha,
        "tar_path": tar_path,
        "tar_b64": base64.b64encode(tar_bytes).decode("ascii"),
        "tar_bytes": len(tar_bytes),
        "tar_sha256": tar_sha,
        "total_uncompressed_bytes": sum(x["bytes"] for x in meta_list),
        "files": meta_list,
    }


def sync_standalone_bundle_html(bundle_path, pkg_info):
    if not os.path.exists(bundle_path):
        print(f"WARN: {bundle_path} not present; skipping standalone bundle embed.")
        return False
    html = open(bundle_path, "r", encoding="utf-8").read()
    meta_json = json.dumps({
        "version": "3.0.0",
        "packageName": "terrabeest_g3_v3_complete",
        "zipBytes": pkg_info["zip_bytes"],
        "zipSha256": pkg_info["zip_sha256"],
        "tarBytes": pkg_info["tar_bytes"],
        "tarSha256": pkg_info["tar_sha256"],
        "totalUncompressedBytes": pkg_info["total_uncompressed_bytes"],
        "fileCount": len(pkg_info["files"]),
        "files": pkg_info["files"],
    }, indent=2)
    html, n1 = re.subn(
        r'(<script id="g3BundleMeta" type="application/json">)[\s\S]*?(</script>)',
        lambda m: m.group(1) + "\n" + meta_json + "\n  " + m.group(2),
        html,
        count=1,
    )
    html, n2 = re.subn(
        r'(<script id="g3ZipPayload" type="text/plain">)[\s\S]*?(</script>)',
        lambda m: m.group(1) + pkg_info["zip_b64"] + m.group(2),
        html,
        count=1,
    )
    html, n3 = re.subn(
        r'(<script id="g3TarPayload" type="text/plain">)[\s\S]*?(</script>)',
        lambda m: m.group(1) + pkg_info["tar_b64"] + m.group(2),
        html,
        count=1,
    )
    assert n1 == 1 and n2 == 1 and n3 == 1, f"Bundle markers missing (n1={n1}, n2={n2}, n3={n3})"
    open(bundle_path, "w", encoding="utf-8").write(html)
    print(f"Synced complete standalone bundle HTML: {bundle_path} ({len(html):,} bytes)")
    return True


def main():
    skip_sim = "--skip-sim" in sys.argv
    run_cmd(["python3", "g3_analysis.py"])
    if not skip_sim:
        run_cmd(["node", "g3_runner.js"])
        run_cmd(["node", "g3_waterfall.js"])
    if sync_html_embeds():
        run_cmd(["node", "test_browser_cli_consistency.js"])
    generate_markdown_tables()
    pkg_info = write_manifest_and_archives()
    sync_standalone_bundle_html(os.path.join(DIR, "terrabeest_g3_standalone_bundle.html"), pkg_info)
    print("\nALL GENERATION 3 REPRODUCTION & CONSISTENCY CHECKS COMPLETE!")


if __name__ == "__main__":
    main()
