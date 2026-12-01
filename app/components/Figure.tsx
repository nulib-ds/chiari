import React from "react";

/**
 * Any picture or viewer with a caption under it, set like the plates' captions
 * (the pink rule). The first child is the picture, such as a Canopy <Viewer>
 * or <Image>; everything after it is the caption.
 *
 * <Figure>
 * <Viewer iiifContent="…" />
 *
 * Caption, with *titles* in italics…
 * </Figure>
 */
export default function Figure({children}: {children?: React.ReactNode}) {
  const items = React.Children.toArray(children).filter(
    (child) => !(typeof child === "string" && !child.trim()),
  );
  const [media, ...caption] = items;
  return (
    <figure className="fx-figure">
      {media}
      {caption.length ? (
        <figcaption className="fx-figure__caption">
          <div className="fx-plate__note">{caption}</div>
        </figcaption>
      ) : null}
    </figure>
  );
}
