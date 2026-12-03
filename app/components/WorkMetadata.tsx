import React from "react";
import slugify from "slugify";
import {withBasePath} from "@nulib/canopy/base-path";
import {Metadata, RequiredStatement} from "@nulib/canopy/ui/server";
import {localeRoute, pageLocale, usePageContext} from "./pageContext";
import {asMap, firstOf, inLanguage, labelIn, normalizeLabel} from "./workLanguage";

/**
 * A work page's metadata and required statement in the page's language (see
 * workLanguage.ts), each indexed value linking to the works that share it on
 * the page's own search page: /it/search on an Italian page, where Canopy's
 * links always went to the English one.
 *
 * <WorkMetadata manifest={props.manifest} />
 */

const slug = (text: string) => slugify(String(text), {lower: true, strict: true, trim: true});

/** One value, linked to the search for it (as Canopy's MetadataFacetLink). */
function FacetLink({
  value,
  facet,
  slugs,
  search,
}: {
  value?: string;
  facet: string;
  slugs: Record<string, string>;
  search: string;
}) {
  const text = value == null ? "" : String(value);
  if (!text) return null;
  const valueSlug = slugs[text] || slug(text);
  if (!valueSlug) return <>{text}</>;
  const params = new URLSearchParams();
  params.set("type", "work");
  params.set(facet, valueSlug);
  return (
    <a
      href={withBasePath(`${search}?${params.toString()}`)}
      data-canopy-facet-link=""
      data-facet-label={facet}
      data-facet-value={valueSlug}
    >
      {text}
    </a>
  );
}

type Entry = {label: Record<string, string[]>; value: Record<string, string[]>};

export default function WorkMetadata({manifest}: {manifest: any}) {
  const context = usePageContext();
  const locale = pageLocale(context);
  const search = localeRoute(context, "search");
  // The labels canopy.yml indexes, as Canopy hands them to its own Metadata.
  const facets: Array<{slug: string; normalized: string}> =
    manifest && Array.isArray(manifest.__canopyMetadataFacets) ? manifest.__canopyMetadataFacets : [];
  const custom: Array<{matchingLabel: Record<string, string[]>; Content: React.ReactElement}> = [];
  const items: Entry[] = [];
  for (const entry of Array.isArray(manifest && manifest.metadata) ? manifest.metadata : []) {
    const labels = asMap(entry && entry.label);
    const values = asMap(entry && entry.value);
    const label = labelIn(labels, locale);
    const value = inLanguage(values, locale);
    if (!labels || !values || !label || !value) continue;
    items.push({label, value});
    const english = (labels.en || labels.none || firstOf(labels).strings)[0];
    const facet = facets.find((f) => f && f.normalized === normalizeLabel(english));
    if (!facet) continue;
    // Canopy files a value under every language it is given in, but the
    // first (English) holds every work: an Italian value links by the
    // English one beside it.
    const indexed = firstOf(values).strings;
    const slugs: Record<string, string> = {};
    firstOf(value).strings.forEach((text, n) => {
      slugs[text] = slug(indexed[n] != null ? indexed[n] : text);
    });
    custom.push({
      matchingLabel: label,
      Content: <FacetLink facet={facet.slug} slugs={slugs} search={search} />,
    });
  }
  const statement = manifest && manifest.requiredStatement;
  const required = statement
    ? {label: labelIn(statement.label, locale), value: inLanguage(statement.value, locale)}
    : null;
  return (
    <>
      {items.length ? <Metadata manifest={manifest} metadata={items} customValueContent={custom} /> : null}
      {required && required.label && required.value ? <RequiredStatement requiredStatement={required} /> : null}
    </>
  );
}
