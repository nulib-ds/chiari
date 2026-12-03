import React from "react";
import PlatePair from "./PlatePair";
import {pageLocale, usePageContext} from "./pageContext";

/**
 * The two scores to play, La Strada and Suonare la città, each a picture of
 * its page, a line on what to do there and an ink button to it, in the
 * page's language. The home page and the Play page show the same choices,
 * so change them here.
 *
 * <PlayChoices />
 */

const LA_STRADA = {src: "/images/play-la-strada.jpg", width: 2288, height: 1716};
const SUONARE = {src: "/images/play-suonare-la-citta.jpg", width: 2286, height: 1714};

const CHOICES = {
  en: [
    {
      ...LA_STRADA,
      alt: "The La Strada page: Original, Clear and Shuffle buttons above Chiari's 1964 typescript, its typed lines scattered down the yellowed sheet.",
      href: "/play/la-strada",
      label: "Play La Strada",
      text: "Take the actions off Chiari’s 1964 typescript and put them back in an order of your own, then hear it played.",
    },
    {
      ...SUONARE,
      alt: "The Suonare la città page: a sheet of ruled notebook paper with nine small colored marks, a loop, strokes, a wave, cross-stitches and hatching, scattered across it.",
      href: "/play/suonare-la-citta",
      label: "Play Suonare la città",
      text: "Set the sounds of a city over a photograph of Florence, and move them to change how loud and how fast each one plays.",
    },
  ],
  it: [
    {
      ...LA_STRADA,
      alt: "La pagina di La Strada: i pulsanti Originale, Svuota e Mescola sopra il dattiloscritto di Chiari del 1964, le sue righe battute a macchina sparse lungo il foglio ingiallito.",
      href: "/it/giocare/la-strada",
      label: "Gioca con La Strada",
      text: "Togli le azioni dal dattiloscritto di Chiari del 1964 e rimettile in un ordine tutto tuo, poi ascoltalo eseguito.",
    },
    {
      ...SUONARE,
      alt: "La pagina di Suonare la città: un foglio di quaderno a righe con nove piccoli segni colorati sparsi, un ovale, tratti, un’onda, crocette e un tratteggio.",
      href: "/it/play/suonare-la-citta",
      label: "Gioca con Suonare la città",
      text: "Posa i suoni di una città su una fotografia di Firenze e spostali per cambiare il volume e la velocità di ciascuno.",
    },
  ],
};

export default function PlayChoices() {
  const locale = pageLocale(usePageContext());
  return <PlatePair items={CHOICES[locale as keyof typeof CHOICES] || CHOICES.en} />;
}
