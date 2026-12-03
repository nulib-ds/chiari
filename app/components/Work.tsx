import React from "react";
import fs from "node:fs";
import path from "node:path";
import Plate from "./Plate";
import {localeRoute, usePageContext} from "./pageContext";

/**
 * A work from the collection, shown as a plate: its picture from the IIIF
 * image server, with the children as the caption. The picture and the
 * caption together link to the work's page, in the page's language (/it/works/…
 * on an Italian page). Name it by its slug, the last part of its
 * work page's address (/works/bussotti-cage.html → "bussotti-cage"). Takes
 * <Plate>'s `float` and `floatWidth`; `canvas` picks another of the work's
 * pictures (counting from 1).
 *
 * <Work slug="bussotti-cage" alt="…">Caption…</Work>
 *
 * Reads the manifest from .cache/iiif at build time; a work missing from the
 * cache draws nothing.
 */

type Picture = {base: string; width: number; height: number; title: string};

function pictureOf(slug: string, canvas: number): Picture | null {
  try {
    const file = path.resolve(".cache/iiif/manifests", `${slug}.json`);
    const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
    const label = manifest.label || {};
    const title = String((Object.values(label)[0] as string[] | undefined)?.[0] || slug);
    const item = (manifest.items || [])[canvas - 1];
    const body = item?.items?.[0]?.items?.[0]?.body;
    const service = Array.isArray(body?.service) ? body.service[0] : body?.service;
    const base = service?.id || service?.["@id"];
    const width = body?.width || item?.width;
    const height = body?.height || item?.height;
    return base && width && height ? {base: String(base), width, height, title} : null;
  } catch (_) {
    return null;
  }
}

export default function Work({
  slug,
  alt = "",
  canvas = 1,
  float,
  floatWidth,
  children,
}: {
  slug: string;
  /** What the picture shows. */
  alt?: string;
  /** Which of the work's pictures, counting from 1. */
  canvas?: number;
  float?: "left" | "right";
  floatWidth?: string;
  children?: React.ReactNode;
}) {
  const works = localeRoute(usePageContext(), "works");
  const picture = pictureOf(slug, Number(canvas) || 1);
  if (!picture) return null;
  // The image server refuses a size larger than the image, so ask for no more.
  const box = (n: number) => `${Math.min(n, picture.width)},${Math.min(n, picture.height)}`;
  const src = `${picture.base}/full/!${box(1600)}/0/default.jpg`;
  return (
    <Plate
      src={src}
      alt={alt}
      href={`${works}/${slug}.html`}
      width={picture.width}
      height={picture.height}
      float={float}
      floatWidth={floatWidth}
    >
      {children}
    </Plate>
  );
}
