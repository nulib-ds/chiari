import fs from "node:fs";
import path from "node:path";
import {localeRoute} from "./pageContext";

/**
 * Works by their IIIF Manifest, for the components that show or link to one
 * (Work, WorkLink, Projector). Canopy names a work's page after the work's
 * title (/works/per-arco-3.html), numbering works that share one, so the
 * address changes when the collection retitles a work, or retitles another
 * to the same title; the Manifest stays. Name a work by the UUID in its
 * Manifest's address
 * (…/manifest/fe93e84d-8d79-4f01-9bd4-2c5892b70bd1/manifest.json), or by
 * the whole address.
 *
 * Read at build time from .cache/iiif/index.json, which Canopy writes as it
 * fetches the collection, before it renders the pages. A work missing from
 * it is reported in the build's log.
 */

type Entry = {id: string; slug: string};

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function works(): Entry[] {
  try {
    const index = JSON.parse(fs.readFileSync(path.resolve(".cache/iiif/index.json"), "utf8"));
    const byId = Array.isArray(index && index.byId) ? index.byId : [];
    return byId
      .filter((e: any) => e && e.type === "Manifest" && e.id && e.slug)
      .map((e: any) => ({id: String(e.id), slug: String(e.slug)}));
  } catch (_) {
    return [];
  }
}

/** The slug of the work whose Manifest is `ref` (its UUID or address), or "". */
export function workSlug(ref: string): string {
  const key = String(ref || "").trim();
  if (!key) return "";
  const uuid = (key.match(UUID) || [])[0];
  const found = works().find((e) => e.id === key || (uuid && e.id.includes(`/${uuid}/`)));
  if (!found) console.warn(`[chiari] No work in the IIIF cache for ${key}`);
  return found ? found.slug : "";
}

/**
 * The work's page in the page's language (/it/opere/… on an Italian page),
 * root-relative and without the base path, or "" for a work not found.
 */
export function workHref(context: any, ref: string): string {
  const slug = workSlug(ref);
  return slug ? `${localeRoute(context, "works")}/${slug}.html` : "";
}
