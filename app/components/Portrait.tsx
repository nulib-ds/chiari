import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";

/**
 * A picture from `assets/` set beside the text that follows it: on wide
 * screens it floats to the right and the paragraph wraps around it; on narrow
 * ones it sits above the text. Give `width` and `height` (the file's pixel
 * size) so the space is held before the picture loads. The children are the
 * caption, set under the picture at its width.
 *
 * <Portrait src="/images/chiari-2.png" alt="…" width={743} height={1061}>
 *   Caption…
 * </Portrait>
 */
export default function Portrait({
  src,
  alt = "",
  width,
  height,
  children,
}: {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
  children?: React.ReactNode;
}) {
  return (
    <figure className="fx-portrait">
      <img
        className="fx-portrait__img"
        src={withBasePath(src)}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
      />
      {children ? (
        <figcaption className="fx-portrait__caption">
          <div className="fx-plate__note">{children}</div>
        </figcaption>
      ) : null}
    </figure>
  );
}
