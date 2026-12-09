/**
 * A work's words in the page's language. Canopy builds every language's work
 * pages from content/works/_layout.mdx, and Clover, which draws the label,
 * summary and metadata, picks a manifest's first language (English) at build
 * time, so Italian work pages showed English where the manifest has Italian.
 * These helpers narrow each IIIF language map to the page's language before
 * Clover sees it, falling back to the default language's words, then to any.
 */

export type LanguageMap = Record<string, string[]>;

/** Metadata labels in Italian, for manifests that give them in English only. */
const LABELS: Record<string, Record<string, string>> = {
  it: {
    creator: "Autore",
    contributor: "Collaboratore",
    date: "Data",
    "material type": "Tipo di materiale",
    language: "Lingua",
    genre: "Genere",
    subject: "Soggetto",
    source: "Fonte",
    description: "Descrizione",
    "link to northwestern digital collections": "Collegamento alle Digital Collections della Northwestern",
    attribution: "Attribuzione",
    rights: "Diritti",
  },
};

/**
 * Quotation marks as the site sets them, in both languages: “ ”, with ‘ ’
 * inside them. The catalog writes a few Italian titles and summaries with
 * « » («L'arte è facile»). The same as quotes() in content/_app.mdx.
 */
export function quotes(text: string): string {
  return String(text)
    .replace(/«([^«»]*)»/g, (_, inner: string) => `“${inner.replace(/“([^“”]*)”/g, "‘$1’")}”`)
    .replace(/«/g, "“")
    .replace(/»/g, "”");
}

/** A language map with the site's quotation marks in its strings (quotes). */
export function quoted(map: LanguageMap | null): LanguageMap | null {
  if (!map) return map;
  return Object.fromEntries(Object.entries(map).map(([lang, strings]) => [lang, strings.map(quotes)]));
}

/** A label as Canopy matches it: trimmed, without a trailing colon, lowercase. */
export function normalizeLabel(text: string): string {
  return String(text || "").trim().replace(/[:\s]+$/g, "").toLowerCase();
}

/** Any IIIF value as a language map: a plain string has no language. */
export function asMap(value: unknown): LanguageMap | null {
  if (typeof value === "string") return value ? {none: [value]} : null;
  if (!value || typeof value !== "object") return null;
  const map: LanguageMap = {};
  for (const [key, list] of Object.entries(value as Record<string, unknown>)) {
    const strings = (Array.isArray(list) ? list : [list]).filter((s) => s != null && String(s) !== "").map(String);
    if (strings.length) map[key] = strings;
  }
  return Object.keys(map).length ? map : null;
}

/** The first language in a map and its strings: the language Canopy indexes. */
export function firstOf(map: LanguageMap | null): {lang: string; strings: string[]} {
  const lang = map ? Object.keys(map)[0] : "";
  return {lang: lang || "", strings: (map && lang && map[lang]) || []};
}

/**
 * The map narrowed to one language: the page's, else unmarked strings
 * ("none"), else the default language's, else the first it has.
 */
export function inLanguage(value: unknown, locale: string, fallback = "en"): LanguageMap | null {
  const map = asMap(value);
  if (!map) return null;
  for (const lang of [locale, "none", fallback]) {
    if (map[lang]) return {[lang]: map[lang]};
  }
  const {lang, strings} = firstOf(map);
  return {[lang]: strings};
}

/**
 * A metadata label in the page's language: the manifest's own, where it gives
 * one, else this site's translation of its English, else the English.
 */
export function labelIn(value: unknown, locale: string, fallback = "en"): LanguageMap | null {
  const map = asMap(value);
  if (!map) return null;
  if (map[locale] || locale === fallback) return inLanguage(map, locale, fallback);
  const english = (map[fallback] || map.none || firstOf(map).strings)[0];
  const translated = LABELS[locale] && LABELS[locale][normalizeLabel(english)];
  return translated ? {[locale]: [translated]} : inLanguage(map, locale, fallback);
}
