import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import InkButton from "./InkButton";
import {seeded} from "./roughLines";
import {pageLocale, usePageContext} from "./pageContext";

/**
 * The two scores to play, La Strada and Suonare la città, in the page's
 * language. Each leads with its ink button and a line on what to do there,
 * over a screenshot of its page pinned at a slant, as a snapshot is, with a
 * play badge on it. Pointed at or focused, either link straightens the
 * snapshot and lifts it off the page, and the badge turns pink, so it is plain
 * there is something to play. The home page and the Play page show the same
 * choices, so change them here. Styles: custom.css (.fx-play).
 *
 * <PlayChoices />
 */

/** The badge's disc: a circle drawn by hand, its edge wavering a little, the same on every build. */
const DISC = (() => {
  const rand = seeded(1926);
  const points = Array.from({length: 28}, (_, i) => {
    const angle = (i / 28) * Math.PI * 2;
    const r = 30 + (rand() * 2 - 1) * 0.9;
    return `${(32 + r * Math.cos(angle)).toFixed(1)} ${(32 + r * Math.sin(angle)).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
})();

const LA_STRADA = {src: "/images/play-la-strada.jpg", width: 2288, height: 1716};
const SUONARE = {src: "/images/play-suonare-la-citta.jpg", width: 2288, height: 1716};

const CHOICES = {
  en: [
    {
      ...LA_STRADA,
      alt: "The La Strada page: Original, Variation, Share and Actions buttons above Chiari's 1964 typescript, its typed lines in a new order, the actions listed with their times beside it.",
      href: "/play/la-strada",
      label: "Play La Strada",
      text: "Take the actions off Chiari’s 1964 typescript and put them back in an order of your own, then hear it played.",
    },
    {
      ...SUONARE,
      alt: "The Suonare la città page: Clear, Pause and Share buttons above a black-and-white photograph of Florence, a bridge over the river, with ten colored marker marks, strokes, scribbles, a loop, a spiral, cross-stitches and ticks, scattered across it.",
      href: "/play/suonare-la-citta",
      label: "Play Suonare la città",
      text: "Set the sounds of a city over a photograph of Florence, and move them to change how loud and how fast each one plays.",
    },
  ],
  it: [
    {
      ...LA_STRADA,
      alt: "La pagina di La Strada: i pulsanti Originale, Variazione, Condividi e Azioni sopra il dattiloscritto di Chiari del 1964, le sue righe in un nuovo ordine, con accanto l'elenco delle azioni e i loro tempi.",
      href: "/it/giocare/la-strada",
      label: "Gioca con La Strada",
      text: "Togli le azioni dal dattiloscritto di Chiari del 1964 e rimettile in un ordine tutto tuo, poi ascoltalo eseguito.",
    },
    {
      ...SUONARE,
      alt: "La pagina di Suonare la città: i pulsanti Svuota, Pausa e Condividi sopra una fotografia in bianco e nero di Firenze, un ponte sul fiume, con dieci segni colorati a pennarello sparsi, tratti, scarabocchi, un ovale, una spirale, crocette e spunte.",
      href: "/it/play/suonare-la-citta",
      label: "Gioca con Suonare la città",
      text: "Posa i suoni di una città su una fotografia di Firenze e spostali per cambiare il volume e la velocità di ciascuno.",
    },
  ],
};

export default function PlayChoices() {
  const locale = pageLocale(usePageContext());
  const items = CHOICES[locale as keyof typeof CHOICES] || CHOICES.en;
  return (
    <div className="fx-play">
      {items.map((item) => (
        <div key={item.href} className="fx-play__cell">
          <InkButton href={item.href}>{item.label}</InkButton>
          <p className="fx-play__text">{item.text}</p>
          {/* The snapshot links where the button does, for a pointer; a keyboard has
              the button already, so it is passed over by Tab. */}
          <a className="fx-play__shot" href={withBasePath(item.href)} tabIndex={-1} aria-label={item.label}>
            <img src={withBasePath(item.src)} alt={item.alt} width={item.width} height={item.height} loading="lazy" decoding="async" />
            <svg className="fx-play__badge" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
              <path className="fx-play__disc" d={DISC} />
              <path className="fx-play__arrow" d="M26 20.5L45 32L26 43.5Z" />
            </svg>
          </a>
        </div>
      ))}
    </div>
  );
}
