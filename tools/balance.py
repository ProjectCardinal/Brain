"""Offline balance lab. Accept only curated, anonymized, bounded local JSON snapshots."""
import argparse
import json
import statistics
from collections import Counter, defaultdict
from pathlib import Path


def check(ok, reason="invalid row"):
    if not ok:
        raise ValueError(reason)


def count(v, low=0, high=10**12):
    check(type(v) is int and low <= v <= high, "integer out of range")
    return v


def label(s):
    check(isinstance(s, str) and s and len(s) <= 80, "expected short label")
    return s


def rows(a):
    check(isinstance(a, list) and 1 <= len(a) <= 100000, "expected nonempty array")
    return a


def rate(n, d):
    return round(n / d, 6) if d else None


def outcome(wins):
    return {"n": len(wins), "wins": sum(wins), "completion": rate(sum(wins), len(wins))}


def economy(data):
    # Fees paid to NPCs leave circulation. Unaffordable repairs are deferred outside the model.
    def run(fee):
        balance = count(data["starting"])
        result = []
        for income, other, demand in rows(data["months"]):
            balance += count(income) - count(other)
            check(balance >= 0, "other expenses exceed modeled circulation")
            paid = min(count(demand), balance // fee) if fee else count(demand)
            balance -= paid * fee
            result.append({"circulation": balance, "removed": paid*fee, "unfunded": demand-paid})
        return result
    return {k: run(count(data[k])) for k in ("current", "proposed")}


def drops(data):
    limit = count(data["attempts"], 1)
    n = missing = censored = 0
    for attempts, first in rows(data["eligible"]):
        attempts = count(attempts)
        if first is not None:
            count(first, 1, attempts)
        if first is not None and first <= limit:
            n += 1
        elif attempts >= limit:
            n += 1
            missing += 1
        else:
            censored += 1
    return {"observed": n, "without": missing, "fraction": rate(missing, n), "insufficientHistory": censored}


def builds(data):
    public = {label(x) for x in rows(data["publicSkills"])}
    combos = Counter()
    for won, skills in rows(data["runs"]):
        check(isinstance(skills, list))
        if count(won, 0, 1):
            combo = tuple(sorted({label(s) for s in skills} & public))
            if combo:
                combos[combo] += 1
    return [{"skills": k, "wins": v} for k, v in sorted(combos.items(), key=lambda p: (-p[1], p[0]))]


def cohorts(data):
    groups = defaultdict(list)
    for group, win in rows(data):
        check(group in ("first", "guide", "returning"))
        groups[group].append(count(win, 0, 1))
    return {k: outcome(v) for k, v in groups.items()}


def ranks(data):
    # Weighted scoring is isolated from live rewards. Legacy snapshots may
    # still include externally computed scores for side-by-side comparison.
    if isinstance(data, dict):
        weights = data["weights"]
        check(isinstance(weights, dict) and 1 <= len(weights) <= 32)
        for name, value in weights.items():
            label(name)
            count(value, 0, 10**6)
        check(any(weights.values()))
        proposed_rows = []
        for alias, current, metrics in rows(data["competitors"]):
            check(isinstance(metrics, dict) and metrics.keys() == weights.keys())
            proposed = sum(weight * count(metrics[name]) for name, weight in weights.items())
            proposed_rows.append([alias, current, count(proposed)])
        data = proposed_rows
    scores = {}
    for alias, current, proposed in rows(data):
        check(label(alias) not in scores, "duplicate competitor")
        scores[alias] = (count(current), count(proposed))
    def standings(i):
        ordered = sorted({s[i] for s in scores.values()}, reverse=True)
        sizes = Counter(s[i] for s in scores.values())
        rank, result = 1, {}
        for score in ordered:
            result[score] = rank
            rank += sizes[score]
        return result
    baseline, shadow = standings(0), standings(1)
    return [{"alias": alias, "current": baseline[a], "proposed": shadow[b], "placesGained": baseline[a]-shadow[b]}
            for alias, (a, b) in sorted(scores.items(), key=lambda p: (-p[1][1], p[0]))]


def earnings(data):
    totals = defaultdict(lambda: [0, 0])
    for job, minutes, gross, expenses in rows(data["observations"]):
        t = totals[label(job)]
        t[0] += count(minutes, 1)
        t[1] += count(gross) - count(expenses)
    projected = {k: count(data["minutes"], 1)*net/time for k, (time, net) in totals.items()}
    best = max(projected.values())
    return {k: {"expectedNet": round(v, 2), "foregone": round(best-v, 2)} for k, v in projected.items()}


def solo(data):
    graph = data["paths"]
    check(isinstance(graph, dict) and 1 <= len(graph) <= 512)
    guild = set(data["guildOnly"])
    required = set(rows(data["required"]))
    check(guild | required <= graph.keys())
    for name, choices in graph.items():
        label(name)
        for deps in rows(choices):
            check(isinstance(deps, list) and set(deps) <= graph.keys(), "unknown prerequisite")
    def available(blocked):
        done = set()
        while True:
            more = {k for k, choices in graph.items() if k not in done and k not in blocked
                    and any(all(p in done for p in deps) for deps in choices)}
            if not more:
                return done
            done.update(more)
    all_access = available(set())
    return {"guildLocked": sorted((required & all_access) - available(guild)),
            "unreachableEvenWithGuild": sorted(required-all_access)}


def market(data):
    base = count(data["price"], 1)
    demand = count(data["dailyDemand"], 1)
    stock = count(data["stock"])
    elasticity = count(data["elasticityPercent"], 25, 1000)/100
    days = []
    for supply in rows(data["supply"]):
        stock += count(supply)
        # Inverse constant-elasticity demand curve, with a baseline price floor.
        price = base * max(1, demand/stock)**(1/elasticity) if stock else None
        sold = min(stock, demand)
        stock -= sold
        days.append({"price": round(price, 2) if price else None, "sold": sold, "closingStock": stock})
    return days


def abandonment(data):
    duration = count(data["inactivityDays"], 1)
    threshold = count(data["alertPercent"], 1, 100)
    report = {}
    for step, eligible in data["steps"].items():
        left = advanced = 0
        for progressed, idle in rows(eligible):
            advanced += count(progressed, 0, 1)
            if count(idle) >= duration and not progressed:
                left += 1
        n = left + advanced
        report[label(step)] = {"abandoned": left, "observed": n, "pending": len(eligible)-n,
                               "fraction": rate(left, n), "alert": n > 0 and left*100 >= threshold*n}
    return report


def saturation(data):
    result = {}
    for activity, group in data.items():
        pool = set(rows(group["pool"]))
        owners = rows(group["returning"])
        check(all(isinstance(bag, list) for bag in owners))
        full = sum(pool <= set(bag) for bag in owners)
        result[label(activity)] = {"returning": len(owners), "complete": full,
                                   "fraction": rate(full, len(owners)), "majority": full*2 > len(owners)}
    return result


def accessibility(data):
    minimum = count(data["minimum"], 5)
    groups, seen = defaultdict(list), set()
    for alias, consent, control, win in rows(data["players"]):
        if consent is not True:
            continue
        check(label(alias) not in seen, "one observation per consenting participant")
        seen.add(alias)
        groups[label(control)].append(count(win, 0, 1))
    # Do not release even the labels or sizes of suppressed groups.
    return {k: outcome(v) for k, v in groups.items() if len(v) >= minimum}


def seasons(data):
    values = {}
    for period in ("before", "after"):
        groups = {}
        for cohort, attempts, failures in rows(data[period]):
            check(label(cohort) not in groups)
            groups[cohort] = (count(attempts, 1), count(failures, 0, attempts))
        values[period] = groups
    a, b = values["before"], values["after"]
    check(a.keys() == b.keys(), "need matching cohorts in both periods")
    def raw(group):
        return sum(x[1] for x in group.values()) / sum(x[0] for x in group.values())
    adjusted = sum(a[k][0] * failed/n for k, (n, failed) in b.items()) / sum(x[0] for x in a.values())
    return {"before": round(raw(a), 6), "afterRaw": round(raw(b), 6),
            "afterAtOriginalMix": round(adjusted, 6), "adjustedDelta": round(adjusted-raw(a), 6)}


def lifespan(data):
    durations, censored = [], 0
    for upgraded, replaced in rows(data):
        count(upgraded, 1, 100)
        if replaced is None:
            censored += 1
        else:
            durations.append(count(replaced, upgraded, 100)-upgraded)
    return {"replaced": len(durations), "stillHeld": censored,
            "medianCompletedFloors": statistics.median(durations) if durations else None,
            "floorsBeforeReplacement": dict(sorted(Counter(durations).items()))}


def fairness(data):
    pairs = defaultdict(lambda: defaultdict(list))
    for pair, position, turn, win in rows(data):
        pairs[label(pair)][count(position, 0, 1), count(turn, 0, 1)].append(count(win, 0, 1))
    starts, turns = [], []
    for cells in pairs.values():
        if len(cells) < 4:
            continue
        r = {k: statistics.mean(v) for k, v in cells.items()}
        starts.append((r[1, 0]+r[1, 1]-r[0, 0]-r[0, 1])/2)
        turns.append((r[0, 1]+r[1, 1]-r[0, 0]-r[1, 0])/2)
    return {"matchedPairs": len(starts), "excludedPairs": len(pairs)-len(starts),
            "startAdvantage": rate(sum(starts), len(starts)), "firstTurnAdvantage": rate(sum(turns), len(turns))}


METRICS = dict(zip((f"B{i}" for i in range(241, 255)), (
    economy, drops, builds, cohorts, ranks, earnings, solo, market, abandonment,
    saturation, accessibility, seasons, lifespan, fairness), strict=True))


def analyze(snapshot):
    check(isinstance(snapshot, dict) and snapshot and snapshot.keys() <= METRICS.keys(), "unknown metric")
    result = {}
    for key, value in snapshot.items():
        try:
            result[key] = METRICS[key](value)
        except (TypeError, KeyError, AttributeError, ValueError, OverflowError):
            raise ValueError(f"{key} invalid metric input, check the example") from None
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("snapshot", type=Path)
    args = cli.parse_args()
    try:
        check(args.snapshot.is_file() and args.snapshot.stat().st_size <= 8*1024*1024, "select a file up to 8 MiB")
        report = analyze(json.loads(args.snapshot.read_bytes()))
        print(json.dumps(report, indent=2, allow_nan=False))
    except (ValueError, OSError, RecursionError) as error:
        cli.error(str(error))
