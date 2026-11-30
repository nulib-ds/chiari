import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";

/**
 * A picture from `assets/` set beside the text that follows it: on wide
 * screens it floats to the left and the paragraph wraps around it; on narrow
 * ones it sits above the text. Give `width` and `height` (the file's pixel
 * size) so the space is held before the picture loads.
 *
 * <Portrait src="/images/chiari-2.png" alt="…" width={743} height={1061} />
 */
export default function Portrait({
  src,
  alt = "",
  width,
  height,
}: {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
}) {
  return (
    <img
      className="fx-portrait"
      src={withBasePath(src)}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
    />
  );
}
