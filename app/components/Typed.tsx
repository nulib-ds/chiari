import React from "react";

/**
 * Text set line for line as typed, for translations whose layout matters as
 * much as their words (inside a <PageSpread>). Write it as a template
 * string so every space, tab and blank line comes through:
 *
 * <Typed>{`
 * First line.
 * Second line, then two blank lines.
 *
 *
 * \x20\x20\x20\x20A line starting with \x20 four times is indented four spaces.
 * Words    with spaces    between them keep them.
 * Left part >> pushed to the right
 * >> a line set flush right
 * _________
 * *A line in italics*
 * `}</Typed>
 *
 * - Each line keeps its own line; a long one wraps with its continuation
 *   indented, so a wrap never looks like one of the author's breaks.
 * - Start an indented line with \t (a tab, to the next stop of 8) or \x20
 *   (one space each, for an exact indent), not typed spaces or tabs: MDX
 *   strips whitespace at the start of a line, even inside the template string.
 * - Blank lines are kept, as many as there are.
 * - A line of underscores is a rule that many characters long. It sits about
 *   a line below the words above it and just over the words below, as on
 *   Chiari's pages; start it with ^ (^_____) to set it right under the words
 *   above instead, like an underline.
 * - A line of just ~ is a stretch of space that pushes the lines after it
 *   down until the last one is level with the bottom of the scan beside it
 *   (in a <PageSpread>, side by side; on a phone it's a blank line).
 * - `>>` sends what follows it to the right margin. On a narrow screen it
 *   drops to the next line, still at the right.
 * - `*…*` sets words in italics.
 */
/** Tab stops every 8 characters, like a typewriter's, as spaces (the type is monospaced). */
function expandTabs(line: string): string {
  let out = "";
  for (const c of line) out += c === "\t" ? " ".repeat(8 - (out.length % 8)) : c;
  return out;
}

/** The text written inside a <Typed>, or anything that holds one. */
function sourceOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(sourceOf).join("");
  if (React.isValidElement(node)) return sourceOf((node.props as {children?: React.ReactNode}).children);
  return "";
}

function linesOf(source: string): string[] {
  // Drop the newline right after the opening backtick and the one before the closing one.
  return source
    .replace(/^\r?\n/, "")
    .replace(/\r?\n[ \t]*$/, "")
    .split(/\r?\n/)
    .map(expandTabs);
}

/**
 * How many characters wide the longest line is, so a layout can make room
 * for every line unwrapped. Words sent right with >> count with a two
 * character gap; markers (*, ^) don't count.
 */
export function typedColumns(node: React.ReactNode): number {
  return linesOf(sourceOf(node)).reduce((most, line) => {
    if (/^\s*(\^?_+|~+)\s*$/.test(line)) return most;
    const at = line.indexOf(">>");
    const text = at === -1 ? line.trimEnd() : `${line.slice(0, at).trimEnd()}  ${line.slice(at + 2).trim()}`;
    return Math.max(most, text.replace(/\*/g, "").length);
  }, 0);
}

export default function Typed({children}: {children?: React.ReactNode}) {
  const lines = linesOf(sourceOf(children));

  const inline = (text: string, key: string) =>
    text.split(/(\*[^*]+\*)/g).map((part, i) =>
      /^\*[^*]+\*$/.test(part) ? <em key={`${key}-${i}`}>{part.slice(1, -1)}</em> : part,
    );

  return (
    <div className="fx-typed">
      {lines.map((line, n) => {
        const key = String(n);
        if (!line.trim()) return <div key={key} className="fx-typed__blank" aria-hidden="true" />;
        if (/^~+$/.test(line.trim())) return <div key={key} className="fx-typed__fill" aria-hidden="true" />;
        const rule = line.trim().match(/^(\^?)(_+)$/);
        if (rule) {
          return (
            <hr
              key={key}
              className={`fx-typed__rule${rule[1] ? " fx-typed__rule--under" : ""}`}
              style={{"--fx-rule-len": rule[2].length} as React.CSSProperties}
            />
          );
        }
        const at = line.indexOf(">>");
        if (at !== -1) {
          const left = line.slice(0, at).trimEnd();
          const right = line.slice(at + 2).trim();
          return (
            <div key={key} className={`fx-typed__line fx-typed__line--split${left ? "" : " fx-typed__line--right"}`}>
              {left ? <span className="fx-typed__left">{inline(left, key + "l")}</span> : null}
              <span className="fx-typed__right">{inline(right, key + "r")}</span>
            </div>
          );
        }
        return (
          <div key={key} className="fx-typed__line">
            {inline(line, key)}
          </div>
        );
      })}
    </div>
  );
}
