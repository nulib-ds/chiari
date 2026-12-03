import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import Hand from "./Hand";
import {gestureNumber} from "./Mark";

/**
 * The home page's opening photograph, for a portrait-oriented picture. The
 * photo is centered and sized so some text shows under it on first load, and
 * on wide screens the margins either side are drawn on with paint-marker
 * strokes, fanning away from the photo. Pass `phrase` to draw words in
 * Chiari's hand on the left instead. Both are decoration (hidden from screen
 * readers), so a phrase should also appear in the text.
 * On narrow screens only the photo shows. Give `width` and `height` (the
 * file's pixel size) so the space is reserved before the picture loads. To
 * show the photo wider, pass `crop`, the shape to cut it to as width ÷ height
 * (0.8 is 4:5), and `focus`, the point to keep in view (a CSS position). The
 * children are the caption, set under the photo at its width.
 *
 * <Splash src="/images/chiari-1.jpg" alt="…" width={860} height={1176}>
 *   Caption…
 * </Splash>
 */

type Color = "blue" | "green" | "yellow" | "pink" | "black";

const DEFAULT_LEFT_MARKS: {gesture: string; color: Color}[] = [
  {gesture: "hook", color: "green"},
  {gesture: "crosses", color: "blue"},
  {gesture: "hatching", color: "yellow"},
  {gesture: "ticks", color: "pink"},
];

const DEFAULT_MARKS: {gesture: string; color: Color}[] = [
  {gesture: "arc", color: "blue"},
  {gesture: "wave", color: "pink"},
  {gesture: "brush-swipes", color: "green"},
  {gesture: "taps", color: "yellow"},
];

/** Besides the annotation gestures (GESTURES in Mark.tsx), the splash has
 * "crosses": a bold row of X's struck in marker (paint-crosses.svg, drawn by
 * paint_circle.py). */
function markAttrs(gesture: string | number) {
  return gesture === "crosses" ? {"data-fx-mark": "crosses"} : {"data-fx-ann": gestureNumber(gesture)};
}

export default function Splash({
  src,
  alt,
  width,
  height,
  phrase,
  leftMarks = DEFAULT_LEFT_MARKS,
  marks = DEFAULT_MARKS,
  crop,
  focus = "50% 50%",
  children,
}: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  /** Words drawn in the left margin instead of strokes, one per line. Letters A–Z only. */
  phrase?: string;
  /** Strokes in the left margin, top to bottom (when there is no phrase): a gesture's name or number, or "crosses". */
  leftMarks?: {gesture: string | number; color: Color}[];
  /** Strokes in the right margin, top to bottom, as for leftMarks. */
  marks?: {gesture: string | number; color: Color}[];
  /** Crop to this shape, width ÷ height (e.g. 0.8 for 4:5). Uncropped when omitted. */
  crop?: number;
  /** The part of the photo a crop keeps in view, as a CSS position. */
  focus?: string;
  children?: React.ReactNode;
}) {
  const ratio = crop || (width && height ? width / height : undefined);
  return (
    <figure
      className="fx-splash"
      style={ratio ? ({"--fx-splash-ratio": String(ratio)} as React.CSSProperties) : undefined}
    >
      <div
        className={`fx-splash__margin fx-splash__margin--left${phrase ? " fx-splash__margin--words" : ""}`}
        aria-hidden="true"
      >
        {phrase
          ? phrase.split(/\s+/).filter(Boolean).map((word, i) => (
              <Hand key={i} as="span" size="clamp(1.6rem, 3.2vw, 2.8rem)" className="fx-splash__word">
                {word}
              </Hand>
            ))
          : leftMarks.map((m, i) => (
              <span key={i} className="fx-splash__mark" {...markAttrs(m.gesture)} data-fx-ann-color={m.color} />
            ))}
      </div>
      <span className="fx-splash__frame">
      <img
        className="fx-splash__img"
        src={withBasePath(src)}
        alt={alt}
        width={width}
        height={height}
        decoding="async"
        fetchPriority="high"
        style={crop ? {objectFit: "cover", objectPosition: focus} : undefined}
      />
      </span>
      <div className="fx-splash__margin fx-splash__margin--right" aria-hidden="true">
        {marks.map((m, i) => (
          <span key={i} className="fx-splash__mark" {...markAttrs(m.gesture)} data-fx-ann-color={m.color} />
        ))}
      </div>
      {children ? (
        <figcaption className="fx-splash__caption">
          <div className="fx-plate__note">{children}</div>
        </figcaption>
      ) : null}
    </figure>
  );
}
