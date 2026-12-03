# Glyph tools

Vector lettering traced from Giuseppe Chiari's own hand and print, for site headings.
These are build-time tools only; their output SVGs go in `assets/images/glyphs/`.

## Setup

Python 3 in a virtualenv outside the repo:

```bash
python3 -m venv ~/.venvs/chiari-glyphs && ~/.venvs/chiari-glyphs/bin/pip install -r app/scripts/glyphs/requirements.txt
```

Render the source pages from the PDF (pdftoppm, from poppler):

```bash
pdftoppm -gray -r 400 -f 55 -l 61 -png "Chiari, Musica Senza Contrappunto.pdf" pages/p
```

## Handwritten alphabet

All 26 uppercase letters live in `glyphs/*.json` (100-unit cap height, baseline at y=0).
22 are traced from bold passages on pp.55–61 and p.56. J, K, W and Y never appear in the
book (Italian doesn't use them), so `compose.py` builds them from his traced V, I and U
strokes; their JSON says `"constructed": true` with the recipe.

B has a second form for inside a word, `B.medial`: the same tracing with its long top bar cut back
25 units at the left and the end rounded (`trim_left` in `sources.json`), so the bar doesn't run into
the letter before it. It keeps the B's origin and advance, so its stem stands where the B's does.

The PDF's pp.55–61 are the book's plates VIII–XIV (Lerici, 1969). About's Colophon shows the alphabet beside plate XIII (p.60, where most letters come from): `assets/images/musica-senza-contrappunto-xiii.jpg`, rendered at 400 dpi as above, cropped of the binding and scaled to 1200 px wide.

## Digits and marks

Titles need more than letters, so the set also holds:

- **Digits 0–9**, traced from the numbers he wrote over the staff on p.134 (render that page as above, with `-f 134 -l 134`).
- **Punctuation** (`colon`, `comma`, `period`, `semicolon`, `exclam`), traced from the bridge passage on p.61 where he wrote them in line. A mark has no cap height of its own, so `sources.json` gives each one its line's: `cap` (the line's cap height in source pixels) and `baseline`. `weight_ref` names a letter's box on the same line, and the mark is thickened by the steps that letter needed to reach the set's weight, so marks and letters match. `min_area` keeps small dots that the default despeckle would drop.
- **Dashes** (`endash`, `emdash`), traced from p.60.
- **Quotes and the grave accent** (`quotedbl.src`, `quotesingle.src`, `grave.src`), traced from p.61 at the size he wrote them, as large as a capital. `marks.py` cuts them to a title's size and hangs them from the cap line as `quotedbl` and `quotesingle`, makes the hyphen from the en dash at half its length, and builds À È É Ì Ò Ó Ù from his letters with his grave over them (turned over for the acute). Its results say `"constructed": true` with the recipe.

`<Hand>` maps the characters to these files (`NAMED` in `Hand.tsx`): straight and curly quotes alike draw his tick marks, and ’ is the apostrophe.

## Rebuilding

`sources.json` records where every traced glyph came from. To rebuild, in this order:

```bash
python build.py pages/          # trace every glyph in sources.json at --weight 0.15
python compose.py               # rebuild J, K, W, Y from the traced strokes
python marks.py                 # quotes, hyphen and accented capitals from the traced marks
python word.py "ART IS EASY" out.svg --paint
```

`glyph.py`, which `build.py` calls for each entry, also takes `--cap`, `--weight-ref x0 y0 x1 y1` and `--min-area` for a single mark, and `--trim-left` (`trim_left`), which cuts back the stroke that reaches furthest left by that many units and rounds its end.

To swap a letter:
1. Find candidates with `segment.py page.png x0 y0 x1 y1 sheet.png`. It numbers each letter in a line and prints its box.
2. Put the box in `sources.json`. Use `"clip": true` for joined letters, and `"baseline": y` for descenders such as Q.
3. Run `build.py --only R`, then check with `sheet.py glyphs sheet.png R`.

`specimen/` holds A–M and N–Z renders for review.

## On the site: `<Hand>`

`app/components/Hand.tsx` sets any heading from these glyphs at build time:

```mdx
<Hand>Watch</Hand>
<Hand as="h2" size="3rem">Per Arco</Hand>
```

- **Output:** inline SVG with solid letters and a slightly wet edge, while the real text stays in the heading for screen readers and search.
- **Other characters:** A–Z, 0–9, the accented capitals and the marks above are drawn; a heading with any other character (such as `&`) is set whole in Courier Prime instead, as any heading, and the build warns.
- **Long titles:** `wrap` draws each word apart, so the title breaks between words and its lines balance.
- **Spacing:** words stand `SPACE` (60) apart and letters `tracking` (16 by default), in glyph units; `KERN` closes pairs whose shapes gape (A then B). After a letter, a B takes its inside-a-word form (`MEDIAL`); `word.py` follows the same rules. In a wrapped title, “and” and Italian “e” are drawn at `MINOR_SCALE` (0.72) on the baseline, underlined in black marker.
- **Inside a paragraph:** `as="span"` draws a phrase in line with the type (the home page's opener).
- **Quotations:** `<Hand as="blockquote" cite="Giuseppe Chiari">Art is easy</Hand>` sets a short drawn quotation with a Courier Prime attribution.
- **Where it goes:** page and section titles (see DESIGN.md, Titles in his hand), and otherwise sparingly: an occasional short phrase or quotation.

## Printed lettering (`extract.py`)

Keeps the press texture: pinholes, chips, soft counters.

```bash
extract.py flyer.jpg 80 300 2740 680 out.svg --label "Art is easy" --void 92 --turd 1
```

That box is ART IS EASY on the 1974 "Art is Easy" flyer at IIIF `full/max` (2770×990).

## Masthead (`masthead.py`)

Builds both masthead marks from Chiari's handwriting: `art-is-easy.svg` (the first, underlined ART IS EASY on page 1 of the "Art is Easy" text pieces, felt pen, grown slightly bolder) and `l-arte-e-facile.svg` (L'ARTE / È / FACILE from the "Art is Easy" bag, reset on one line with ART IS EASY's letter and word spacing). Both are scaled to one cap height and share a viewBox height and baseline, so they match at the same CSS height. Download the two IIIF `full/max` images named in the script's docstring, then:

```bash
python app/scripts/glyphs/masthead.py letter.jpg bag.jpg
```

About's Colophon shows each mark beside the work it was traced from (`<Logo lang="en">` or `"it"`, `app/components/Logo.tsx`).

`--grow` sets how much the English pen stroke is thickened, in source pixels (default 1). It prints both viewBoxes; if their sizes change, update the ratios (`1214 / 278`, `1347 / 278`) in the masthead rules in `app/styles/custom.css`.

## Marks and annotations

```bash
python app/scripts/glyphs/paint_circle.py   # loops, magnifier, clear ×, panel frame + mask, rule, arrows, row of X's
python app/scripts/glyphs/annotations.py    # 20 hover annotations + app/styles/annotations.css
```

Both use `brush()` in `paint_circle.py`. Run them with a plain `python`, not `python -I`, so `annotations.py` can import its neighbor. Each annotation is one function in `annotations.py`; `GESTURES` sets the order (and so the numbers). Each mark's seed is `2000 + its number`, so reruns are stable. If you add or remove gestures, also update `ANNOTATIONS` in the head script in `content/_app.mdx`.
