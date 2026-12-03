import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import {seeded} from "./roughLines";

/**
 * A link set as a button, like La Strada's Start: a slab of ink with a
 * hand-drawn edge and the words typed in paper white, and the pink arrow a
 * linked caption ends in coming out of its right edge. The type is
 * monospaced, so the slab is drawn at build time to fit its words; each label
 * draws its own edge, the same on every load. Long labels wrap on narrow
 * screens and the slab stretches to fit.
 *
 * <InkButton href="/collaborate/chiari_fluxus">Chiari and Fluxus</InkButton>
 */

/** Drawing units per em. */
const U = 10;
/** Courier's advance, in ems. */
const ADVANCE = 0.6;
/** Padding left and right and the slab's height, in ems (matches custom.css).
 * The right keeps room for the arrow's tail, as a linked caption does. */
const PAD_L = 1.1;
const PAD_R = 2.85;
const HEIGHT = 2.1;

function text(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  if (React.isValidElement(node)) return text((node.props as {children?: React.ReactNode}).children);
  return "";
}

function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h;
}

/** A filled rectangle whose sides waver a little and whose corners land a little off. */
function slab(label: string, w: number, h: number): string {
  const rand = seeded(hash(label));
  const wob = (n: number) => (rand() * 2 - 1) * n;
  const pts: [number, number][] = [];
  const side = (ax: number, ay: number, bx: number, by: number, along: number) => {
    const n = Math.max(2, Math.round(along / (U * 1.2)));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      pts.push([ax + (bx - ax) * t + wob(0.35), ay + (by - ay) * t + wob(0.35)]);
    }
  };
  const c = () => wob(1.1);
  const tl: [number, number] = [c(), c()];
  const tr: [number, number] = [w + c(), c()];
  const br: [number, number] = [w + c(), h + c()];
  const bl: [number, number] = [c(), h + c()];
  side(tl[0], tl[1], tr[0], tr[1], w);
  side(tr[0], tr[1], br[0], br[1], h);
  side(br[0], br[1], bl[0], bl[1], w);
  side(bl[0], bl[1], tl[0], tl[1], h);
  return "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") + "Z";
}

export default function InkButton({href, children}: {href: string; children?: React.ReactNode}) {
  const label = text(children).trim();
  const w = (label.length * ADVANCE + PAD_L + PAD_R) * U;
  const h = HEIGHT * U;
  const m = 2;
  return (
    <a className="fx-ink-button" href={withBasePath(href)}>
      <svg
        className="fx-ink-button__slab"
        viewBox={`${-m} ${-m} ${w + 2 * m} ${h + 2 * m}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path d={slab(label, w, h)} />
      </svg>
      <span className="fx-ink-button__label">{children}</span>
    </a>
  );
}
