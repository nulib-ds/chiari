/**
 * The sitemap, rewritten from the pages the build wrote.
 *
 *   node app/scripts/sitemap.mts
 *
 * npm runs it after every build (package.json). Canopy lists its own pages and the
 * English work pages, so its sitemap leaves out the Italian work pages (it/opere/) and
 * the Italian search page (it/cerca/), which the site builds from content/it/locale.yml's
 * routes, and it lists both 404 pages, which are marked noindex. This lists every page
 * in site/ that may be indexed: an HTML document without a robots noindex. That leaves
 * out the 404 pages, La Strada's "has moved" forwarders and the search-result.html
 * fragment.
 *
 * The addresses start where Canopy's do, at CANOPY_BASE_URL, read from the sitemap index
 * Canopy wrote; the files keep Canopy's names, sitemap.xml and sitemap-1.xml.
 */

import {readFileSync, readdirSync, unlinkSync, writeFileSync} from "node:fs";

const site = new URL("../../site/", import.meta.url);
const MAX_URLS = 1000;

const index = readFileSync(new URL("sitemap.xml", site), "utf8");
const first = index.match(/<loc>([^<]*)sitemap-1\.xml<\/loc>/);
if (!first) throw new Error("site/sitemap.xml names no sitemap-1.xml: has Canopy changed how it writes the sitemap?");
const base = first[1];

function pages(dir: URL, prefix = ""): string[] {
  return readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    if (entry.isDirectory()) return pages(new URL(`${entry.name}/`, dir), `${prefix}${entry.name}/`);
    return entry.name.endsWith(".html") ? [`${prefix}${entry.name}`] : [];
  });
}

function indexable(path: string): boolean {
  const html = readFileSync(new URL(path, site), "utf8");
  if (!/<html[\s>]/i.test(html)) return false;
  return !/<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html);
}

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const urls = pages(site)
  .filter(indexable)
  .map((path) => `${base}${path}`)
  .sort((a, b) => a.localeCompare(b));

for (const name of readdirSync(site)) {
  if (/^sitemap-\d+\.xml$/.test(name)) unlinkSync(new URL(name, site));
}
const files: string[] = [];
for (let i = 0; i < urls.length; i += MAX_URLS) {
  const name = `sitemap-${files.length + 1}.xml`;
  const rows = urls
    .slice(i, i + MAX_URLS)
    .map((loc) => `  <url>\n    <loc>${escape(loc)}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.5</priority>\n  </url>`);
  writeFileSync(
    new URL(name, site),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`
  );
  files.push(name);
}
const entries = files.map((name) => `  <sitemap>\n    <loc>${escape(base + name)}</loc>\n  </sitemap>`);
writeFileSync(
  new URL("sitemap.xml", site),
  `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</sitemapindex>\n`
);
console.log(`Sitemap: ${urls.length} pages in ${files.length} file${files.length === 1 ? "" : "s"}`);
