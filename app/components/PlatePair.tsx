import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import Hand from "./Hand";
import InkButton from "./InkButton";

type Item = {
  src: string;
  alt: string;
  /** Where the picture links. */
  href: string;
  /** The ink button under the picture, naming where it goes. */
  label: string;
  /** A line saying what there is to do there, between the picture and its button. */
  text?: string;
  width: number;
  height: number;
};

/**
 * Two linked pictures from `assets/` side by side, each with a line of
 * `text` under it, if given, and its `label` as an ink button (<InkButton>),
 * as the Collaborate page leads on to its essays. An optional `caption` goes
 * under both, set in Chiari's hand. They stack on narrow screens. (The Play
 * choices on the home and Play pages are drawn by <PlayChoices> instead.)
 *
 * <PlatePair items={[
 *   {src: "/images/play-la-strada.jpg", alt: "…", href: "/play/la-strada", label: "Play La Strada", text: "…", width: 2288, height: 1716},
 *   {src: "/images/play-suonare-la-citta.jpg", alt: "…", href: "/play/suonare-la-citta", label: "Play Suonare la città", width: 2288, height: 1716},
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
            {item.text ? <p className="fx-pair__text">{item.text}</p> : null}
            <InkButton href={item.href}>{item.label}</InkButton>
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
