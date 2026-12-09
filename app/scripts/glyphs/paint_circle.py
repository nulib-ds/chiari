"""Draw hand-made paint-marker marks: loops for circling words, and the
search field's magnifying glass. paint_circle.py

Each loop is a filled brush stroke rather than an outline: the centreline
wobbles around an ellipse and stops short of its start, leaving the circle
open, as a quick hand does. The width swells and
thins with pressure, edges are ragged, and the tail runs dry into broken
dabs and stray bristle fibres. Every variant uses its own seed, tilt, start
angle and overshoot, so two circles never look alike.

Writes assets/images/marker/paint-circle-<name>.svg (black) and
paint-circle-pink-<name>.svg. The viewBox is 4:1,
close to the shape of a circled word, so stretching barely distorts it.
paint-circle-1.svg to -5.svg are five more loops, in black only: the Watch
page's shelf uses them as masks, painting the loaded film's name round in a
random paint.
Also writes paint-rule.svg, a marker stroke drawn down the page (the rule
at a caption's or citation's left), paint-arrow-pink.svg, an arrow
written in two strokes (off a linked picture's caption and an ink button),
paint-arrow-blue.svg, the same arrow larger and bolder in blue (About's
Colophon, from a source to what was traced from it),
and paint-crosses.svg, a bold row of X's on the annotations' 280 × 50 box
(the home page's splash).
Also writes paint-magnifier.svg, paint-close-pink.svg (the search field's
clear button), and paint-frame.svg with paint-frame-mask.svg (a sketched box
for panels and the matching fill that masks a panel to it, both used as
9-slice images; and paint-frame-pink.svg, the same box in pink, round the La
Strada seek bar's block that is pointed at) with the same brush.
And, for the folded header and its menu, paint-menu.svg (three bars, the
menu button), paint-chevron.svg (a menu section's toggle) and
paint-close.svg (a black cross, the dialogs' close button).
"""
import math, os, random

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../assets/images/marker")
W, H = 240, 60

VARIANTS = {
    # name: seed, tilt (deg), start angle (rad), overshoot (rad; negative
    # leaves the loop open by that much), max width
    "a": dict(seed=11, tilt=-2.5, start=2.5, overshoot=-0.45, width=6.2),
    "b": dict(seed=29, tilt=3.0, start=-0.4, overshoot=-0.6, width=5.4),
}

# Each loop is drawn in black (for <Mark>) and in pink (the current language).
COLORS = {"": "#000", "pink-": "#E5199A"}

# The shelf's loops (black only, used as masks), each its own hand.
SHELF = {
    "1": dict(seed=41, tilt=-3.5, start=2.9, overshoot=-0.35, width=6.0),
    "2": dict(seed=53, tilt=2.0, start=0.3, overshoot=0.25, width=5.6),
    "3": dict(seed=67, tilt=-1.0, start=-2.2, overshoot=-0.7, width=6.4),
    "4": dict(seed=79, tilt=4.0, start=1.4, overshoot=0.4, width=5.2),
    "5": dict(seed=97, tilt=-4.5, start=-0.9, overshoot=-0.2, width=6.0),
}


def wobble(rng, n=3, amp=1.0):
    """Sum of a few low-frequency sines: a slow, uneven hand tremor."""
    waves = [(rng.uniform(1, 4), rng.uniform(0, 2 * math.pi), rng.uniform(0.3, 1) * amp) for _ in range(n)]
    return lambda t: sum(a * math.sin(f * t + p) for f, p, a in waves)


def brush(rng, centre, widths, width, color, jag=0.6, dry=0.86, worn=True):
    """Outline a brush stroke along `centre` with the given `widths`: a solid
    body with ragged edges, a dry tail broken into dabs after `dry` of the
    length, and stray bristle fibres off the end. worn=False draws the whole
    stroke solid, with no dry tail or fibres. Returns (fill paths, fibre
    elements)."""
    steps = len(centre) - 1

    def side(sign, lo, hi):
        pts = []
        for i in range(lo, hi):
            (x0, y0), (x1, y1) = centre[max(0, i - 1)], centre[min(steps, i + 1)]
            nx, ny = -(y1 - y0), x1 - x0
            n = math.hypot(nx, ny) or 1
            half = widths[i] / 2 + rng.uniform(-jag, jag)  # ragged bristle edge
            pts.append((centre[i][0] + sign * nx / n * half, centre[i][1] + sign * ny / n * half))
        return pts

    def poly(lo, hi):
        pts = side(1, lo, hi) + side(-1, lo, hi)[::-1]
        return "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + " Z"

    if not worn:
        return [poly(0, steps + 1)], []

    # Solid body, then the dry tail broken into a few dabs with gaps.
    body_end = int(steps * dry)
    paths = [poly(0, body_end)]
    i = body_end + 2
    while i < steps - 3:
        n = rng.randint(3, 7)
        paths.append(poly(i, min(steps, i + n)))
        i += n + rng.randint(1, 3)

    # Stray fibres trailing off the end, offset across the stroke width.
    fibres = []
    for k in range(rng.randint(3, 5)):
        off = rng.uniform(-0.45, 0.45) * width
        lo, hi = int(steps * rng.uniform(dry - 0.06, dry + 0.02)), steps
        pts = []
        for j in range(lo, hi, 4):
            (x0, y0), (x1, y1) = centre[max(0, j - 1)], centre[min(steps, j + 1)]
            nx, ny = -(y1 - y0), x1 - x0
            n = math.hypot(nx, ny) or 1
            pts.append((centre[j][0] + nx / n * off, centre[j][1] + ny / n * off))
        fibres.append(
            f'<path d="M{" L".join(f"{x:.1f} {y:.1f}" for x, y in pts)}" fill="none" stroke="{color}" '
            f'stroke-width="{rng.uniform(0.35, 0.8):.2f}" stroke-linecap="round" opacity="{rng.uniform(0.6, 0.9):.2f}"/>'
        )
    return paths, fibres


def loop(seed, tilt, start, overshoot, width, color="#000"):
    rng = random.Random(seed)
    cx, cy, rx, ry = W / 2, H / 2, W / 2 - 9, H / 2 - 7
    rx_w, ry_w, w_w = wobble(rng, n=4, amp=4.2), wobble(rng, n=4, amp=2.3), wobble(rng, amp=1.3)
    ct, st = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
    span = 2 * math.pi + overshoot
    steps = 220
    centre, widths = [], []
    for i in range(steps + 1):
        u = i / steps
        t = start + span * u
        drift = 1 + 0.06 * u  # the hand spirals out a little, so the ends don't meet
        x = (rx + rx_w(t)) * drift * math.cos(t)
        y = (ry + ry_w(t)) * drift * math.sin(t)
        centre.append((cx + x * ct - y * st, cy + x * st + y * ct))
        # Pressure: lands thin, loads up, fades as the brush runs dry.
        press = min(1, u / 0.08) * (1 - max(0, (u - 0.78) / 0.22) ** 1.6)
        widths.append(max(0.25, width * (0.55 + 0.45 * press) + w_w(t) * press))

    paths, fibres = brush(rng, centre, widths, width, color)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="none">'
            f'<path fill="{color}" d="{" ".join(paths)}"/>{"".join(fibres)}</svg>\n')


def rule(seed=17, width=7.5, color="#000"):
    """A marker stroke pulled down a 12 × 240 box, for a rule at the left of
    a caption: one solid stroke with a slow tremor and a little swell, landing
    and lifting a touch thinner, and a fibre or two at the end. Drawn tall, so
    stretching it to a short caption only squashes it a little."""
    rng = random.Random(seed)
    tremor, w_w = wobble(rng, n=3, amp=0.7), wobble(rng, n=2, amp=0.6)
    steps = 120
    centre, widths = [], []
    for i in range(steps + 1):
        u = i / steps
        t = u * 2 * math.pi
        centre.append((6 + tremor(t) + 0.6 * math.sin(math.pi * u), 4 + 232 * u))
        ends = min(1, u / 0.04, (1 - u) / 0.06)
        widths.append(max(0.6, width * (0.75 + 0.25 * ends) + w_w(t)))
    paths, fibres = brush(rng, centre, widths, width, color, jag=0.35, dry=0.96)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 240" preserveAspectRatio="none">'
            f'<path fill="{color}" d="{" ".join(paths)}"/>{"".join(fibres)}</svg>\n')


def arrow(seed=23, width=6.5, color="#E5199A"):
    """An arrow pointing right on a 96 × 32 box, written in two strokes as a
    quick hand does: the shaft pulled left to right with a slight bow, then
    the head in one stroke, down to the tip and back out."""
    rng = random.Random(seed)
    paths, fibres = [], []
    tip = (88, 15.5)
    steps = 60
    centre, widths = [], []
    for i in range(steps + 1):
        u = i / steps
        centre.append((6 + (tip[0] - 7) * u, 17.5 - 2 * u - 1.6 * math.sin(math.pi * u)))
        press = min(1, u / 0.1) * (1 - max(0, (u - 0.8) / 0.2) ** 1.5)
        widths.append(max(0.5, width * (0.6 + 0.4 * press)))
    p, f = brush(rng, centre, widths, width, color, jag=0.3, dry=0.9)
    paths += p
    fibres += f
    # The head: in from above, to the tip, and back out below, in one stroke.
    head = [(71, 4), tip, (72, 28.5)]
    steps = 50
    centre, widths = [], []
    for i in range(steps + 1):
        u = i / steps
        (x0, y0), (x1, y1) = (head[0], head[1]) if u <= 0.5 else (head[1], head[2])
        v = u / 0.5 if u <= 0.5 else (u - 0.5) / 0.5
        bow = 0.8 * math.sin(math.pi * v)
        centre.append((x0 + (x1 - x0) * v - bow, y0 + (y1 - y0) * v))
        press = min(1, u / 0.08) * (1 - max(0, (u - 0.85) / 0.15) ** 1.4)
        widths.append(max(0.5, width * (0.65 + 0.35 * press)))
    p, f = brush(rng, centre, widths, width, color, jag=0.3, dry=0.88)
    paths += p
    fibres += f
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 32">'
            f'<path fill="{color}" d="{" ".join(paths)}"/>{"".join(fibres)}</svg>\n')


def arrow_bold(seed=41, width=11.0, color="#2463E6"):
    """The caption arrow drawn larger and heavier, on a 140 × 48 box, in blue:
    About's Colophon points it from a source to what was traced from it.
    Shaft first, bowed a little more, then the head in one stroke."""
    rng = random.Random(seed)
    paths, fibres = [], []
    tip = (130, 23)
    steps = 80
    centre, widths = [], []
    for i in range(steps + 1):
        u = i / steps
        centre.append((8 + (tip[0] - 10) * u, 26.5 - 3.5 * u - 4 * math.sin(math.pi * u)))
        press = min(1, u / 0.1) * (1 - max(0, (u - 0.8) / 0.2) ** 1.5)
        widths.append(max(0.8, width * (0.6 + 0.4 * press)))
    p, f = brush(rng, centre, widths, width, color, jag=0.3, dry=0.9)
    paths += p
    fibres += f
    head = [(104, 7), tip, (105, 40.5)]
    steps = 60
    centre, widths = [], []
    for i in range(steps + 1):
        u = i / steps
        (x0, y0), (x1, y1) = (head[0], head[1]) if u <= 0.5 else (head[1], head[2])
        v = u / 0.5 if u <= 0.5 else (u - 0.5) / 0.5
        bow = 1.2 * math.sin(math.pi * v)
        centre.append((x0 + (x1 - x0) * v - bow, y0 + (y1 - y0) * v))
        press = min(1, u / 0.08) * (1 - max(0, (u - 0.85) / 0.15) ** 1.4)
        widths.append(max(0.8, width * (0.65 + 0.35 * press)))
    p, f = brush(rng, centre, widths, width, color, jag=0.3, dry=0.88)
    paths += p
    fibres += f
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 48">'
            f'<path fill="{color}" d="{" ".join(paths)}"/>{"".join(fibres)}</svg>\n')


def crosses(seed=31, width=7.5, count=7, color="#000"):
    """A row of X's struck across a 280 × 50 box, as a typist x-es out a word
    but by marker: each X two quick strokes, the first down to the right, the
    second down to the left, a little uneven in size, lean and spacing. Bold:
    the stroke is as heavy as the hatching's. On the annotations' box, so it
    sets as they do."""
    rng = random.Random(seed)
    paths, fibres = [], []
    x = 12.0
    for _ in range(count):
        w, top, foot = rng.uniform(22, 27), rng.uniform(6, 10), rng.uniform(40, 44)
        lean = rng.uniform(-2.5, 2.5)
        for a, b in (((x + lean, top), (x + w - lean, foot)), ((x + w + lean, top + rng.uniform(-1.5, 1.5)), (x - lean, foot))):
            steps = 24
            centre, widths = [], []
            for i in range(steps + 1):
                u = i / steps
                bow = 0.9 * math.sin(math.pi * u)
                centre.append((a[0] + (b[0] - a[0]) * u + bow, a[1] + (b[1] - a[1]) * u))
                press = min(1, u / 0.12) * (1 - max(0, (u - 0.8) / 0.2) ** 1.5)
                widths.append(max(0.6, width * (0.6 + 0.4 * press)))
            p, f = brush(rng, centre, widths, width, color, jag=0.35, dry=0.9)
            paths += p
            fibres += f
        x += w + rng.uniform(9, 13)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 50">'
            f'<path fill="{color}" d="{" ".join(paths)}"/>{"".join(fibres)}</svg>\n')


def magnifier(seed=5, width=6.0, color="#000"):
    """A magnifying glass written in two strokes on a 48 × 48 square: a lens
    loop that overshoots where it closes, then a handle pulled down and out.
    Width matches the search underline at icon size."""
    rng = random.Random(seed)
    cx, cy, r = 19.5, 19.5, 12.5
    r_w, w_w = wobble(rng, n=3, amp=0.9), wobble(rng, amp=0.5)
    steps, start, span = 140, -2.4, 2 * math.pi + 0.35
    lens, lens_w = [], []
    for i in range(steps + 1):
        u = i / steps
        t = start + span * u
        rr = (r + r_w(t)) * (1 + 0.04 * u)
        lens.append((cx + rr * math.cos(t), cy + rr * math.sin(t)))
        press = min(1, u / 0.06) * (1 - max(0, (u - 0.85) / 0.15) ** 1.4)
        lens_w.append(max(0.4, width * (0.6 + 0.4 * press) + w_w(t) * press))
    steps = 40
    handle, handle_w = [], []
    for i in range(steps + 1):
        u = i / steps
        bow = 1.2 * math.sin(math.pi * u)  # a slight curve, as a wrist pulls it
        handle.append((29 + 14 * u + bow, 29.5 + 13.5 * u - bow))
        handle_w.append(max(0.4, width * 1.15 * (1 - max(0, (u - 0.7) / 0.3) ** 1.3)))
    lp, lf = brush(rng, lens, lens_w, width, color, jag=0.3, dry=0.9)
    hp, hf = brush(rng, handle, handle_w, width, color, jag=0.3, dry=0.82)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">'
            f'<path fill="{color}" d="{" ".join(lp + hp)}"/>{"".join(lf + hf)}</svg>\n')


def close(seed=13, width=6.0, color="#E5199A", strokes=None):
    """A clear (×) mark written in two crossing strokes on a 48 × 48 square,
    each slightly bowed and running dry at the end. strokes gives each
    stroke's start, end and bow, for a cross in another hand."""
    rng = random.Random(seed)
    strokes = strokes or [((10, 11), (38, 37), 1.6), ((37, 10), (11, 38), -1.4)]
    paths, fibres = [], []
    for (x0, y0), (x1, y1), bow in strokes:
        steps = 44
        centre, widths = [], []
        for i in range(steps + 1):
            u = i / steps
            b = bow * math.sin(math.pi * u)
            centre.append((x0 + (x1 - x0) * u + b, y0 + (y1 - y0) * u - b))
            press = min(1, u / 0.1) * (1 - max(0, (u - 0.72) / 0.28) ** 1.3)
            widths.append(max(0.4, width * (0.65 + 0.35 * press)))
        p, f = brush(rng, centre, widths, width, color, jag=0.3, dry=0.84)
        paths += p
        fibres += f
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">'
            f'<path fill="{color}" d="{" ".join(paths)}"/>{"".join(fibres)}</svg>\n')


def bars(seed=7, width=5.4, color="#000"):
    """Three bars (the menu button) written in three quick strokes on a 48 ×
    48 square, each pulled left to right, a little uneven in length, lean and
    bow, and running dry at its end."""
    rng = random.Random(seed)
    paths, fibres = [], []
    for y in (12.5, 24.0, 35.5):
        x0, x1 = 7 + rng.uniform(-1.2, 1.2), 41 + rng.uniform(-1.6, 1.6)
        y0, y1 = y + rng.uniform(-1.0, 1.0), y + rng.uniform(-1.0, 1.0)
        bow = rng.uniform(-1.0, 1.0)
        steps = 44
        centre, widths = [], []
        for i in range(steps + 1):
            u = i / steps
            centre.append((x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - bow * math.sin(math.pi * u)))
            press = min(1, u / 0.1) * (1 - max(0, (u - 0.75) / 0.25) ** 1.3)
            widths.append(max(0.4, width * (0.65 + 0.35 * press)))
        p, f = brush(rng, centre, widths, width, color, jag=0.3, dry=0.86)
        paths += p
        fibres += f
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">'
            f'<path fill="{color}" d="{" ".join(paths)}"/>{"".join(fibres)}</svg>\n')


def chevron(seed=19, width=5.6, color="#000"):
    """A chevron pointing down (a menu section's toggle) written in one stroke
    on a 48 × 48 square: down to the point and up again, the turn rounded as
    a quick hand rounds it, a little uneven, running dry at the end."""
    rng = random.Random(seed)
    a, b, c = (8.5, 15.5), (24.0, 32.0), (39.5, 14.5)

    def at(p, q, t):
        return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)

    # Two straight legs joined by a short curve through the point.
    p, q = at(a, b, 0.8), at(b, c, 0.2)
    centre = [at(a, p, i / 24) for i in range(24)]
    centre += [at(at(p, b, i / 12), at(b, q, i / 12), i / 12) for i in range(12)]
    centre += [at(q, c, i / 24) for i in range(25)]
    w_w = wobble(rng, amp=0.4)
    steps = len(centre) - 1
    widths = []
    for i in range(steps + 1):
        u = i / steps
        press = min(1, u / 0.08) * (1 - max(0, (u - 0.8) / 0.2) ** 1.3)
        widths.append(max(0.4, width * (0.65 + 0.35 * press) + w_w(u * 6) * press))
    paths, fibres = brush(rng, centre, widths, width, color, jag=0.3, dry=0.88)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">'
            f'<path fill="{color}" d="{" ".join(paths)}"/>{"".join(fibres)}</svg>\n')


def frame(seed=21, width=13.0, color="#000"):
    """A box drawn in marker on a 120 × 120 square, for use as a 9-slice
    border image (slice 24). Lightly worn rather than tattered: each side is
    one solid stroke with a gentle tremor, a slight swell in weight, a touch
    of skew and a small, uneven overshoot at the corners. Lines sit 14 units
    in, so the stroke stays inside the 24-unit corner slices.

    Returns (frame svg, mask svg). The mask is the same strokes plus the
    paper inside them, so masking a panel with it keeps the whole stroke and
    stops the paper at the line."""
    rng = random.Random(seed)
    d = 14
    o = lambda: rng.uniform(1.5, 4.5)   # corner overshoot
    k = lambda: rng.uniform(-0.6, 0.6)  # skew
    sides = [
        (d - o(), d + k(), 120 - d + o(), d + k()),              # top, left to right
        (120 - d + k(), d - o(), 120 - d + k(), 120 - d + o()),  # right, top to bottom
        (120 - d + o(), 120 - d + k(), d - o(), 120 - d + k()),  # bottom, right to left
        (d + k(), 120 - d + o(), d + k(), d - o()),              # left, bottom to top
    ]
    paths, fibres = [], []
    for x0, y0, x1, y1 in sides:
        steps = 60
        dx, dy = x1 - x0, y1 - y0
        n = math.hypot(dx, dy)
        nx, ny = -dy / n, dx / n
        tremor = wobble(rng, n=3, amp=0.55)
        bow = rng.uniform(-0.6, 0.6)
        w_w = wobble(rng, n=2, amp=width * 0.07)
        centre, widths = [], []
        for i in range(steps + 1):
            u = i / steps
            off = bow * math.sin(math.pi * u) + tremor(u * 2 * math.pi)
            centre.append((x0 + dx * u + nx * off, y0 + dy * u + ny * off))
            ends = min(1, u / 0.05, (1 - u) / 0.05)  # rounded-off ends, no taper to dry
            widths.append(max(0.5, width * (0.8 + 0.2 * ends) + w_w(u * 2 * math.pi)))
        p, f = brush(rng, centre, widths, width, color, jag=0.22, worn=False)
        paths += p
        fibres += f
    # Explicit size: 9-slice numbers are in image pixels, so the SVG must have
    # intrinsic dimensions or the browser scales it to the whole box.
    head = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">'
    drawn = f'{head}<path fill="{color}" d="{" ".join(paths)}"/>{"".join(fibres)}</svg>\n'
    inside = f"M{d} {d} L{120 - d} {d} L{120 - d} {120 - d} L{d} {120 - d} Z"
    # Separate paths: overlapping shapes in one path can cancel out under the
    # nonzero rule where their windings differ; separate elements always add.
    mask = (f'{head}<path fill="#000" d="{inside}"/><path fill="#000" d="{" ".join(paths)}"/>'
            f'{"".join(fibres)}</svg>\n')
    return drawn, mask


if __name__ == "__main__":
    # Importable: annotations.py reuses brush() and wobble().
    for prefix, color in COLORS.items():
        for name, params in VARIANTS.items():
            path = os.path.join(OUT, f"paint-circle-{prefix}{name}.svg")
            open(path, "w").write(loop(**params, color=color))
            print(os.path.normpath(path))

    for name, params in SHELF.items():
        path = os.path.join(OUT, f"paint-circle-{name}.svg")
        open(path, "w").write(loop(**params))
        print(os.path.normpath(path))

    for name, svg in (("paint-rule.svg", rule()), ("paint-arrow-pink.svg", arrow()), ("paint-arrow-blue.svg", arrow_bold()), ("paint-crosses.svg", crosses())):
        path = os.path.join(OUT, name)
        open(path, "w").write(svg)
        print(os.path.normpath(path))

    path = os.path.join(OUT, "paint-magnifier.svg")
    open(path, "w").write(magnifier())
    print(os.path.normpath(path))

    path = os.path.join(OUT, "paint-close-pink.svg")
    open(path, "w").write(close())
    print(os.path.normpath(path))

    # The folded header's menu button, its menu's section toggles and the
    # dialogs' close button. The cross is the clear button's in another hand,
    # since the search dialog shows both.
    black_close = close(seed=37, color="#000", strokes=[((11, 10), (37, 38), -1.3), ((38, 11.5), (10.5, 37), 1.5)])
    for name, svg in (("paint-menu.svg", bars()), ("paint-chevron.svg", chevron()), ("paint-close.svg", black_close)):
        path = os.path.join(OUT, name)
        open(path, "w").write(svg)
        print(os.path.normpath(path))

    drawn, mask = frame()
    pink, _ = frame(color=COLORS["pink-"])
    for name, svg in (("paint-frame.svg", drawn), ("paint-frame-mask.svg", mask), ("paint-frame-pink.svg", pink)):
        path = os.path.join(OUT, name)
        open(path, "w").write(svg)
        print(os.path.normpath(path))
