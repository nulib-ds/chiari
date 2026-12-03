import React from "react";
import {usePageContext} from "./pageContext";
import {workHref} from "./workIndex";

/**
 * The Watch page's projector, drawn in the browser by Projector.client.tsx
 * (registered as ProjectorClient). Here, at build time, each cartridge's
 * work page is found from its Manifest, so the link under the screen holds
 * when the collection retitles the work (see workIndex.ts); a cartridge's
 * own `href` wins. Takes Projector.client.tsx's props.
 *
 * <Projector cartridges={[{manifest: "https://…/manifest.json", work: "Per Arco", by: "Charlotte Moorman", date: "1983"}]} />
 */
export default function Projector({children, ...props}: Record<string, any>) {
  const context = usePageContext();
  const cartridges = Array.isArray(props.cartridges) ? props.cartridges : [];
  const payload = {
    ...props,
    cartridges: cartridges.map((c: any) =>
      c && !c.href && c.manifest ? {...c, href: workHref(context, c.manifest) || undefined} : c
    ),
  };
  // What Canopy writes for a client component: its name, and its props as
  // JSON, which the browser reads back (`<` escaped, so no text ends the script).
  const json = JSON.stringify(payload).replace(/</g, "\\u003c");
  return (
    <div data-canopy-client-component="ProjectorClient">
      <script type="application/json" dangerouslySetInnerHTML={{__html: json}} />
    </div>
  );
}
