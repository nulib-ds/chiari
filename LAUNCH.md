# Launch checklist

For **https://chiari.northwestern.pub**. Audited on December 4, 2026, against a build like the deploy's: 91 pages, of which 16 are English, 45 Italian and 30 English work pages. Old-address forwarders and `search-result.html` are left out of the counts below.

- `[x]` is done, `[ ]` is open.
- **Content** items need wording or a choice from the curators.
- **Code** items can be done in the repo.
- Suonare la città's pages belong to its collaborator; agree changes with them first.

## Crawling and indexing

- [x] `assets/robots.txt` lets crawlers in and names the sitemap.
- [x] Each page's canonical link names its own address on the new domain.
- [x] Both 404 pages say `noindex`. Each also answers at its own address, `/404.html` and `/it/404.html`.
- [ ] Verify the domain in Google Search Console with a DNS TXT record (the `northwestern.pub` zone is in Route 53), then submit `https://chiari.northwestern.pub/sitemap.xml`. **Code**
- [ ] The sitemap misses the 30 Italian work pages (`/it/opere/…`) and the Italian search page (`/it/cerca/`). It also lists both 404 pages. Canopy writes it: fix it upstream, or adjust it after the build. **Code**
- [ ] No page links its other language with `hreflang`, so Google can't tell that `/about/` and `/it/chi-siamo/` are one page in two languages. **Code**
- [ ] The two Translation pages (`/write/translation/`, `/it/scrivere/traduzione/`) hold a heading and nothing else, and no page links to them, yet they are in the sitemap. Finish them, or take them out until they are ready. **Content**

## Titles and meta descriptions

How they are set is in DESIGN.md, under Link previews.

- [x] Every page has a description in its own language, of 160 characters at most. It is the `description` in the page's front matter, and the site's own search shows it under the page's result.
- [x] Each description is the page's own words: its opening sentence, or the sentence that says what the page holds, trimmed. The only words not the page's are joins, such as "marking" for "It marks".
- [x] The home pages' description is from About's first two sentences. A page with none of its own gets the same.
- [x] The search pages are described in their own language (`canopy.yml` for English, `SEARCH_DESCRIPTION` in `content/_app.mdx` for Italian).
- [x] Titles end with the site's name: `Watch | Art is Easy. Giuseppe Chiari at 100`, `Guardare | L’arte è facile. Giuseppe Chiari a 100 anni`. The name is `title` in `canopy.yml`, and `SITE_NAME` in `content/_app.mdx` for Italian.
- [x] The home pages' tabs are the site's name alone. Canopy has no setting for that: `pageTags` hands it a blank title, which it trims away.
- [ ] 30 of 88 titles pass 60 characters, about where a search result cuts a title. The page's own title comes first, so the cut falls in the site's name. **Content**
- [x] The essays' tabs read `Chiari and Fluxus`, `Chiari, Bussotti, and Gruppo 70` and `Chiari and Charlotte Moorman`, and Write's reads `Chiari’s Theoretical Texts` (`meta.title`). Their menu titles are unchanged.
- [ ] Two of those are the pages' headings shortened: Moorman's is "Chiari, Charlotte Moorman, and the Annual Avant-Garde Festivals", and Write's is "Giuseppe Chiari’s Theoretical Texts". Use the full headings if the tabs should match them. **Content**
- [x] Each work page takes its title and description in its own language from its Manifest. Italian work pages had English titles, and every work page ran both languages' summaries together.
- [ ] Some Italian here is not a native speaker's: the search page's description, and the alt texts written for the preview pictures of Play, La Strada and the recordings. Have one read them. **Content**
- [ ] Suonare la città's two pages still say "Blank description" in their front matter. Search engines and previews get the site's description in its place, but the site's own search shows the placeholder. About's colophon has a sentence that would serve: "In Suonare la città, sounds of a city are set over a photograph of Florence as marks of paint marker, and mixed as they are moved." **Content**
- [ ] The site's own search still lists the essays as "et Fluxus", "et Charlotte Moorman" and "et Bussotti, Gruppo 70". It takes the menu title, and Canopy has no separate title for search. **Code**, upstream
- [ ] Works share titles: seven are "Per Arco", three "Art is Easy", two "Teatrino" and two "Chiari-Moorman". The descriptions tell them apart; the titles come from the collection's labels. The three "Art is Easy" tabs read `"Art is Easy" | Art is Easy. Giuseppe Chiari at 100`. **Content**, in the collection
- [ ] Work descriptions are the Manifests' summaries, and most are a few words ("Concert program"). A few have no Italian: the Gondola Happening poster's title and summary, the title of Moorman's Gruppo '70 festival photographs, and the summary of Moorman's Per Arco video. **Content**, in the collection

## Images that unfurl (Open Graph)

- [x] Every page has a preview picture in a card's shape, 1200 × 630 or the widest the source allows, with alt text in the page's language (`og:image:alt`).
  - Home: Chiari with a megaphone. It also stands in on any page that names no picture: Search, the 404 pages, the Translation pages and Suonare la città.
  - About: Chiari at the grand piano. Watch: Chiari at the upright piano, Geneva, 1976.
  - Play: its two screenshots side by side. Write: Chiari's books.
  - Collaborate: John Cage and Chiari, 1992. Fluxus: Patterson, Chiari, Brecht and Vautier, Wiesbaden, 1982. Gruppo 70: the third festival's flyer. Moorman: Moorman performing Per Arco.
  - La Strada keeps the crop of its typescript.
- [x] Work pages show a crop of the work's first image in a card's shape (`WORK_PREVIEWS` in `content/_app.mdx` places each crop). Two had a broken picture, Chiari-Gelmetti and the Per Arco photographs: their images are under 1200 pixels wide, and the image server refuses to enlarge.
- [x] The five recordings, which have no picture, borrow one: the Per Arco score's handwritten title, a photograph of Moorman performing it, and Teatrino's cover.
- [ ] Some of these pictures are on the site by courtesy of their owners: the Archivio Giuseppe Chiari (Home, Watch), Simon Anderson (Fluxus) and a photograph published by Nardini Editore (Collaborate). A preview shows a crop with no credit line. Check that this is within what was agreed. **Content**
- [ ] Suonare la città's pages unfurl with the home page's picture until they name their own (`meta.image` and `meta.imageAlt` in their front matter). **Content**
- [ ] The "Art is Easy" flyer is wider than a card, so sites that crop previews cut its first and last letters. A copy with space above and below would fix it. **Code**
- [ ] Play's picture is cut from the Play page's two screenshots. Cut it again when they are retaken: `app/scripts/previews/crop.py`. **Code**
- [ ] After the deploy, test a few links in LinkedIn's Post Inspector, Facebook's Sharing Debugger and Slack. **Code**

## Structured data (JSON-LD)

- [x] The home page has a schema.org `WebSite` block (from Canopy). Its `name` is the site's, "Art is Easy. Giuseppe Chiari at 100".
- [ ] Give search engines the short name too: `alternateName` "Art is Easy" in that block. Canopy writes the block, so this is a change upstream. **Code**
- [ ] No page says `og:site_name`, which link previews show above a page's title. It can be added in `content/_app.mdx`. **Code**
- [ ] No other page has JSON-LD. A small component in `app/components/` could add: **Code**
  - an `ExhibitionEvent` for the exhibition: name, dates, and organizers ICONE, Università Vita-Salute San Raffaele and Northwestern. The dates are a **content** question.
  - Northwestern University Libraries as the publisher, an `Organization`
  - a `VisualArtwork` or `CreativeWork` on each work page, from its Manifest: name, creator Giuseppe Chiari, date, image, holding institution
- [ ] Google shows no rich result for artworks. What this gains is clearer entities in search, not new result types.
- [ ] Validate with Google's Rich Results Test and the schema.org validator. **Code**

## WebMCP

- [x] On: `webmcp: true` in `canopy.yml`. 88 of 91 pages load Canopy's WebMCP script. The other three are the two old La Strada address forwarders and `search-result.html`. `/api/discovery/index.json` is served on the live site, and names the site by `canopy.yml`'s `title`.
- [ ] Not yet seen working: the browser used for this audit has no `navigator.modelContext`. In a browser with WebMCP turned on (Chrome's WebMCP flag), check that the tools register and answer. **Code**

## Google Analytics

- [ ] Decide on consent first. GA sets cookies, and visitors in the EU (the exhibition has an Italian audience) generally have to agree to analytics cookies. Ask Northwestern's web or privacy office. The options: **Content**
  - a consent banner
  - GA's consent mode
  - cookieless counts from CloudFront's access logs instead
- [ ] Get a GA4 measurement ID, and ask whether Northwestern has a property or Tag Manager container this should join. **Content**
- [ ] Then add Canopy's `<GoogleAnalytics id="G-…" />` to `content/_app.mdx`. The site sets no Content-Security-Policy, so nothing blocks Google's script. **Code**

## Also

- [ ] `package.json`'s `homepage` still names `https://nulib-ds.github.io/chiari/`. **Code**
- [ ] The old address's forwarding page writes the exhibition's name with a colon, "Art is Easy: Giuseppe Chiari at 100" (`.github/workflows/forward-pages.yml`). The site's title has a period, as About does. **Code**
- [ ] The two home pages have no `<h1>`: their first heading is an `<h2>`. Every other page has exactly one. **Code**
- [ ] Old `nulib-ds.github.io/chiari` links forward to the new site (`.github/workflows/forward-pages.yml`), but announcements should give the new address.
