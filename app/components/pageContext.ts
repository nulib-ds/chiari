import React from "react";

/**
 * The page's Canopy context: its page (`page.locale` among it) and site
 * (`site.routes`, the page's language's routes, and `site.routesDefault`,
 * the default language's). Canopy shares it on globalThis (see
 * getSafePageContext in @nulib/canopy/ui), so a component bundled on its own
 * reads the same one.
 */
export function usePageContext(): any {
  const PageContext = (globalThis as any)[Symbol.for("__CANOPY_PAGE_CONTEXT__")];
  return PageContext ? React.useContext(PageContext) : null;
}

/** The page's language: "en", or "it" for a page under /it/. */
export function pageLocale(context: any): string {
  const locale = context && context.page && context.page.locale;
  return typeof locale === "string" && locale ? locale : "en";
}

/** A route as a root-relative path: Canopy keeps them bare ("it/opere"). */
function rooted(route: unknown, name: string): string {
  const path = typeof route === "string" && route.trim() ? route : name;
  return "/" + path.replace(/^\/+|\/+$/g, "");
}

/**
 * One of the page's routes, `works` or `search`, as its language's
 * locale.yml gives it (/it/opere on an Italian page), else the default.
 */
export function localeRoute(context: any, name: "works" | "search"): string {
  const routes = context && context.site && context.site.routes;
  return rooted(routes && routes[name], name);
}

/** The same route in the default language (/works, /search). */
export function defaultRoute(context: any, name: "works" | "search"): string {
  const routes = context && context.site && context.site.routesDefault;
  return rooted(routes && routes[name], name);
}
