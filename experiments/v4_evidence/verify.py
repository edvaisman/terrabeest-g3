"""Check the v4 feasibility archive, or compare a fresh replay with its nine outputs."""

import csv
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"


def check(ok, message):
    if not ok:
        raise SystemExit(f"FAIL {message}")


def batches(path):
    return [json.loads(line) for line in path.read_text().splitlines()]


def verify_table():
    source = {}
    comparisons = json.loads((DATA / "comparison.json").read_text())["rows"]
    for rows, designs in [(comparisons, ("baseline", "dual", "8a", "8b")),
                          (batches(DATA / "geometry.ndjson"), ("stock", "split"))]:
        check(len(rows) == len({r["id"] for r in rows}) == 14, "scenario count")
        for row in rows:
            for design in designs:
                source[design, row["id"]] = row[design]

    with (DATA / "trail-tests.csv").open(newline="") as table:
        for entry in csv.DictReader(table):
            key = (entry.pop("design"), entry["scenario"])
            expected = source.pop(key, None)
            check(expected is not None, f"duplicate or unexpected {key}")
            for field, actual in entry.items():
                value = expected[field]
                if field == "fails":
                    value = " | ".join(value)
                elif field == "passed":
                    value = str(value).lower()
                elif isinstance(value, (int, float)):
                    actual = float(actual)
                check(actual == value, f"{key} {field} {actual!r} != {value!r}")
    check(not source, f"missing rows {list(source)}")
    print("PASS all 84 design and scenario pairs match their source summaries")


def verify_trials():
    trials = batches(DATA / "pilots.ndjson")
    check(sorted(r["mode"] for r in trials) == ["baseline", "dual", "pilot"], "pilot modes")
    ids = [r["id"] for r in trials[0]["rows"]]
    check(len(set(ids)) == 169, "trial IDs")
    groups = {"mc_uncertainty": 100, "mc_slip_patch": 50, "soil": 19}
    for trial in trials:
        rows = trial["rows"]
        check([r["id"] for r in rows] == ids, "unpaired trials")
        check(Counter(r["group"] for r in rows) == groups, "trial counts")
        for group, field in [("mc_uncertainty", "roughPass"), ("mc_slip_patch", "slipPass")]:
            count = sum(r["passed"] for r in rows if r["group"] == group)
            check(count == trial[field], f"{trial['mode']} {field}")
    print("PASS 507 pilot simulations with paired IDs and matching pass counts")


if __name__ == "__main__":
    check(len(sys.argv) <= 2, "usage: python3 verify.py [replay-directory]")
    for line in (ROOT / "SHA256SUMS").read_text().splitlines():
        digest, name = line.split()
        archive = ROOT / name
        check(hashlib.sha256(archive.read_bytes()).hexdigest() == digest, name)
        if len(sys.argv) == 2 and archive.suffix != ".csv":
            replay = Path(sys.argv[1]) / archive.name
            check(replay.read_bytes() == archive.read_bytes(), f"replay differs in {name}")
    print("PASS archive checksums" + (" and replay bytes" if len(sys.argv) == 2 else ""))
    verify_table()
    verify_trials()
