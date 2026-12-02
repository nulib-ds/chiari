import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import {ZoomButton} from "./Zoom";

/**
 * A captioned picture from `assets/`, set like the featured plates. Use it
 * for things that are not works in the collection, such as a screenshot of
 * one of the site's interactive pages. With `href` the picture links there
 * and `label` becomes a link circled in pink paint marker under it; the children are the caption, set
 * to the width of the picture. With `href` and no `label` (a work, see
 * Work.tsx) there is no circled link: the picture and the caption together
 * are the link, a click anywhere on either following it. Give `width` and `height` (the file's pixel
 * size) so the plate can be sized before the picture loads.
 *
 * <Plate src="/images/la-strada-play.jpg" alt="…" href="/play/la-strada" label="Play La Strada" width={1920} height={1350}>
 *   Caption…
 * </Plate>
 *
 * With `float="left"` or `float="right"` the plate sits beside the paragraph
 * that follows it on wide screens, the text wrapping around it; on narrow
 * screens it stays full width above the text. It takes half the column, or
 * `floatWidth` (any CSS width, e.g. "55%"). The text keeps to its own column
 * beside it rather than running underneath.
 *
 * With `zoom` (and no `href`) the plate can be opened larger: a button in its
 * corner, or a click on the picture, shows it whole in a lightbox. Use it for
 * pictures worth reading closely, such as a letter.
 */
export default function Plate({
  src,
  alt = "",
  href,
  label,
  width,
  height,
  float,
  floatWidth,
  zoom = false,
  children,
}: {
  src: string;
  alt?: string;
  href?: string;
  label?: string;
  width?: number;
  height?: number;
  /** Set beside the next paragraph, on this side, on wide screens. */
  float?: "left" | "right";
  /** How wide a floated plate is, as a CSS width. Half the column by default. */
  floatWidth?: string;
  /** Let visitors open the picture larger in a lightbox. */
  zoom?: boolean;
  children?: React.ReactNode;
}) {
  const image = (
    <img src={withBasePath(src)} alt={alt} width={width} height={height} loading="lazy" decoding="async" />
  );
  const to = href ? withBasePath(href) : undefined;
  // Linked without a label: the picture's link stretches over the caption too.
  const whole = Boolean(to && !label);
  const noteId = React.useId();
  return (
    <figure
      className={`fx-plate fx-plate--framed${whole ? " fx-plate--linked" : ""}${float ? ` fx-plate--float fx-plate--float-${float}` : ""}`}
      style={
        {
          ...(width && height ? {"--fx-plate-ratio": String(width / height)} : {}),
          ...(float && floatWidth ? {"--fx-float-w": floatWidth} : {}),
        } as React.CSSProperties
      }
    >
      {to ? (
        <a
          className="fx-plate__media"
          href={to}
          aria-label={whole ? undefined : label || alt}
          aria-describedby={whole && children ? noteId : undefined}
        >
          {image}
        </a>
      ) : (
        <span className={`fx-plate__media${zoom ? " fx-zoomable" : ""}`}>
          {image}
          {zoom ? <ZoomButton src={src} alt={alt} /> : null}
        </span>
      )}
      {(to && label) || children ? (
        <figcaption className="fx-plate__caption">
          {to && label ? (
            <a className="fx-plate__action" href={to}>
              {label}
            </a>
          ) : null}
          {children ? (
            <div className="fx-plate__note" id={whole ? noteId : undefined}>
              {children}
            </div>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
