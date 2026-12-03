import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import {pageLocale, usePageContext} from "./pageContext";

/** The button's name, by the page's language. */
const LABEL: Record<string, string> = {en: "View larger image", it: "Ingrandisci l’immagine"};

/**
 * The small "view larger" button set in the corner of a picture (a <Plate>
 * with `zoom`). Pressing it, or clicking the picture itself, opens the
 * picture whole in a lightbox (ZOOM_SCRIPT in content/_app.mdx), with the
 * figure's caption under it. The button is what keyboard and screen reader
 * visitors reach; the click on the picture is a shortcut for the mouse.
 */
export function ZoomButton({src, alt, className = ""}: {src: string; alt?: string; className?: string}) {
  const locale = pageLocale(usePageContext());
  return (
    <button
      type="button"
      className={`fx-zoom ${className}`.trim()}
      data-fx-zoom={withBasePath(src)}
      data-fx-zoom-alt={alt || ""}
      aria-haspopup="dialog"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path d="M9.5 2.5h4v4M13.5 2.5l-4.5 4.5M6.5 13.5h-4v-4M2.5 13.5l4.5-4.5" />
      </svg>
      <span className="sr-only" data-fx-zoom-label>
        {LABEL[locale] || LABEL.en}
      </span>
    </button>
  );
}
