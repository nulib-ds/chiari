"""The slabs the site's buttons are drawn on, as InkButton.tsx draws its own:
a rectangle whose sides waver a little and whose corners land a little off.

    python app/scripts/glyphs/ink_slab.py

writes two drawings to assets/images/marker/:

- ink-slab.svg, the slab filled in ink, for a button that is on (pressed,
  open, the one in use) or that leads (Start, Filter);
- ink-edge.svg, the same paper drawn round in ink, the pen's ends crossing
  where it started, for the rest.

Both stretch to the button's box (preserveAspectRatio="none") and the edge
keeps its weight however far it stretches (non-scaling-stroke). The seeds are
fixed, so reruns draw the same slabs.
"""

import random
from pathlib import Path

OUT = Path(__file__).resolve().parents[3] / "assets" / "images" / "marker"

INK = "#000"
PAPER = "#FBFBF9"

# Drawing units: the slab, and the margin round it its corners may stray into.
W, H, MARGIN = 120.0, 36.0, 3.0
# A point every STEP units along each side, as InkButton's 1.2em at 10 units an em.
STEP = 12.0


def corners(rand):
    off = lambda: rand.uniform(-1.1, 1.1)
    return [(off(), off()), (W + off(), off()), (W + off(), H + off()), (off(), H + off())]


def sides(rand, points):
    """Each side's points, from each corner to the next, wavering a little."""
    out = []
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        n = max(2, round((abs(bx - ax) + abs(by - ay)) / STEP))
        for i in range(n):
            t = i / n
            out.append((
                ax + (bx - ax) * t + rand.uniform(-0.35, 0.35),
                ay + (by - ay) * t + rand.uniform(-0.35, 0.35),
            ))
    return out


def path(points):
    return "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in points)


def svg(body):
    box = f"{-MARGIN:g} {-MARGIN:g} {W + 2 * MARGIN:g} {H + 2 * MARGIN:g}"
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" '
        f'preserveAspectRatio="none">{body}</svg>\n'
    )


def slab():
    rand = random.Random(3101)
    return svg(f'<path fill="{INK}" d="{path(sides(rand, corners(rand)))}Z"/>')


def edge():
    rand = random.Random(3102)
    points = sides(rand, corners(rand))
    # The pen starts a little way along the top, goes round, and runs on past
    # where it started, so its two ends cross there.
    (x1, y1), (x2, y2) = points[1], points[2]
    run_on = [points[0], (x1 + rand.uniform(-0.3, 0.3), y1 + 0.6), ((x1 + x2) / 2, (y1 + y2) / 2 + 0.4)]
    stroke = (
        f'fill="none" stroke="{INK}" stroke-width="1.6" stroke-linecap="round" '
        f'stroke-linejoin="round" vector-effect="non-scaling-stroke"'
    )
    return svg(
        f'<path fill="{PAPER}" d="{path(points)}Z"/>'
        f'<path {stroke} d="{path(points[1:] + run_on)}"/>'
    )


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "ink-slab.svg").write_text(slab())
    (OUT / "ink-edge.svg").write_text(edge())
    print("wrote", OUT / "ink-slab.svg", "and", OUT / "ink-edge.svg")
