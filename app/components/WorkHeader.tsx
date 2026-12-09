import React from "react";
import {Summary} from "@nulib/canopy/ui/server";
import Hand from "./Hand";
import {pageLocale, usePageContext} from "./pageContext";
import {inLanguage, quoted, quotes} from "./workLanguage";

/**
 * A work page's title and summary in the page's language (see
 * workLanguage.ts): Italian on /it/ pages where the manifest has it, with
 * the site's quotation marks (quotes, for the catalog's « »). The
 * title is drawn in Chiari's hand (<Hand>), breaking between words; one with
 * a character he never wrote is set in type.
 *
 * <WorkHeader manifest={props.manifest} />
 */
export default function WorkHeader({manifest}: {manifest: any}) {
  const locale = pageLocale(usePageContext());
  const label = inLanguage(manifest && manifest.label, locale);
  const title = label ? quotes(Object.values(label)[0].join(" ").trim()) : "";
  const summary = quoted(inLanguage(manifest && manifest.summary, locale));
  return (
    <header>
      {title ? (
        <Hand as="h1" id="" size="clamp(1.25rem, 4.5vw, 1.75rem)" className="clover-label" wrap>
          {title}
        </Hand>
      ) : null}
      {summary ? <Summary summary={summary} as="p" className="canopy-lead" /> : null}
    </header>
  );
}
