/**
 * The playthrough of La strada as typed, published with the site: a manifest of one
 * canvas, of sound alone, every action heard in the order it was typed, with a chapter
 * for each. It is the same manifest the exhibit makes of the sheet as typed
 * (app/components/LaStrada.client.tsx), from the same code
 * (app/components/la-strada/playthrough.mts), so the two never differ.
 *
 *   node app/scripts/la-strada/playthrough.mts
 *
 * npm runs it before every build and every `npm run dev` (package.json), and its output
 * is kept in the repository too: assets/la-strada/playthrough/original.json, published
 * at https://nulib-ds.github.io/chiari/la-strada/playthrough/original.json. Every other
 * order has a variation instead, which the exhibit's page rebuilds from its address.
 */

import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {ORIGINAL, origin, perform, playthroughAt, playthroughManifest, readScore} from "../../components/la-strada/playthrough.mts";

const root = new URL("../../../", import.meta.url);
const source = JSON.parse(readFileSync(new URL("assets/la-strada/manifest.json", root), "utf8"));

// The ids are where the site is published; nothing needs serving from anywhere else here.
const score = readScore(source, (url) => url);
const performance = perform(score, origin(score), {});
const site = score.base.replace(/[^/]+\/$/, "");
const manifest = playthroughManifest(score, performance, {
  at: playthroughAt(score, null),
  label: "La strada, as typed",
  homepage: `${site}play/la_strada/`,
});

const out = new URL(`assets/la-strada/playthrough/${ORIGINAL}.json`, root);
mkdirSync(new URL(".", out), {recursive: true});
writeFileSync(out, JSON.stringify(manifest, null, 2) + "\n");
console.log(
  `La strada, as typed: ${performance.actions.length} actions, ${performance.duration} s → ${out.pathname.replace(root.pathname, "")}`
);
