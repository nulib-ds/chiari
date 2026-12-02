import React from "react";
import Byline from "./Byline";

/**
 * The page title (`# …` in MDX), followed by the page's byline when its
 * frontmatter has one (see Byline.tsx).
 */
export default function Heading(props: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <>
      <h1 {...props} />
      <Byline />
    </>
  );
}
