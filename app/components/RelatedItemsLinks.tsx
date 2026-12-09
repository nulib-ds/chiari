import React from "react";
import fs from "node:fs";
import path from "node:path";
import {withBasePath} from "@nulib/canopy/base-path";
import {defaultRoute, localeRoute, pageLocale, usePageContext} from "./pageContext";
import {asMap, firstOf, inLanguage, quotes} from "./workLanguage";

/**
 * Keeps a work page's related items in the page's language. Canopy's
 * related-items script draws its strips in the browser from one set of facet
 * files for every language, so on an Italian work page each work linked to
 * its English page, each value's "Vedi tutto" to the English search, the
 * field under each value said "Date", and each work went by the first of
 * its label's languages, English for most works (and Italian for Frammenti
 * di testo, even on English pages). Put it after <RelatedItems>: as the
 * strips appear, it gives each work its title in the page's language, where
 * that differs, and on a page in another language than the default, points
 * those links at that language's pages and names the fields in it.
 *
 * <RelatedItems iiifContent={props.manifest.id} top={3} />
 * <RelatedItemsLinks />
 */

/** The facet fields (canopy.yml `metadata`), by language. */
const FIELDS: Record<string, Record<string, string>> = {
  it: {Date: "Data", Language: "Lingua", Subject: "Soggetto", Genre: "Genere"},
};

/**
 * Each work's title in this language, as its page gives it (inLanguage, with
 * the site's quotation marks), by the title the strips give it: the first of
 * its label's languages (firstOf). Only the titles that differ, and none
 * that two works with the same first title would give different words. Read
 * from the IIIF Collections in Canopy's cache, with every work's label:
 * Canopy saves them before it fetches any Manifest, so on a build with no
 * cache the first work pages have them all too. (Read from the Manifests,
 * as they were, the first work page had one title, the next two, and so
 * on.) The same as workTitles() in content/_app.mdx, for search.
 */
function titlesIn(locale: string): Record<string, string> {
  const titles: Record<string, string> = {};
  const clashes = new Set<string>();
  const has = (key: string) => Object.prototype.hasOwnProperty.call(titles, key);
  try {
    const dir = path.resolve(".cache/iiif/collections");
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(".json")) continue;
      const items = [].concat(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")).items || []);
      for (const item of items as Array<{type?: string; label?: unknown} | null>) {
        if (!item || item.type !== "Manifest") continue;
        const label = asMap(item.label);
        const shown = firstOf(label).strings[0] || "";
        const own = quotes(firstOf(inLanguage(label, locale)).strings[0] || "");
        if (!shown || !own || own === shown) continue;
        if (has(shown) && titles[shown] !== own) clashes.add(shown);
        titles[shown] = own;
      }
    }
  } catch (_) {}
  clashes.forEach((shown) => delete titles[shown]);
  return titles;
}

export default function RelatedItemsLinks() {
  const context = usePageContext();
  const locale = pageLocale(context);
  const routes = [
    [withBasePath(defaultRoute(context, "works")), withBasePath(localeRoute(context, "works"))],
    [withBasePath(defaultRoute(context, "search")), withBasePath(localeRoute(context, "search"))],
  ].filter(([from, to]) => from !== to);
  const fields = FIELDS[locale] || {};
  const titles = titlesIn(locale);
  if (!routes.length && !Object.keys(fields).length && !Object.keys(titles).length) return null;
  const script = `(function () {
  var routes = ${JSON.stringify(routes)};
  var fields = ${JSON.stringify(fields)};
  var titles = ${JSON.stringify(titles)};
  var lang = ${JSON.stringify(locale)};
  function move(path) {
    for (var i = 0; i < routes.length; i++) {
      var from = routes[i][0], to = routes[i][1];
      if (path === from || path.indexOf(from + "/") === 0) return to + path.slice(from.length);
    }
    return path;
  }
  function fix() {
    document.querySelectorAll("[data-canopy-related-items] a[href]:not([data-fx-moved])").forEach(function (a) {
      a.setAttribute("data-fx-moved", "");
      var url = new URL(a.getAttribute("href"), location.href);
      if (url.origin !== location.origin) return;
      var path = move(url.pathname);
      if (path !== url.pathname) a.setAttribute("href", path + url.search + url.hash);
      /* Clover drew the title, the first of the work's label's languages:
         give it the one in this language, changing its text in place, so
         React keeps its node. */
      var text = a.querySelector(".clover-items-label-text");
      var shown = text ? text.textContent : "";
      var title = Object.prototype.hasOwnProperty.call(titles, shown) ? titles[shown] : "";
      if (title && text.firstChild && text.firstChild.nodeType === 3) {
        text.firstChild.nodeValue = title;
        text.setAttribute("lang", lang);
      }
    });
    document.querySelectorAll("[data-canopy-related-items] .clover-items-description:not([data-fx-moved])").forEach(function (p) {
      p.setAttribute("data-fx-moved", "");
      var name = fields[p.textContent.trim()];
      if (name) p.textContent = name;
    });
  }
  new MutationObserver(fix).observe(document.documentElement, {childList: true, subtree: true});
  document.addEventListener("DOMContentLoaded", fix);
})();`;
  return <script dangerouslySetInnerHTML={{__html: script}} />;
}
