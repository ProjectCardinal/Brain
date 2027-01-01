"""Build the standalone feature catalog from the adjacent UTF-8 features.tsv."""

import csv
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parent
HEADER = ["domain", "area", "title", "behavior"]
PREFIX = {"Brain": "B", "Neuron": "N", "World": "W", "Beyond": "X"}


def read_ideas(path):
    ideas = []
    counts = dict.fromkeys(PREFIX, 0)
    seen = {"title": set(), "behavior": set()}
    with path.open(encoding="utf-8-sig", newline="") as stream:
        rows = csv.reader(stream, delimiter="\t", quoting=csv.QUOTE_NONE)
        if next(rows, None) != HEADER:
            raise ValueError(f"{path} must start with the four tab-separated columns {HEADER}")
        for row in rows:
            if not row:
                continue
            if len(row) != len(HEADER) or not all(field.strip() for field in row):
                raise ValueError(f"{path}:{rows.line_num} expected four non-empty fields")
            idea = dict(zip(HEADER, (field.strip() for field in row)))
            domain = idea["domain"]
            if domain not in PREFIX:
                raise ValueError(f"{path}:{rows.line_num} unknown domain {domain!r}")
            for field, values in seen.items():
                value = idea[field].casefold()
                if value in values:
                    raise ValueError(f"{path}:{rows.line_num} duplicate {field}")
                values.add(value)
            counts[domain] += 1
            idea["id"] = f"{PREFIX[domain]}{counts[domain]:03d}"
            ideas.append(idea)
    if not ideas:
        raise ValueError(f"{path} contains no proposals")
    return ideas


def build(source=ROOT / "features.tsv", destination=ROOT / "index.html"):
    ideas = read_ideas(source)
    with (ROOT / "shortlist.csv").open(encoding="utf-8", newline="") as stream:
        choices = list(csv.DictReader(stream))
    catalog = {idea["id"]: idea for idea in ideas}
    for choice in choices:
        idea = catalog[choice["ID"]]
        if idea.get("selected") or any(idea[field] != choice[field.title()] for field in HEADER):
            raise ValueError("Duplicate or stale selection " + choice["ID"])
        idea["selected"] = True
    template = (ROOT / "catalog.html.in").read_text(encoding="utf-8")
    marker = "__CARDINAL_IDEAS__"
    if template.count(marker) != 1:
        raise ValueError("Expected one catalog data slot")
    # Protect the inert JSON block against embedded HTML end tags, even inside strings.
    data = json.dumps(ideas, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    destination.write_text(template.replace(marker, data), encoding="utf-8", newline="\n")
    return len(ideas)


if __name__ == "__main__":
    print(f"Built index.html with {build():,} proposed ideas")
