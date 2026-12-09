/**
 * The stylesheet, named for what it holds, so a build's pages never get an earlier
 * build's styles.
 *
 *   node app/scripts/fingerprint-styles.mts
 *
 * npm runs it after every build (package.json). Canopy writes site/styles/styles.css
 * after every page, and every page links it by that one name. The deploy
 * (deploy-s3.yml) has browsers keep styles for ten minutes and check pages on every
 * visit, so for up to ten minutes after a deploy a visitor could get the new pages with
 * the old styles. This copies the stylesheet to styles.<hash>.css, the first ten hex
 * digits of its SHA-256, and points every page's <link> at the copy. A changed
 * stylesheet gets a new address, which no browser has kept, and nor has CloudFront, which
 * leaves query strings out of its cache key (so styles.css?v=… would not do). The copy
 * sits beside styles.css, so the fonts and pictures it names by relative address
 * resolve as before; styles.css stays too, for anything that still asks for it. The
 * deploy's last sync deletes the copies earlier builds left.
 */

import {createHash} from "node:crypto";
import {readFileSync, readdirSync, writeFileSync} from "node:fs";

const site = new URL("../../site/", import.meta.url);
const css = readFileSync(new URL("styles/styles.css", site));
const name = `styles.${createHash("sha256").update(css).digest("hex").slice(0, 10)}.css`;
writeFileSync(new URL(`styles/${name}`, site), css);

function pages(dir: URL): URL[] {
  return readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    if (entry.isDirectory()) return pages(new URL(`${entry.name}/`, dir));
    return entry.name.endsWith(".html") ? [new URL(entry.name, dir)] : [];
  });
}

// <link rel="stylesheet" href="/styles/styles.css"/>, under any base path.
const link = /(<link\b[^>]*\bhref="[^"]*\/styles\/)styles\.css(")/g;
let linked = 0;
for (const page of pages(site)) {
  const html = readFileSync(page, "utf8");
  const next = html.replace(link, `$1${name}$2`);
  if (next === html) continue;
  writeFileSync(page, next);
  linked += 1;
}
if (!linked) throw new Error("No page links styles/styles.css: has Canopy changed how it links the stylesheet?");
console.log(`Stylesheet: ${name}, linked from ${linked} pages`);
