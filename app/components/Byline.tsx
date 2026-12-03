import React from "react";

/**
 * The article's byline, set from the page's frontmatter under `meta`:
 *
 *   ---
 *   title: Write
 *   meta:
 *     byline: Page and translations by Tanya Landau
 *   ---
 *
 * Write it role first ("Text by …", "Page and translations by …"), in the
 * page's own language. A page without one shows nothing.
 *
 * Each name is underlined with a paint-marker stroke, its color picked at
 * random on every load (blue, green or yellow, never the same twice
 * running). The names are what follows the first "by" (or Italian "di"/"da"),
 * split at "and"/"e" and commas: "Text by Ann Lee and Bo Ray" marks two.
 * To mark other words, put the names in square brackets:
 * "Translated by [Ann Lee], edited by [Bo Ray]".
 *
 * Every `# Heading` at the top of a page gets it automatically, set under
 * the title (see Heading.tsx). A page whose title is hidden
 * (`<h1 className="sr-only">`) places `<Byline />` itself, after that title.
 */
export function bylineOf(context: any): string {
  const value = context && context.page && context.page.meta && context.page.meta.byline;
  return typeof value === "string" ? value.trim() : "";
}

export function usePageContext(): any {
  const PageContext = (globalThis as any)[Symbol.for("__CANOPY_PAGE_CONTEXT__")];
  return PageContext ? React.useContext(PageContext) : null;
}

type Part = {text: string; name: boolean};

/** The byline cut into plain text and names. */
export function partsOf(byline: string): Part[] {
  if (/\[[^\]]+\]/.test(byline)) {
    return byline
      .split(/(\[[^\]]+\])/)
      .filter(Boolean)
      .map((text) =>
        text.startsWith("[") && text.endsWith("]")
          ? {text: text.slice(1, -1), name: true}
          : {text, name: false}
      );
  }
  const by = /^(.*?\b(?:by|di|da))\s+(.+)$/i.exec(byline);
  if (!by) return [{text: byline, name: false}];
  const parts: Part[] = [{text: `${by[1]} `, name: false}];
  by[2].split(/(,\s*|\s+(?:and|e|&)\s+)/i).forEach((text, n) => {
    if (text) parts.push({text, name: n % 2 === 0});
  });
  return parts;
}

// Gives each marked name a paint color at random, never the same as the
// name before it; without the script they stay blue. Pink is the links'
// underline, so a name is never marked in it.
const COLOR_SCRIPT = `(function () {
  var colors = ["blue", "green", "yellow"];
  var last = "";
  document.querySelectorAll(".fx-byline__name").forEach(function (name) {
    var color;
    do { color = colors[Math.floor(Math.random() * colors.length)]; } while (color === last);
    last = color;
    name.className = name.className.replace(/fx-mark--\\w+$/, "fx-mark--" + color);
  });
})();`;

export default function Byline() {
  const byline = bylineOf(usePageContext());
  if (!byline) return null;
  return (
    <>
      <p className="fx-byline">
        {partsOf(byline).map((part, n) =>
          part.name ? (
            <span key={n} className="fx-byline__name fx-mark fx-mark--underline fx-mark--blue">
              {part.text}
            </span>
          ) : (
            <React.Fragment key={n}>{part.text}</React.Fragment>
          )
        )}
      </p>
      <script dangerouslySetInnerHTML={{__html: COLOR_SCRIPT}} />
    </>
  );
}
