#!/usr/bin/env python3
"""Reduce annotated, calibrated Rig 2 waveforms without changing the inputs."""

import argparse
import csv
import hashlib
import io
import json
import math
from pathlib import Path


COLUMNS = {
    "tip": ("t_s", "fx_n", "fy_n", "fz_n", "vx_mps", "vy_mps", "vz_mps"),
    "fixed_capstan": ("t_s", "high_n", "tail_n", "cable_speed_mps"),
    "assembled_release": (
        "t_s", "high_n", "tail_n", "high_mps", "tail_mps", "shaft_nm", "shaft_radps",
    ),
}


def number(value, label):
    if isinstance(value, bool):
        raise ValueError(f"{label} must be a finite number.")
    try:
        result = float(value)
    except (TypeError, ValueError, OverflowError) as error:
        raise ValueError(f"{label} must be a finite number.") from error
    if not math.isfinite(result):
        raise ValueError(f"{label} must be a finite number.")
    return result


def read_waveform(raw, columns):
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
    header = reader.fieldnames or []
    if len(header) != len(set(header)):
        raise ValueError("Waveform has duplicate column names.")
    missing = set(columns) - set(header)
    if missing:
        raise ValueError(f"Missing waveform columns {', '.join(sorted(missing))}.")
    rows = []
    for row in reader:
        if None in row or any(value is None for value in row.values()):
            raise ValueError(f"CSV line {reader.line_num} does not match its header.")
        values = {key: number(row[key], f"CSV line {reader.line_num}, {key}") for key in columns}
        if rows and values["t_s"] <= rows[-1]["t_s"]:
            raise ValueError(f"Sample times must increase strictly at CSV line {reader.line_num}.")
        rows.append(values)
    if len(rows) < 2:
        raise ValueError("Waveform needs at least two samples.")
    return rows


def vector(values, label):
    if not isinstance(values, list) or len(values) != 3:
        raise ValueError(f"{label} must contain three components.")
    components = [number(value, label) for value in values]
    if not math.isclose(math.hypot(*components), 1.0, abs_tol=1e-6):
        raise ValueError(f"{label} must be a unit vector.")
    return components


def dot(a, b):
    return math.fsum(x * y for x, y in zip(a, b))


def intervals(times):
    return [(i, stop - start) for i, (start, stop) in enumerate(zip(times, times[1:]))]


def integral(values, spans):
    return math.fsum(0.5 * (values[i] + values[i + 1]) * dt for i, dt in spans)


def ratio_summary(numerator, denominator, times, floor):
    usable = [n >= 0.0 and d >= floor for n, d in zip(numerator, denominator)]
    spans = [(i, dt) for i, dt in intervals(times) if usable[i] and usable[i + 1]]
    impulse = integral(denominator, spans)
    return {
        "usable_samples": sum(usable),
        "usable_duration_s": math.fsum(dt for _, dt in spans),
        "peak_ratio": max((n / d for n, d, valid in zip(numerator, denominator, usable) if valid), default=None),
        "ratio_of_integrals": integral(numerator, spans) / impulse if impulse > 0 else None,
    }


def tip_metrics(rows, times, config, complete):
    normal, travel, floor = config
    fn, ft, opposing, speed = [], [], [], []
    for row in rows:
        force = [row[key] for key in ("fx_n", "fy_n", "fz_n")]
        velocity = [row[key] for key in ("vx_mps", "vy_mps", "vz_mps")]
        load = dot(force, normal)
        tangent = [f - load * n for f, n in zip(force, normal)]
        fn.append(load)
        ft.append(math.hypot(*tangent))
        opposing.append(-dot(tangent, travel))
        speed.append(dot(velocity, travel))
    spans = intervals(times)
    result = {
        "peak_normal_n": max(fn),
        "peak_tangent_n": max(ft),
        "travel_m": integral(speed, spans),
        "traction": None,
        "opposing_ratio_of_integrals": None,
    }
    if complete:
        result["traction"] = ratio_summary(ft, fn, times, floor)
        loaded = [(i, dt) for i, dt in spans if fn[i] >= floor and fn[i + 1] >= floor]
        normal_impulse = integral(fn, loaded)
        if normal_impulse > 0:
            result["opposing_ratio_of_integrals"] = integral(opposing, loaded) / normal_impulse
    return result


def capstan_metrics(rows, times, config, complete):
    beta, wraps, floor = config
    high = [row["high_n"] for row in rows]
    tail = [row["tail_n"] for row in rows]
    speed = [row["cable_speed_mps"] for row in rows]
    spans = intervals(times)
    result = {
        "peak_high_n": max(high),
        "min_tail_n": min(tail),
        "peak_tail_n": max(tail),
        "cable_travel_m": integral(speed, spans),
        "gain": None,
        "gain_at_peak_high": None,
        "ideal_mu_from_integrated_gain": None,
    }
    if complete:
        gain = ratio_summary(high, tail, times, floor)
        result["gain"] = gain
        peak_index = high.index(result["peak_high_n"])
        if high[peak_index] >= 0 and tail[peak_index] >= floor:
            result["gain_at_peak_high"] = high[peak_index] / tail[peak_index]
        average = gain["ratio_of_integrals"]
        if average is not None and average >= 1:
            result["ideal_mu_from_integrated_gain"] = math.sin(math.radians(beta / 2)) * math.log(average) / (2 * math.pi * wraps)
    return result


def release_metrics(rows, times, _config, complete):
    channels = [("high_n", "high_mps"), ("tail_n", "tail_mps"), ("shaft_nm", "shaft_radps")]
    spans = intervals(times)
    work = [integral([row[force] * row[velocity] for row in rows], spans) for force, velocity in channels]
    return {
        "peak_high_n": max(row["high_n"] for row in rows),
        "peak_tail_n": max(row["tail_n"] for row in rows),
        "peak_abs_shaft_nm": max(abs(row["shaft_nm"]) for row in rows),
        "high_side_work_j": work[0],
        "tail_side_work_j": work[1],
        "shaft_work_j": work[2],
        "net_window_input_work_j": math.fsum(work),
        "complete_window": complete,
    }


def configure(metadata, kind):
    if kind == "assembled_release":
        return release_metrics, None
    floor = number(metadata.get("min_denominator_n"), "min_denominator_n")
    if floor <= 0:
        raise ValueError("min_denominator_n must be positive.")
    if kind == "tip":
        normal = vector(metadata.get("normal"), "normal")
        travel = vector(metadata.get("travel_direction"), "travel_direction")
        if abs(dot(normal, travel)) > 1e-6:
            raise ValueError("travel_direction must be tangent to the surface.")
        return tip_metrics, (normal, travel, floor)
    beta = number(metadata.get("groove_angle_deg"), "groove_angle_deg")
    wraps = number(metadata.get("wraps"), "wraps")
    if not 0 < beta < 180 or wraps <= 0:
        raise ValueError("Use a groove angle between 0 and 180 degrees and a positive wrap count.")
    return capstan_metrics, (beta, wraps, floor)


def reduce_windows(rows, windows, metric, config):
    seen = set()
    for window in windows:
        if not isinstance(window, dict) or not isinstance(window.get("id"), str) or not window["id"].strip():
            raise ValueError("Each window needs a nonempty id.")
        label = window["id"]
        if label in seen:
            raise ValueError(f"Duplicate window id {label!r}.")
        seen.add(label)
        begin = number(window.get("start_s"), f"{label}.start_s")
        end = number(window.get("end_s"), f"{label}.end_s")
        if not rows[0]["t_s"] <= begin < end <= rows[-1]["t_s"]:
            raise ValueError(f"Window {label!r} must lie inside the recording and have positive duration.")
        status = window.get("status", "complete")
        if status not in ("complete", "censored", "invalid"):
            raise ValueError(f"Unknown status for window {label!r}.")
        reason = window.get("reason")
        if status != "complete" and (not isinstance(reason, str) or not reason.strip()):
            raise ValueError(f"Window {label!r} needs a censoring or validity reason.")
        samples = [row for row in rows if begin <= row["t_s"] <= end]
        times = [row["t_s"] for row in samples]
        if len(times) < 2 and status == "complete":
            raise ValueError(f"Window {label!r} needs at least two samples.")
        yield {
            "annotation": window,
            "status": status,
            "samples": len(samples),
            "sampled_start_s": times[0] if times else None,
            "sampled_end_s": times[-1] if times else None,
            "max_sample_interval_s": max((dt for _, dt in intervals(times)), default=None),
            "metrics": metric(samples, times, config, status == "complete") if samples and status != "invalid" else None,
        }


def reduce_run(metadata_raw, waveform_raw):
    metadata = json.loads(metadata_raw)
    if not isinstance(metadata, dict) or type(metadata.get("schema_version")) is not int or metadata["schema_version"] != 1:
        raise ValueError("Run metadata needs schema_version 1.")
    kind = metadata.get("kind")
    if not isinstance(kind, str) or kind not in COLUMNS:
        raise ValueError("Run kind must be tip, fixed_capstan or assembled_release.")
    run_id = metadata.get("run_id")
    if not isinstance(run_id, str) or not run_id.strip():
        raise ValueError("Run metadata needs a nonempty run_id.")
    windows = metadata.get("windows")
    if not isinstance(windows, list) or not windows:
        raise ValueError("Run metadata needs a nonempty windows list.")
    metric, config = configure(metadata, kind)
    rows = read_waveform(waveform_raw, COLUMNS[kind])
    return {
        "schema_version": 1,
        "input_sha256": {
            "metadata": hashlib.sha256(metadata_raw).hexdigest(),
            "waveform": hashlib.sha256(waveform_raw).hexdigest(),
            "reducer": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        },
        "run": metadata,
        "windows": list(reduce_windows(rows, windows, metric, config)),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("metadata", type=Path, help="Run metadata JSON with annotated windows")
    parser.add_argument("waveform", type=Path, help="Calibrated SI waveform CSV")
    args = parser.parse_args()
    try:
        result = reduce_run(args.metadata.read_bytes(), args.waveform.read_bytes())
        print(json.dumps(result, indent=2, allow_nan=False))
    except (OSError, ValueError, OverflowError, csv.Error) as error:
        parser.exit(1, f"Wet-contact reduction failed. {error}\n")


if __name__ == "__main__":
    main()
