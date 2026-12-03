import React from "react";
import fs from "node:fs";
import path from "node:path";
import {gestureNumber} from "./Mark";
import Byline from "./Byline";
import LocaleString, {localeString, useLocaleMessages} from "./LocaleString";

/**
 * A heading set in Giuseppe Chiari's hand: uppercase glyphs traced from
 * "Musica senza contrappunto" (see app/scripts/glyphs). Rendered at build
 * time as inline SVG with a slightly wet edge; the real text stays in the
 * heading for screen readers, search and the page outline.
 *
 * Use sparingly, for an occasional short heading or quotation, not every one.
 *
 * <Hand>Watch</Hand>
 * <Hand as="h2" size="1.6rem">Per Arco</Hand>
 * <Hand as="blockquote" cite="Giuseppe Chiari, 1972">Art is easy</Hand>
 * <Hand as="h1" size="1.75rem" annotate="wave" annotateColor="blue">La Strada</Hand>
 *
 * Letters A–Z use the traced glyphs (J, K, W, Y are built from his strokes),
 * as do the digits, quotation marks, apostrophe, comma, period, colon,
 * semicolon, exclamation mark, hyphen and dashes, and À È É Ì Ò Ó Ù (see
 * app/scripts/glyphs/README.md). A text with any other character, such as
 * &, is set in type instead, all of it, rather than mixing type into his
 * hand.
 *
 * `wrap` draws each word on its own, so a long heading breaks between
 * words, as text does, instead of shrinking to fit.
 *
 * `underline` names a word to underline in paint marker, a bold stroke
 * behind the letters' feet, in `underlineColor` (yellow by default):
 * <Hand as="h3" wrap underline="thanks">With thanks to</Hand>
 */

type Glyph = {d: string; advance: number; descent?: number; ascent?: number};

const GLYPH_DIR = path.resolve("app/scripts/glyphs/glyphs");
const CAP = 100; // glyph units per cap height
// A word space, and the space between letters (the `tracking` default), in
// glyph units: open enough that his tight capitals read as words at a
// heading's size. The header's menu sets its own tracking.
const SPACE = 60;
const TRACKING = 16;
const PAD = 6;
// In a drawn title, "and" (Italian "e") is written smaller, at MINOR_SCALE of the
// size, on the same baseline, and underlined in black marker
// (paint-black.svg, inlined), so the words it joins stand apart.
const MINOR = new Set(["AND", "E"]);
const MINOR_SCALE = 0.72;
const STROKE = (() => {
  const svg = fs.readFileSync(path.resolve("assets/images/marker/paint-black.svg"), "utf8");
  return {
    viewBox: (svg.match(/viewBox="([^"]+)"/) || [])[1] || "0 0 200 24",
    inner: svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/fill="#000000"/g, 'fill="currentColor"'),
  };
})();
// Pair kerning, in glyph units, for pairs whose drawn shapes leave a gap the
// advances don't: A's right leg slants away under B's top bar.
const KERN: Record<string, number> = {AB: -9};
// Letters drawn another way after a letter, inside a word, by the file they're
// in: B's long top bar is cut back at the left, so the B sits closer to the
// letter before it without the bar running into it. A B that starts a word
// keeps the whole bar.
const MEDIAL: Record<string, string> = {B: "B.medial"};
// Characters drawn from a glyph with a name, by the file they're in. Curly and
// straight quotation marks, and primes, are all his one mark.
const NAMED: Record<string, string> = {
  '"': "quotedbl", "“": "quotedbl", "”": "quotedbl", "„": "quotedbl", "″": "quotedbl",
  "'": "quotesingle", "‘": "quotesingle", "’": "quotesingle", "′": "quotesingle",
  ",": "comma", ".": "period", ":": "colon", ";": "semicolon", "!": "exclam",
  "-": "hyphen", "‐": "hyphen", "–": "endash", "—": "emdash",
  "À": "Agrave", "È": "Egrave", "É": "Eacute", "Ì": "Igrave", "Ò": "Ograve", "Ó": "Oacute", "Ù": "Ugrave",
};

// The paint strokes a word can be underlined with (`underline`), by color:
// assets/images/marker/paint-<color>.svg, inlined in its own paint.
const PAINT: Record<string, {viewBox: string; inner: string}> = {};
function paintStroke(color: string) {
  if (!PAINT[color]) {
    const svg = fs.readFileSync(path.resolve(`assets/images/marker/paint-${color}.svg`), "utf8");
    PAINT[color] = {
      viewBox: (svg.match(/viewBox="([^"]+)"/) || [])[1] || "0 0 200 24",
      inner: svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, ""),
    };
  }
  return PAINT[color];
}

let cache: Record<string, Glyph | null> = {};
function load(name: string): Glyph | null {
  if (!(name in cache)) {
    const file = path.join(GLYPH_DIR, `${name}.json`);
    cache[name] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
  }
  return cache[name];
}
// A character's glyph, or null if the hand has none. `after` is the character
// before it in the word: after a letter, a letter in MEDIAL takes that form.
function glyph(ch: string, after = ""): Glyph | null {
  const name = /^[A-Z0-9]$/.test(ch) ? ch : NAMED[ch];
  if (!name) return null;
  return (MEDIAL[name] && /\p{L}/u.test(after) && load(MEDIAL[name])) || load(name);
}

// The words of the children; a <LocaleString> gives its words in the page's
// language, as it would print them.
function textOf(node: React.ReactNode, messages?: any): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map((n) => textOf(n, messages)).join("");
  if (React.isValidElement(node)) {
    const props = node.props as {children?: React.ReactNode; id?: string};
    // By name too: MDX may hand it a copy of the component bundled apart.
    const named = typeof node.type === "function" && (node.type as {name?: string}).name === "LocaleString";
    if (node.type === LocaleString || named) return localeString(messages, props.id || "") ?? textOf(props.children, messages);
    return textOf(props.children, messages);
  }
  return "";
}

export default function Hand({
  as: Tag = "h1",
  size = "2rem",
  tracking = TRACKING,
  paint = true,
  id,
  className = "",
  cite,
  annotate,
  annotateColor = "yellow",
  wrap = false,
  underline,
  underlineColor = "yellow",
  children,
}: {
  as?: "h1" | "h2" | "h3" | "h4" | "blockquote" | "p" | "span";
  /** Cap height of the drawn letters, as any CSS length. Defaults to 2rem: headings are all body size now, so the hand sets its own. */
  size?: string;
  /** Space between letters, in glyph units (cap height = 100). */
  tracking?: number;
  paint?: boolean;
  id?: string;
  className?: string;
  /** Attribution under a blockquote, set in Courier Prime. */
  cite?: string;
  /** A heading only: an annotation drawn to its right, by gesture name (see GESTURES in Mark.tsx) or number. */
  annotate?: string | number;
  /** Paint color of that annotation. */
  annotateColor?: "blue" | "green" | "yellow" | "pink" | "black";
  /** Draw each word apart, so a long heading breaks between words. */
  wrap?: boolean;
  /** A word to underline in paint marker, behind its letters (any case). */
  underline?: string;
  /** Paint color of that underline. */
  underlineColor?: "blue" | "green" | "yellow" | "pink" | "black";
  children?: React.ReactNode;
}) {
  const text = textOf(children, useLocaleMessages()).trim().replace(/\s+/g, " ");
  const isHeading = /^h[1-6]$/.test(Tag);
  const slug = id ?? (isHeading ? text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "");
  const annotation =
    annotate === undefined
      ? {}
      : {"data-fx-ann": gestureNumber(annotate), "data-fx-ann-color": annotateColor, style: {fontSize: size}};

  // Not all of it in his hand: set it in type, as any other heading.
  const missing = Array.from(new Set(Array.from(text.toUpperCase()).filter((ch) => ch !== " " && !glyph(ch))));
  if (missing.length) {
    console.warn(`<Hand>: no drawn ${missing.join(" ")} for "${text}"; set in type`);
    if (Tag === "blockquote") {
      return (
        <blockquote className={className || undefined}>
          <p>{text}</p>
          {cite ? <footer className="fx-hand__cite">{cite}</footer> : null}
        </blockquote>
      );
    }
    return (
      <>
        <Tag id={slug || undefined} className={className || undefined}>
          {children}
        </Tag>
        {Tag === "h1" ? <Byline /> : null}
      </>
    );
  }

  // Each word laid out in glyph units; the line's ascent and descent are the
  // most of any letter in it, so every word's drawing has the same height and
  // they share a baseline when drawn apart.
  let ascent = 0;
  let descent = 0;
  const words = (wrap ? text.split(" ") : [text]).map((word) => {
    const minor = wrap && MINOR.has(word.toUpperCase());
    const marked = !!underline && word.replace(/[^\p{L}\p{N}]/gu, "").toUpperCase() === underline.toUpperCase();
    const parts: React.ReactNode[] = [];
    let x = 0;
    let prev = "";
    for (const raw of word) {
      const ch = raw.toUpperCase();
      x += KERN[prev + ch] || 0;
      const before = prev;
      prev = ch;
      if (ch === " ") {
        x += SPACE;
        continue;
      }
      const g = glyph(ch, before)!;
      parts.push(<path key={parts.length} transform={`translate(${x.toFixed(1)} 0)`} d={g.d} />);
      ascent = Math.max(ascent, g.ascent || 0);
      descent = Math.max(descent, g.descent || 0);
      x += g.advance + tracking;
    }
    const width = Math.max(0, x - tracking);
    return {parts, minor, marked, width: minor ? width * MINOR_SCALE : width};
  });
  const height = ascent + CAP + descent + 2 * PAD;
  // Unique per text, so several hand headings on a page don't share an id.
  const filterId = `fx-paint-${Array.from(text).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36)}`;
  const modifier = (Tag === "blockquote" ? " fx-hand--quote" : "") + (wrap ? " fx-hand--wrap" : "");

  const drawn = words.map(({parts, minor, marked, width}, w) => (
    <svg
      key={w}
      className="fx-hand__svg"
      viewBox={`${-PAD} ${-CAP - ascent - PAD} ${(width + 2 * PAD).toFixed(1)} ${height.toFixed(1)}`}
      style={{height: `calc(${size} * ${(height / CAP).toFixed(3)})`}}
      aria-hidden="true"
      focusable="false"
    >
      {paint && w === 0 ? (
        <defs>
          {/* Edge only: low-frequency displacement wobbles the outline
              slightly, like wet ink. The fill stays solid. */}
          <filter id={filterId} x="-5%" y="-10%" width="110%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves={2} seed={7} result="edge" />
            <feDisplacementMap in="SourceGraphic" in2="edge" scale={1.2} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      ) : null}
      {marked ? (
        // Under the word, behind it: a bold stroke that laps the letters'
        // feet and hangs below the drawing (it overflows, so the line keeps
        // its height).
        <svg x={-12} y={-24} width={(width + 24).toFixed(1)} height={56} viewBox={paintStroke(underlineColor).viewBox}
          preserveAspectRatio="none" dangerouslySetInnerHTML={{__html: paintStroke(underlineColor).inner}} />
      ) : null}
      <g fill="currentColor" filter={paint ? `url(#${filterId})` : undefined}>
        {minor ? <g transform={`scale(${MINOR_SCALE})`}>{parts}</g> : parts}
      </g>
      {minor ? (
        // Under the baseline, hanging below the drawing (it overflows, so
        // the line keeps its height).
        <svg x={-4} y={7} width={(width + 8).toFixed(1)} height={17} viewBox={STROKE.viewBox}
          preserveAspectRatio="none" dangerouslySetInnerHTML={{__html: STROKE.inner}} />
      ) : null}
    </svg>
  ));
  // Drawn apart, the words are set as inline drawings with a real space
  // between them, so lines break, and balance (custom.css), as text does.
  const drawing = wrap ? drawn.flatMap((svg, w) => (w ? [" ", svg] : [svg])) : drawn;
  // They stand a word space apart (less the drawings' own padding), in glyph
  // units of the size.
  const gap = wrap ? ({"--fx-hand-gap": `calc(${size} * ${((SPACE - 2 * PAD) / CAP).toFixed(2)})`} as React.CSSProperties) : {};

  if (Tag === "blockquote") {
    return (
      <blockquote className={`fx-hand${modifier} ${className}`.trim()} style={gap}>
        <p className="sr-only">{text}</p>
        {drawing}
        {cite ? <footer className="fx-hand__cite">{cite}</footer> : null}
      </blockquote>
    );
  }

  // A page title is followed by the page's byline, as a `# Heading` is
  // (Heading.tsx); a page without one shows nothing.
  return (
    <>
      <Tag
        id={slug || undefined}
        className={`fx-hand${modifier} ${className}`.trim()}
        {...annotation}
        style={{...gap, ...((annotation as {style?: React.CSSProperties}).style || {})}}
      >
        <span className="sr-only">{text}</span>
        {drawing}
      </Tag>
      {Tag === "h1" ? <Byline /> : null}
    </>
  );
}
