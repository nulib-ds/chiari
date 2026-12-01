import React from "react";

/**
 * A picture and text side by side, the text centered top to bottom against
 * the picture, or level with its top with `align="top"`. The first child is
 * the picture (usually a <Plate>, without `float`); everything after it is
 * the text column. On narrow screens they stack, picture first.
 *
 * <Beside width="30%">
 * <Plate src="…" alt="…" width={907} height={1296}>Caption…</Plate>
 *
 * The paragraph beside it…
 * </Beside>
 */
export default function Beside({
  width = "40%",
  side = "left",
  align = "center",
  children,
}: {
  /** How wide the picture's column is, as a CSS width. */
  width?: string;
  /** Which side the picture sits on. */
  side?: "left" | "right";
  /** Where the text sits against the picture: centered, or level with its top. */
  align?: "center" | "top";
  children?: React.ReactNode;
}) {
  const items = React.Children.toArray(children).filter(
    (child) => !(typeof child === "string" && !child.trim()),
  );
  const [media, ...text] = items;
  return (
    <div
      className={`fx-beside fx-beside--${side}${align === "top" ? " fx-beside--top" : ""}`}
      style={{"--fx-beside-w": width} as React.CSSProperties}
    >
      <div className="fx-beside__media">{media}</div>
      <div className="fx-beside__text">{text}</div>
    </div>
  );
}
