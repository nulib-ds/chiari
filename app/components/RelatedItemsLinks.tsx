import React from "react";
import fs from "node:fs";
import path from "node:path";
import {withBasePath} from "@nulib/canopy/base-path";
import {defaultRoute, localeRoute, pageLocale, usePageContext} from "./pageContext";
import {quotes} from "./workLanguage";

/**
 * Keeps a work page's related items in the page's language. Canopy's
 * related-items script draws its strips in the browser from one set of facet
 * files for every language, so on an Italian work page each work linked to
 * its English page, each value's "Vedi tutto" to the English search, the
 * field under each value said "Date", and each work went by its English
 * title. Put it after <RelatedItems>: on a page in another language than the
 * default, it points those links at that language's pages as the strips
 * appear, names the fields in it, and gives each work its title in it where
 * the manifest has one.
 *
 * <RelatedItems iiifContent={props.manifest.id} top={3} />
 * <RelatedItemsLinks />
 */

/** The facet fields (canopy.yml `metadata`), by language. */
const FIELDS: Record<string, Record<string, string>> = {
  it: {Date: "Data", Language: "Lingua", Subject: "Soggetto", Genre: "Genere"},
};

/** Each work's title in this language, by slug, where its manifest gives one, with the site's quotation marks. */
function titlesIn(locale: string): Record<string, string> {
  const titles: Record<string, string> = {};
  try {
    const dir = path.resolve(".cache/iiif/manifests");
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(".json")) continue;
      const label = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")).label || {};
      const title = Array.isArray(label[locale]) ? label[locale][0] : "";
      if (title) titles[file.replace(/\.json$/, "")] = quotes(String(title));
    }
  } catch (_) {}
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
  const titles = routes.length ? titlesIn(locale) : {};
  if (!routes.length && !Object.keys(fields).length) return null;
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
      /* Clover drew the title: change its text in place, so React keeps its node. */
      var title = titles[path.split("/").pop().replace(/\.html$/, "")];
      var text = title && a.querySelector(".clover-items-label-text");
      if (text && text.firstChild && text.firstChild.nodeType === 3) {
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
