import React from "react";
import {withBasePath} from "@nulib/canopy/base-path";
import {usePageContext} from "./pageContext";
import {workHref} from "./workIndex";

/**
 * A link in running text to a work's page, in the page's language
 * (/it/works/… on an Italian page), set as any link in copy. Name the work by
 * its IIIF Manifest, the UUID in the Manifest's address, so the link holds
 * when the collection retitles the work (see workIndex.ts). A work missing
 * from the IIIF cache leaves the words unlinked.
 *
 * <WorkLink id="8e00e6da-341a-4ed5-a4a3-d29c4a6958cc">“Art is Easy” text pieces</WorkLink>
 */
export default function WorkLink({id, children}: {id: string; children?: React.ReactNode}) {
  const href = workHref(usePageContext(), id);
  return href ? <a href={withBasePath(href)}>{children}</a> : <>{children}</>;
}
