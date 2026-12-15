# Articles Studio content

This directory owns the articles shown at `/learn/articles`. It was migrated from Linear Memory;
the Learn build does not import the retired application.

All article and visual work follows [AUTHORING.md](AUTHORING.md) and the local [AGENTS.md](AGENTS.md).
`article-visuals.json` is the cover storyboard for every article; illustrated covers live at
`public/articles/covers/`. The cover is a distinct group scene that previews the route.

Each series has a `series.json` and numbered `NN-slug.md` files. The slug becomes
`/learn/articles/<slug>`; `library` is reserved for the library page and the importer rejects it.
The article importer validates the authored Markdown, then writes each article body as a
**block-editor document** into `src/surfaces/learning/article-studio/generated/` and the public RSS feed. Do
not edit those generated files by hand.

Every article — bundled, problem companion, or written in the Studio and stored in
`studio_articles.article_json` — is a block-editor document at runtime: `doc` holds the same
`{ id, type, content, props }` blocks the Studio's block editor edits. Prose uses the editor's own
blocks (paragraph, headings, lists, quote, image, code, divider); three article blocks carry the
house structure: `article-scene` (a memory room: its props are the scene fields), `article-callout`
(KEY, SUMMARY, TRY, MYTH, EVIDENCE or NOTE with a title, paragraphs and points) and
`article-sources` (the citation list). `src/surfaces/learning/article-studio/articleDocFormat.ts` is the one
definition of the format and is shared by the importer and the app; `docToArticleBlocks` reads a
document back as typed blocks for the house checks, the outline, SEO prerender and Markdown export.
Articles saved in the older typed `blocks` + `sources` shape are upgraded to a document when they
load, and saved as one next time.

Each article also has `scenes/<slug>.json` inside its series folder. Its ordered entries must
cover every `##` main idea exactly once. A scene has a fixed stop number, a walkable room,
a cast member, one visible physical action, a precise meaning, and a recall
question. Its authored illustration lives at `public/articles/scenes/<series>/<slug>-NN.webp`.
At least one room per article also has an interacting `supportCast` and an `interaction` describing
what that actor physically does in the same scene.
The cover lead acts in a strict majority of the route's rooms, as the primary or supporting actor.
The importer rejects missing art, duplicated scenes, and out-of-order scenes. Existing
stop numbers are memory addresses: do not silently renumber them when editing an article.
The reader places a room after each main heading, asks for an inference before showing its
meaning, and offers a recall mode that hides the illustration until the retrieval attempt.

`article-arcs.json` connects those rooms into one argument per article. Author the article's
central question and answer (`bigIdea`), choose a representative interior stop, then give every
stop a short beat and a specific connection to the argument. The
importer requires an arc for every article and a beat for every main heading, in route order.
The reader shows the question and route before the article, then reveals each connection only
after the reader checks the scene's meaning. Review the whole route for a coherent progression:
each room must advance the central answer, not merely illustrate an isolated paragraph.

Article scenes adapt the prime rules in the [Memory Room Grammar](https://github.com/LinearBits/linear-memory-language-oss/blob/main/docs/memory-room-grammar.md): a believable
interior, one focal action with a visible consequence, calm density, universal objects,
no explanatory words inside the illustration, and an explicit cue → attempt → reveal loop.
The character must physically interact with the room and its objects; a static cutout,
floating icon, or arrow diagram is not a memory scene. The article's explanation lives
outside the picture. Cast identity adds variety along the route; it does not encode the idea.
Reuse the existing cast unless a new recurring character has a documented role and canonical
art. Review the image against its `action` and `meaning`: a beautiful scene that suggests the
wrong claim fails review.

From `web/`, run `npm run articles:import` after editing content and
`npm run articles:check` to verify it. The Learn build runs the check.

Each article needs a distinct main memory scene at `public/articles/covers/<slug>.webp` with its
storyboard in `article-visuals.json`. This scene is used for the shelf card, reader cover, and
social image. The `highlightStop` still identifies the interior room that best summarizes the
argument; it is never substituted for the distinct main scene. Existing SVG heroes and their
front-matter `hero_alt` remain authored fallback assets.
Figures live in `public/articles/figures/`. Copy the structure of an existing article for supported
Markdown and callouts: `##` and `###` headings, paragraphs, lists, figures, quotes, and
`> [!KEY]`, `> [!SUMMARY]`, or `> [!TRY]` callouts. Finish with `### Sources` and citation list items.
The importer rejects missing art, scene coverage gaps, and malformed metadata; review generated
blocks when adding a new Markdown pattern.

The public feed is `https://linearbits.com/articles/feed.xml`. Learn's normal SEO generator owns
the site sitemap; the article importer does not replace it.

`/learn/articles` is the front page (`ArticlesLanding.tsx`): a featured story (the one the Studio
marks featured, else the newest) with its inference prompt, "pick up where you left off" for
articles this browser has started, how the articles teach, the latest articles, every series with
its parts and progress, topics and tags, and the RSS feed. `/learn/articles/library` is the library
(`ArticleLibrary.tsx`), a two-column index: a sticky left rail (stats, search, topics, series, sort
and layout) beside a lead story and series shelves. Its view lives in the URL
(`?topic=&series=&tag=&q=&sort=`); a filter link to `/learn/articles?…` from before the front page
existed is redirected to the library. A newest-first sort groups entries by month from each
article's `date`, and both pages are derived from the catalog, so publishing a new essay, series,
or standalone note is a Markdown-only change.

The reader (`ArticleReader.tsx`, prose in `ArticleDocView.tsx`) opens on a centred editorial header
and the cover room with its inference prompt, then a brief with the article's question, the recall
switch and the route of rooms as thumbnails. A sticky reading bar appears once the header scrolls
away (current section, time left, recall). The prose sits beside a rail with the "On this page"
outline, a progress ring and the series. Headings carry a copy-link button, figures open full size,
code blocks copy, and readers can change text size and typeface (kept in this browser). The page
closes with a recall prompt and the next part. Reading progress is remembered per browser for the
front page; nothing about it is sent to the server.
