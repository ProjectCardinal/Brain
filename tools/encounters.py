"""Developer-only spawn odds and observed near-misses. No server or database access."""
import argparse
import json
from fractions import Fraction
from pathlib import Path


def probabilities(config, floor, difficulty):
    tables = config["tables"]
    if type(floor) is not int or not 1 <= floor <= 100 or not difficulty:
        raise ValueError("Select floor 1–100 and a difficulty")
    if not isinstance(tables, dict) or not 1 <= len(tables) <= 128:
        raise ValueError("Expected 1–128 tables")
    memo, visiting = {}, set()

    def visit(name):
        if name in memo:
            return memo[name]
        if name in visiting:
            raise ValueError("Spawn cycle at " + name)
        visiting.add(name)
        rows = tables.get(name)
        if not isinstance(rows, list) or not 1 <= len(rows) <= 256:
            raise ValueError("Missing or oversized table " + name)
        outcomes, total = {}, 0
        for row in rows:
            if not isinstance(row, dict) or set(row) - {"mob", "table", "weight", "floors", "difficulty"}:
                raise ValueError("Unknown field in " + name)
            lo, hi = row.get("floors", [1, 100])
            w = row.get("weight")
            if (type(w) is not int or not 1 <= w <= 1_000_000 or
                    type(lo) is not int or type(hi) is not int or not 1 <= lo <= hi <= 100 or
                    ("mob" in row) == ("table" in row) or
                    not isinstance(row.get("mob", row.get("table")), str) or
                    not row.get("mob", row.get("table")) or
                    not isinstance(row.get("difficulty", difficulty), str)):
                raise ValueError("Invalid entry in " + name)
            if not lo <= floor <= hi or row.get("difficulty", difficulty) != difficulty:
                continue
            total += w
            children = visit(row["table"]) if "table" in row else {row["mob"]: Fraction(1)}
            for mob, share in children.items():
                outcomes[mob] = outcomes.get(mob, 0) + w * share
        if not total:
            raise ValueError("No eligible spawn in " + name)
        visiting.remove(name)
        memo[name] = {mob: share / total for mob, share in outcomes.items()}
        return memo[name]

    return visit(config["root"])


def near_misses(tape):
    """Two consecutive incoming hits on distinct ticks. Use a fresh HP sample after each."""
    recording = tape.get("recording", tape)
    if tape.get("lostEvents"):
        raise ValueError("Missing actions prevent consecutive-hit analysis")
    if recording["version"] != 1 or recording["hz"] != 20:
        raise ValueError("Unsupported recording")
    tracks = [{p["t"]: p for p in track} for track in recording["tracks"]]
    hits = [[] for _ in tracks]
    for event in recording["actions"]:
        kind = event["kind"]
        if kind not in {"hit", "damage", "defeat", "respawn"}:
            continue
        actor = event["target"] if kind == "hit" else event["actor"]
        if type(actor) is not int or not 0 <= actor < len(tracks):
            raise ValueError("Invalid subject")
        hits[actor].append((event["t"], kind))
    for player, events in enumerate(hits):
        previous = None
        for i, (tick, kind) in enumerate(events):
            sample = tracks[player].get(tick + 1)
            repeated = ((i and events[i-1][0] == tick) or
                        (i+1 < len(events) and events[i+1][0] == tick))
            if (kind in {"defeat", "respawn"} or repeated or not sample or
                    tick < tape.get("flagTick", 0) or not 0 < 20 * sample["hp"] < sample["max"]):
                previous = None
                continue
            if previous is not None and previous < tick:
                yield {"subject": player, "hits": [previous, tick], "seek": tick + 1,
                       "hp": sample["hp"], "max": sample["max"]}
            previous = tick


def load(file):
    if file.stat().st_size > 8 * 1024 * 1024:
        raise ValueError("Input exceeds 8 MiB")
    return json.loads(file.read_bytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="task", required=True)
    odds = modes.add_parser("odds")
    odds.add_argument("file", type=Path)
    odds.add_argument("floor", type=int)
    odds.add_argument("difficulty")
    search = modes.add_parser("near-miss")
    search.add_argument("archive", type=Path)
    args = parser.parse_args()
    errors = (KeyError, ValueError, TypeError, OSError, AttributeError, RecursionError)
    if args.task == "odds":
        try:
            odds = probabilities(load(args.file), args.floor, args.difficulty)
            print(json.dumps({name: {"fraction": str(p), "percent": round(float(100*p), 5)}
                              for name, p in sorted(odds.items())}, indent=2))
        except errors as err:
            parser.error(str(err))
    else:
        if not args.archive.is_dir():
            parser.error("Expected a local directory of JSON recordings")
        for file in sorted(args.archive.glob("*.json")):
            if file.is_symlink() or not file.is_file():
                continue
            try:
                for hit in near_misses(load(file)):
                    print(json.dumps({"file": file.name, **hit}))
            except errors:
                print(json.dumps({"skipped": file.name, "reason": "invalid or incomplete tape"}))


if __name__ == "__main__":
    main()
