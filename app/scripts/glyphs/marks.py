"""Set Chiari's traced marks for headings, and build the letters he accented:
marks.py [--out glyphs]

The quotation marks, apostrophe and grave accent are traced from his bridge
hand on p. 61 (build.py), where they stand above the line as large as a
capital. Here they are cut to a heading's size and hung from the cap line;
the hyphen is his en dash, shortened; the accented capitals (À È É Ì Ò Ó Ù)
are his letters with his grave accent over them, turned the other way for
the acute. Run after build.py and compose.py. Results are marked
"constructed": true with their recipe, and overwrite only the files named
below.
"""
import argparse, json, math, os, re

here = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(); ap.add_argument("--out", default=os.path.join(here, "glyphs")); a = ap.parse_args()
load = lambda c: json.load(open(os.path.join(a.out, f"{c}.json")))

def points(d):
    return [(float(x), float(y)) for x, y in re.findall(r"(-?[\d.]+) (-?[\d.]+)", d)]

def extent(d):
    p = points(d); xs = [x for x, _ in p]; ys = [y for _, y in p]
    return min(xs), max(xs), min(ys), max(ys)

def transform(d, sx=1, sy=1, tx=0, ty=0):
    """Scale about the origin, then translate."""
    def f(m):
        return f"{float(m.group(1)) * sx + tx:.1f} {float(m.group(2)) * sy + ty:.1f}"
    return re.sub(r"(-?[\d.]+) (-?[\d.]+)", f, d)

def hung(d, scale, top=-104):
    """Scaled, its left edge at 0 and its top on the cap line (a little over)."""
    x0, _, y0, _ = extent(d)
    d = transform(d, tx=-x0, ty=-y0)
    return transform(d, sx=scale, sy=scale, ty=top)

def save(gid, char, d, recipe, source):
    x0, x1, y0, y1 = extent(d)
    rec = {"char": char, "id": gid, "d": d, "advance": round(x1, 1), "descent": round(max(0, y1), 1),
           "ascent": round(max(0, -100 - y0), 1), "constructed": True, "recipe": recipe, "source": source}
    json.dump(rec, open(os.path.join(a.out, f"{gid}.json"), "w"), indent=1, ensure_ascii=False)
    print(gid, "advance", rec["advance"], "ascent", rec["ascent"], recipe)

quote, tick, grave, dash = load("quotedbl.src"), load("quotesingle.src"), load("grave.src"), load("endash")

# Marks hung from the cap line, at 60% and 70% of the size he wrote them.
save("quotedbl", '"', hung(quote["d"], 0.6), "traced \" at 60%, hung from the cap line", "p. 61")
save("quotesingle", "'", hung(tick["d"], 0.7), "traced ' at 70%, hung from the cap line", "p. 61")

# The hyphen: his en dash at half its length, where it stands.
x0, x1, _, _ = extent(dash["d"])
save("hyphen", "-", transform(dash["d"], sx=0.5, tx=-x0 * 0.5), "en dash at half its length", "p. 60")

# Accented capitals: the accent at 60%, its foot a little over the letter,
# centred on it; the acute is the grave turned over.
acc = hung(grave["d"], 0.6, top=0)
ax0, ax1, ay0, ay1 = extent(acc)
acute = transform(acc, sx=-1, tx=ax1)
for gid, base, mark, char in (("Agrave", "A", acc, "À"), ("Egrave", "E", acc, "È"), ("Eacute", "E", acute, "É"),
                              ("Igrave", "I", acc, "Ì"), ("Ograve", "O", acc, "Ò"), ("Oacute", "O", acute, "Ó"),
                              ("Ugrave", "U", acc, "Ù")):
    g = load(base)
    bx0, bx1, _, _ = extent(g["d"])
    over = transform(mark, tx=(bx0 + bx1) / 2 - (ax1 - ax0) / 2, ty=-108 - (ay1 - ay0))
    save(gid, char, g["d"] + " " + over, f"{base} + grave at 60%{' turned over' if mark is acute else ''}, centred above",
         f"traced {base} and grave (p. 61)")
