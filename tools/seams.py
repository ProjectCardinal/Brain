"""X103. Compare two ordered block-height edge samples without editing either world."""
import argparse
from pathlib import Path
from encounters import load


def overlay(old, new, threshold=2):
    if (not isinstance(old, list) or not isinstance(new, list) or not 2 <= len(old) <= 4096
            or len(old) != len(new) or type(threshold) is not int or threshold < 0
            or any(type(h) is not int or abs(h) > 65536 for h in old + new)):
        raise ValueError("Supply equally sized arrays with 2–4096 integer heights and a nonnegative tolerance")
    low, high = min(old + new)-1, max(old + new)+1
    delta = [abs(a-b) for a,b in zip(old, new)]
    conflicts = [i for i,d in enumerate(delta) if d > threshold]
    x = lambda i: 74 + 862 * i / (len(old)-1)
    y = lambda h: 329 - 211 * (h-low) / (high-low)
    parts = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="992" height="390" viewBox="0 0 992 390">',
        '<rect width="100%" height="100%" fill="#142124"/>',
        '<g font-family="monospace" font-size="14" fill="#f3f6ef">',
        '<text x="32" y="42" font-size="22">Landmark edge</text>',
        f'<text x="936" y="42" text-anchor="end">{len(conflicts)} gaps over {threshold} blocks   /   largest {max(delta)}</text>',
        '<text x="32" y="76" fill="#79dad4">Existing terrain</text>',
        '<text x="220" y="76" fill="#fbe995">Incoming terrain</text>',
        '<text x="410" y="76" fill="#ff927c">Outside tolerance</text>',
    ]
    for height in sorted({low, (low+high)//2, high}):
        parts.append(f'<path d="M74 {y(height):.1f}h862" stroke="#3c5555"/>')
        parts.append(f'<text x="64" y="{y(height)+5:.1f}" text-anchor="end">{height}</text>')
    for i in conflicts:
        parts.append(f'<path d="M{x(i):.2f} {y(old[i]):.2f}V{y(new[i]):.2f}" stroke="#ff927c" stroke-width="4"><title>Offset {i}, gap {delta[i]}</title></path>')
    for row, color in ((old,"#79dad4"), (new,"#fbe995")):
        points = " ".join(f"{x(i):.2f},{y(h):.2f}" for i,h in enumerate(row))
        parts.append(f'<polyline points="{points}" stroke="{color}" stroke-width="2.5" fill="none"/>')
    parts.append(f'<text x="74" y="363">Offset 0</text><text x="936" y="363" text-anchor="end">{len(old)-1}</text></g></svg>')
    return "\n".join(parts), conflicts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--tolerance", type=int, default=2)
    args = parser.parse_args()
    try:
        doc = load(args.input)
        svg, conflicts = overlay(doc["existing"], doc["incoming"], args.tolerance)
        with args.output.open("x", encoding="utf8") as out:
            out.write(svg)
        print("Offsets over tolerance:", conflicts)
    except (OSError, ValueError, TypeError, KeyError) as err:
        parser.error(str(err))
