import React from "react";
import {Label, Summary} from "@nulib/canopy/ui/server";
import {pageLocale, usePageContext} from "./pageContext";
import {inLanguage} from "./workLanguage";

/**
 * A work page's title and summary in the page's language (see
 * workLanguage.ts): Italian on /it/ pages where the manifest has it.
 *
 * <WorkHeader manifest={props.manifest} />
 */
export default function WorkHeader({manifest}: {manifest: any}) {
  const locale = pageLocale(usePageContext());
  const label = inLanguage(manifest && manifest.label, locale);
  const summary = inLanguage(manifest && manifest.summary, locale);
  return (
    <header>
      {label ? <Label label={label} as="h1" /> : null}
      {summary ? <Summary summary={summary} as="p" className="canopy-lead" /> : null}
    </header>
  );
}
