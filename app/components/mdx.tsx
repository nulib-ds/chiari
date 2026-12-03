/**
 * Replace the examples with your own components or add new ones. You
 * may also import components from dependencies and re-export them here.
 */

// Map SSR-safe components to be rendered at build time and used in MDX files
export const components = {
  Example: './Example.tsx',
  Mark: './Mark.tsx',
  FeaturedWorks: './FeaturedWorks.tsx',
  FeaturedWork: './FeaturedWork.tsx',
  Plate: './Plate.tsx',
  Work: './Work.tsx',
  Splash: './Splash.tsx',
  Beside: './Beside.tsx',
  Figure: './Figure.tsx',
  Logo: './Logo.tsx',
  InkButton: './InkButton.tsx',
  PageSpread: './PageSpread.tsx',
  Typed: './Typed.tsx',
  Portrait: './Portrait.tsx',
  PlatePair: './PlatePair.tsx',
  Hand: './Hand.tsx',
  LocaleString: './LocaleString.tsx',
  Byline: './Byline.tsx',
  WorkHeader: './WorkHeader.tsx',
  WorkMetadata: './WorkMetadata.tsx',
  RelatedItemsLinks: './RelatedItemsLinks.tsx',
  Partners: './Partners.tsx',
  PlayChoices: './PlayChoices.tsx',
  // `# Title` in MDX: the title, then the page's byline.
  h1: './Heading.tsx',
};

// Map browser-only components to their source files; the builder bundles
// them separately and hydrates placeholders at runtime.
export const clientComponents = {
  SearchFilterLabel: './SearchFilterLabel.client.tsx',
  ExampleClient: './Example.client.tsx',
  StoryMapJS: './StoryMapJS.client.tsx',
  LaStrada: './LaStrada.client.tsx',
  LaStradaDebug: './LaStradaDebug.client.tsx',
  SuonareLaCitta: './SuonareLaCitta.client.tsx',
  Projector: './Projector.client.tsx',
};
