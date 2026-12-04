import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import Hand from "./Hand";
import Plate from "./Plate";
import {typedColumns} from "./Typed";
import {pageLocale, usePageContext} from "./pageContext";

/** The scan's caption and the transcription's toggle, by the page's language. */
const CAPTION: Record<string, {page: string; pdf: string; original: string}> = {
  en: {page: "The page in Italian", pdf: "Download the PDF", original: "Read the Italian transcription"},
  it: {page: "La pagina originale", pdf: "Scarica il PDF", original: "Leggi la trascrizione in italiano"},
};

/**
 * A scanned page beside its translation, like a book lying open: the scan
 * on the left, shadowed a little like a loose sheet on a table, and the
 * translation typed on the right. A heading names the text and page. The
 * scan opens larger in the lightbox (to read Chiari's original), and a link
 * under it gives the PDF. On narrow screens the scan comes first, then the
 * translation.
 * With layout="stacked" the scan comes first and the translation follows it,
 * on every screen. The spread widens past the reading column, as far as the
 * window allows, until the translation's longest line fits unwrapped.
 *
 * The translation is the children, as Markdown. End a line with a backslash
 * to keep Chiari's line break; a blank line starts a new stanza; `---` on
 * its own line (with blank lines around it) draws one of his rules.
 *
 * Write the alt text to say what the page looks like, not what it says: the
 * translation follows it, so screen readers get the description, then the
 * words.
 *
 * `original` takes a transcription of the page in Chiari's Italian (usually
 * a <Typed> block). It sits under the translation, folded shut in a
 * <details>, so a reader can open it to compare. `lang` names the
 * translation's language when it differs from the page's (on the Italian
 * page, the English translation gets lang="en").
 *
 * <PageSpread work="Trattato di musica" page="85" src="/images/write-3.jpg"
 *   pdf="/images/write-3.pdf" width={1264} height={1676} alt="…">
 * First line of the translation.\
 * Second line.
 * </PageSpread>
 */
export default function PageSpread({
  work,
  page,
  year,
  src,
  pdf,
  width,
  height,
  alt = "",
  headingLevel = 2,
  layout = "beside",
  lang,
  original,
  children,
}: {
  /** The book or text the page comes from; set in italics. */
  work: string;
  /** The page number, as printed. */
  page?: string | number;
  /** Year of the edition, shown in the scan's caption. */
  year?: string | number;
  /** The scan as an image in assets/ (convert the PDF; see the docs above). */
  src: string;
  /** The original PDF, offered as a download under the scan. */
  pdf?: string;
  width?: number;
  height?: number;
  /** What the page looks like. */
  alt?: string;
  /** The heading's level, to fit the page's outline. */
  headingLevel?: 2 | 3 | 4;
  /** "beside": scan and translation side by side (the default). "stacked":
   *  the scan first, then the translation across the reading column. */
  layout?: "beside" | "stacked";
  /** The translation's language, when it isn't the page's. */
  lang?: string;
  /** Chiari's Italian, transcribed; offered folded under the translation. */
  original?: React.ReactNode;
  children?: React.ReactNode;
}) {
  // Named for the scan's file, which is unique on the page even when two
  // pages come from the same book with no page number given.
  const slug = `page-${src.split("/").pop()!.replace(/\.[^.]+$/, "")}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  const caption = CAPTION[pageLocale(usePageContext())] || CAPTION.en;
  return (
    <section
      className={`fx-leaf${layout === "stacked" ? " fx-leaf--stacked" : ""}`}
      aria-labelledby={slug}
      style={
        {
          ...(width && height ? {"--fx-leaf-ratio": String(width / height)} : {}),
          ...(layout === "stacked"
            ? {"--fx-leaf-cols": String(Math.max(typedColumns(children), original ? typedColumns(original) : 0))}
            : {}),
        } as React.CSSProperties
      }
    >
      {/* The book and page, in Chiari's hand: drawn, a book's title needs no
          underline to set it apart. */}
      <Hand as={H} id={slug} size="1.35rem" className="fx-leaf__title" wrap>
        {`${work}${page != null ? `, p. ${page}` : ""}`}
      </Hand>
      <div className="fx-leaf__scan">
        <Plate src={src} alt={alt} width={width} height={height} zoom>
          {caption.page}
          {year ? `, ${year}` : ""}.
          {pdf ? (
            <>
              {" "}
              <a href={withBasePath(pdf)} download>
                {caption.pdf}
              </a>
            </>
          ) : null}
        </Plate>
      </div>
      <div className="fx-leaf__text">
        <div lang={lang}>{children}</div>
        {original ? (
          <details className="fx-leaf__original">
            <summary>{caption.original}</summary>
            <div lang="it">{original}</div>
          </details>
        ) : null}
      </div>
    </section>
  );
}
