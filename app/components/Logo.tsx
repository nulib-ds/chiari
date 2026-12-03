import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import {pageLocale, usePageContext} from "./pageContext";

/**
 * One of the site's logos as a picture: ART IS EASY (`lang="en"`, English
 * pages) or L'ARTE È FACILE (`lang="it"`, Italian pages), the marks the
 * masthead draws (app/scripts/glyphs/masthead.py). Without `lang`, the page's
 * own. Its alt text is in the mark's language, and says so (`lang` on the
 * image). About's Colophon sets each beside the work it was traced from.
 *
 * <Logo lang="it" />
 */
const MARKS = {
  en: {src: "/images/glyphs/art-is-easy.svg", width: 1214, height: 278, alt: "ART IS EASY, underlined, in Chiari’s hand"},
  it: {src: "/images/glyphs/l-arte-e-facile.svg", width: 1347, height: 278, alt: "L’ARTE È FACILE, nella mano di Chiari"},
};

export default function Logo({lang}: {lang?: "en" | "it"}) {
  const which = lang || (pageLocale(usePageContext()) === "it" ? "it" : "en");
  const mark = MARKS[which];
  return (
    <img className="fx-logo" lang={which} src={withBasePath(mark.src)} alt={mark.alt} width={mark.width} height={mark.height} />
  );
}
