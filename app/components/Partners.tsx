import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import {pageLocale, usePageContext} from "./pageContext";

/**
 * The exhibition's partners, each by its logo, in a row: over the footer's
 * credit line, and on the About page under its opening paragraph. A partner
 * whose logo hasn't come yet is typed by name in its place. To add a logo,
 * put the file in assets/images/partners/ and give its path as `logo` below
 * (/images/partners/icone.svg); every logo is set at one height, in black.
 *
 * <Partners />
 */

type Partner = {
  /** The partner's name, by language: the logo's alt text. */
  name: Record<string, string>;
  /** Typed in place of a missing logo, if shorter than the name. */
  short?: string;
  logo?: string;
  /** The logo is white, and is printed black (as the Northwestern wordmark). */
  white?: boolean;
  href?: string;
};

const PARTNERS: Partner[] = [
  {
    name: {
      en: "ICONE – European Research Centre for the History and Theory of the Image",
      it: "ICONE – Centro europeo di ricerca sulla storia e teoria dell’immagine",
    },
    short: "ICONE",
  },
  {
    name: {en: "Università Vita-Salute San Raffaele"},
  },
  {
    name: {en: "Northwestern University"},
    logo: "https://common.northwestern.edu/v8/css/images/northwestern.svg",
    white: true,
    href: "https://www.northwestern.edu/",
  },
];

const LABEL: Record<string, string> = {en: "Partners", it: "Partner"};

export default function Partners({className}: {className?: string}) {
  const locale = pageLocale(usePageContext());
  return (
    <ul className={`fx-partners${className ? ` ${className}` : ""}`} aria-label={LABEL[locale] || LABEL.en}>
      {PARTNERS.map((partner, n) => {
        const name = partner.name[locale] || partner.name.en;
        const mark = partner.logo ? (
          <img
            className={`fx-partners__logo${partner.white ? " fx-partners__logo--white" : ""}`}
            src={withBasePath(partner.logo)}
            alt={name}
          />
        ) : partner.short ? (
          <span className="fx-partners__name">
            <span aria-hidden="true">{partner.short}</span>
            <span className="sr-only">{name}</span>
          </span>
        ) : (
          <span className="fx-partners__name">{name}</span>
        );
        return (
          <li key={n}>
            {partner.href ? (
              <a className="fx-partners__link" href={partner.href}>
                {mark}
              </a>
            ) : (
              mark
            )}
          </li>
        );
      })}
    </ul>
  );
}
