import React from "react";
import fs from "node:fs";
import path from "node:path";
import Plate from "./Plate";
import {localeRoute, usePageContext} from "./pageContext";
import {workSlug} from "./workIndex";

/**
 * A work from the collection, shown as a plate: its picture from the IIIF
 * image server, with the children as the caption. The picture and the
 * caption together link to the work's page, in the page's language (/it/works/…
 * on an Italian page). Name it by its IIIF Manifest, the UUID in the
 * Manifest's address, as `id`: Canopy names work pages after their titles,
 * so a page's address changes when the collection retitles the work, and
 * its Manifest doesn't (see workIndex.ts). A `slug`, the last part of the
 * page's address (/works/bussotti-cage.html → "bussotti-cage"), still
 * works, until the title changes. Takes <Plate>'s `float` and `floatWidth`;
 * `canvas` picks another of the work's pictures (counting from 1), and
 * `image` picks one by its own ID, the last part of its IIIF Image address,
 * which holds when the collection reorders the work's pictures.
 *
 * <Work id="426cad98-1673-494c-989d-31509a93256f" alt="…">Caption…</Work>
 *
 * Reads the manifest from .cache/iiif at build time; a work missing from the
 * cache draws nothing.
 */

type Picture = {base: string; width: number; height: number; title: string};

function serviceOf(item: any): any {
  const body = item?.items?.[0]?.items?.[0]?.body;
  return Array.isArray(body?.service) ? body.service[0] : body?.service;
}

function pictureOf(slug: string, canvas: number, image?: string): Picture | null {
  try {
    const file = path.resolve(".cache/iiif/manifests", `${slug}.json`);
    const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
    const label = manifest.label || {};
    const title = String((Object.values(label)[0] as string[] | undefined)?.[0] || slug);
    const items = manifest.items || [];
    const pinned = image
      ? items.find((it: any) => String(serviceOf(it)?.id || serviceOf(it)?.["@id"] || "").endsWith(`/${image}`))
      : null;
    if (image && !pinned) console.warn(`[chiari] No picture ${image} in the work ${slug}`);
    const item = pinned || items[canvas - 1];
    const body = item?.items?.[0]?.items?.[0]?.body;
    const service = serviceOf(item);
    const base = service?.id || service?.["@id"];
    const width = body?.width || item?.width;
    const height = body?.height || item?.height;
    return base && width && height ? {base: String(base), width, height, title} : null;
  } catch (_) {
    return null;
  }
}

export default function Work({
  id,
  slug,
  alt = "",
  canvas = 1,
  image,
  float,
  floatWidth,
  children,
}: {
  /** The work's IIIF Manifest: the UUID in its address, or the address. */
  id?: string;
  /** Or its slug, which changes with the work's title. */
  slug?: string;
  /** What the picture shows. */
  alt?: string;
  /** Which of the work's pictures, counting from 1. */
  canvas?: number;
  /** Or which picture by its ID, the last part of its IIIF Image address. */
  image?: string;
  float?: "left" | "right";
  floatWidth?: string;
  children?: React.ReactNode;
}) {
  const works = localeRoute(usePageContext(), "works");
  const name = id ? workSlug(id) : String(slug || "");
  const picture = name ? pictureOf(name, Number(canvas) || 1, image) : null;
  if (!picture) return null;
  // The image server refuses a size larger than the image, so ask for no more.
  const box = (n: number) => `${Math.min(n, picture.width)},${Math.min(n, picture.height)}`;
  const src = `${picture.base}/full/!${box(1600)}/0/default.jpg`;
  return (
    <Plate
      src={src}
      alt={alt}
      href={`${works}/${name}.html`}
      width={picture.width}
      height={picture.height}
      float={float}
      floatWidth={floatWidth}
    >
      {children}
    </Plate>
  );
}
