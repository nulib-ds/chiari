"""Trace one handwritten letter from a rendered page into a normalized SVG path.

glyph.py page.png x0 y0 x1 y1 --char C [--weight 0.17] [--out glyphs/]

1. Crop the box and threshold the ink (Otsu on a lightly blurred crop, so scan
   grain drops out but the felt-tip's ragged edge stays).
2. Keep only connected strokes that mostly sit inside the box; fragments of
   neighbouring letters that poke in are dropped.
3. Measure stroke weight as 2*area/perimeter relative to cap height and grow
   or shrink the ink toward --weight, so letters from lighter and heavier
   passages match.
4. Trace with potrace and write path data scaled to a 100-unit cap height,
   origin at the left of the baseline.

A mark (a digit's neighbours: quotation marks, commas, accents) isn't as tall
as a capital, so it is sized against its line instead: --cap gives the line's
cap height and --baseline its baseline, in page pixels. Its stroke is grown
by as many steps as a letter on the same line needs to reach --weight
(--weight-ref, that letter's box), since a dot's area-to-edge ratio says
nothing about the pen.
"""
import argparse, json, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
import potrace

ap = argparse.ArgumentParser()
ap.add_argument("page"); ap.add_argument("box", nargs=4, type=int)
ap.add_argument("--char", required=True)
ap.add_argument("--weight", type=float, default=None, help="target stroke/cap-height ratio")
ap.add_argument("--pad", type=int, default=6, help="context pixels kept around the box")
ap.add_argument("--out", default="glyphs")
ap.add_argument("--id", default=None, help="variant name, e.g. C.2")
ap.add_argument("--clip", action="store_true", help="cut ink at the box edge (for joined letters)")
ap.add_argument("--baseline", type=int, default=None,
                help="page y of the baseline, for letters with descenders (Q); default is the ink's bottom")
ap.add_argument("--cap", type=float, default=None,
                help="page px of the line's cap height, to size a mark against its line (with --baseline)")
ap.add_argument("--weight-ref", nargs=4, type=int, default=None,
                help="box of a letter on the mark's line: grow the mark as that letter is grown to --weight")
ap.add_argument("--min-area", type=float, default=40, help="smallest piece of ink kept, in source pixels")
ap.add_argument("--trim-left", type=float, default=0,
                help="glyph units cut from the stroke that reaches furthest left, its end rounded, and the letter "
                     "cropped to it (B.medial, for inside a word)")
a = ap.parse_args()
if a.cap and a.baseline is None:
    raise SystemExit("--cap needs --baseline")

x0, y0, x1, y1 = a.box
# Work at a common resolution (cap ~240px tall) so weight matching moves in
# small steps for every letter, and potrace gets smooth input.
up = 240.0 / (a.cap or (y1 - y0))

def ink_of(box, clip):
    """Threshold one box (Otsu on a lightly blurred crop) and keep the strokes
    that live mostly inside it. With clip, cut at the box edge first, so a
    stroke joined to a neighbour survives."""
    bx0, by0, bx1, by1 = box
    im = Image.open(a.page).convert("L").crop((bx0 - a.pad, by0 - a.pad, bx1 + a.pad, by1 + a.pad))
    im = im.resize((round(im.width * up), round(im.height * up)), Image.LANCZOS)
    pad = round(a.pad * up)
    g = np.asarray(im.filter(ImageFilter.GaussianBlur(0.8 * up)), dtype=np.float64)
    hist, edges = np.histogram(g, bins=256, range=(0, 256))
    w = np.cumsum(hist); m = np.cumsum(hist * np.arange(256))
    between = (m[-1] * w / w[-1] - m) ** 2 / np.maximum(w * (w[-1] - w), 1)
    ink = g < int(np.argmax(between))
    inner = np.zeros_like(ink); inner[pad:-pad, pad:-pad] = True
    if clip:
        ink = ink & inner
    lab, n = ndimage.label(ink, structure=np.ones((3, 3)))
    keep = np.zeros_like(ink)
    for i in range(1, n + 1):
        comp = lab == i
        area = comp.sum()
        if area < a.min_area * up * up:
            continue
        if clip or (comp & inner).sum() / area >= 0.7: keep |= comp
    return keep

def stroke_ratio(mask, cap=None):
    ys, xs = np.nonzero(mask)
    cap = cap or ys.max() - ys.min() + 1
    per = (mask ^ ndimage.binary_erosion(mask)).sum()
    return (2 * mask.sum() / max(per, 1)) / cap, cap

def match(ink, cap=None):
    """Grow or shrink ink toward --weight; returns it and the steps taken
    (positive grows)."""
    steps, start = 0, ink.sum()
    for _ in range(60):
        ratio, c = stroke_ratio(ink, cap)
        if abs(ratio - a.weight) * c < 0.75: break
        nxt = ndimage.binary_dilation(ink) if ratio < a.weight else ndimage.binary_erosion(ink)
        if nxt.sum() < 0.35 * start: break  # never erode a letter away
        steps += 1 if ratio < a.weight else -1
        ink = nxt
    return ink, steps

ink = keep = ink_of(a.box, a.clip)
if not ink.any():
    raise SystemExit(f"{a.id or a.char}: no ink kept in box {a.box}; if the letter is joined to a neighbour, try --clip")
cap_px = a.cap * up if a.cap else None
before = stroke_ratio(ink, cap_px)[0]
steps = 0
if a.weight_ref:
    _, steps = match(ink_of(a.weight_ref, False), cap_px)
    for _ in range(abs(steps)):
        ink = ndimage.binary_dilation(ink) if steps > 0 else ndimage.binary_erosion(ink)
elif a.weight:
    ink, steps = match(ink, cap_px)
ratio, cap = stroke_ratio(ink, cap_px)

ys, xs = np.nonzero(ink)
top, bottom, left, right = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
ink = ink[top:bottom, left:right]
# Cap height runs from the ink's top to the baseline; a descender hangs below.
# A mark (--cap) keeps its place on its line: its top may sit below the cap
# line, its foot above or below the baseline.
base = ink.shape[0] if a.baseline is None else (a.baseline - (y0 - a.pad)) * up - top
scale = 100.0 / (cap_px or base)

if a.trim_left:
    # A form for inside a word: the stroke that reaches furthest left (B's
    # bar) is cut back and its end rounded like a pen's, a half circle as
    # tall as the stroke there. The letter is then cropped to the shortened
    # stroke, so it sits that much closer to the letter before it.
    cut = round(a.trim_left / scale)
    ink = ink.copy(); ink[:, :cut] = False
    rows = np.nonzero(ink[:, cut])[0]
    yy, xx = np.ogrid[:ink.shape[0], :ink.shape[1]]
    for run in (np.split(rows, np.nonzero(np.diff(rows) > 1)[0] + 1) if rows.size else []):
        r = (run[-1] - run[0] + 1) / 2
        cy, cx = (run[0] + run[-1]) / 2, cut + r
        end = (xx >= cut) & (xx < cx) & (yy >= run[0]) & (yy <= run[-1])
        ink[end & ((xx - cx) ** 2 + (yy - cy) ** 2 > r * r)] = False
    ink = ink[:, np.nonzero(ink.any(axis=0))[0][0]:]

# potracer traces False pixels as ink, so hand it the inverse.
path = potrace.Bitmap(~ink).trace(turdsize=round(min(12, a.min_area) * up * up), alphamax=1.0, opticurve=True, opttolerance=0.25)
def pt(p):  # potrace y grows downward like SVG; shift so baseline is y=0
    return f"{p.x * scale:.1f} {(p.y - base) * scale:.1f}"
d = []
for curve in path:
    d.append("M" + pt(curve.start_point))
    for seg in curve.segments:
        if seg.is_corner: d.append("L" + pt(seg.c) + " L" + pt(seg.end_point))
        else: d.append("C" + pt(seg.c1) + " " + pt(seg.c2) + " " + pt(seg.end_point))
    d.append("Z")

os.makedirs(a.out, exist_ok=True)
gid = a.id or a.char
rec = {"char": a.char, "id": gid, "d": " ".join(d), "advance": round(ink.shape[1] * scale, 1),
       "descent": round(max(0, ink.shape[0] - base) * scale, 1),
       "source": {"page": os.path.basename(a.page), "box": a.box},
       "weight": {"measured": round(before, 3), "final": round(ratio, 3), "steps": steps}}
if a.cap:
    rec["source"]["line"] = {"cap": a.cap, "baseline": a.baseline}
if a.trim_left:
    rec["source"]["trim_left"] = a.trim_left
json.dump(rec, open(os.path.join(a.out, f"{gid}.json"), "w"), indent=1)
Image.fromarray((~ink * 255).astype("uint8")).save(os.path.join(a.out, f"{gid}.png"))
print(gid, "advance", rec["advance"], "weight", rec["weight"], "curves", len(path))
