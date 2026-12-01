import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import Hand from "./Hand";

type Item = {
  src: string;
  alt: string;
  /** Where the picture links. */
  href: string;
  /** The link under the picture, naming where it goes. */
  label: string;
  width: number;
  height: number;
};

/**
 * Two linked pictures from `assets/` side by side, each with its `label` under
 * it as a link circled in pink paint marker, like <Plate>. An optional
 * `caption` goes under both, set in Chiari's hand. They stack on narrow screens.
 *
 * <PlatePair items={[
 *   {src: "/images/play-la-strada.jpg", alt: "…", href: "/play/la-strada", label: "Play La Strada", width: 2288, height: 1716},
 *   {src: "/images/play-suonare-la-citta.jpg", alt: "…", href: "/play/soundscape", label: "Play Suonare la città", width: 2286, height: 1714},
 * ]} />
 */
export default function PlatePair({caption, items = []}: {caption?: string; items?: Item[]}) {
  return (
    <figure className="fx-pair">
      <div className="fx-pair__items">
        {items.map((item) => (
          <div key={item.href} className="fx-pair__cell">
            <a className="fx-pair__item" href={withBasePath(item.href)} aria-label={item.label}>
              <img
                src={withBasePath(item.src)}
                alt={item.alt}
                width={item.width}
                height={item.height}
                loading="lazy"
                decoding="async"
              />
            </a>
            <a className="fx-plate__action fx-pair__action" href={withBasePath(item.href)}>
              {item.label}
            </a>
          </div>
        ))}
      </div>
      {caption ? (
        <figcaption className="fx-pair__caption">
          <Hand as="span" size="1.5rem">{caption}</Hand>
        </figcaption>
      ) : null}
    </figure>
  );
}
