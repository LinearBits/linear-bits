# Articles Studio

`web/src/surfaces/learning/article-studio/` is the Learn surface for writing and publishing
articles. Article format, assets and importer rules are in
[the articles authoring guide](../../../../content/articles/AUTHORING.md); repository boundaries are in
[the architecture](../../../../../docs/ARCHITECTURE.md).

Learn owns the Articles Studio in `web/src/surfaces/learning/article-studio/`. Articles Studio is in
an admin preview: only the platform owner and delegated admins may see its navigation, open its
routes, or use `/api/articles*`; support, editor, members, guests, and impersonated sessions cannot.
Video Creatives and YouTube Studio script authoring have been cut from `web` (they live in the
sibling `../linear-video` studio repository), while the backend
`/api/studio/youtube/*` and `/api/admin/youtube/*` routes remain in `backend/` for compatibility and
article publishing. Article publishing stays in Articles admin at `/admin/articles`; its shared
catalog is separate from private drafts. Direct `/learn/articles/:slug` links remain read-only for
published articles and gate review/unpublished drafts. `/learn/articles` is the articles front page,
`/learn/articles/library` the filterable library, and every article body is a block-editor document
(see `web/content/articles/README.md`).

The library remembers the selected order in the URL. Choose reading order, newest first, title,
or reading time in either direction. Filtered results show the total reading time for that list.

Article Markdown and public art live under `web/content/articles/` and `web/public/articles/`.

The studio catalog searches across titles, topics, tags, patterns, invariants and Current story notes.
Choose a sort order for this browser. Press Down in search to focus the first result, then use Up,
Down, Home or End to move between cards. Enter opens the selected card or the sole search match.

The side outline searches section headings while leaving the article visible. Use the arrows to
move between sections or copy the current section's link.

## Article templates

`articleStarterTemplates.ts` lists the structures a new article can start from, and
`templates/structures*.ts` holds their text. A structure is a whole article in the composer's own
block format: a hook, one memory room under each `##` section, a summary and a recall test. Its
variables (the concept, the reader, the level and what each structure needs) are filled in the
picker, and lines in italics are notes for the writer to replace. `templates/articleTemplates.test.ts`
fills every structure at every level and runs it through `articleContractChecks.ts`, so a new one
has to meet [the authoring guide](../../../../content/articles/AUTHORING.md) before it ships.

**Save as template** keeps the parts of an open article that the writer picks. Body text is left out
when the article is longer than a template may be. Text such as `{{concept}}` typed into an article
becomes a field to fill in the next time. Both dialogs load when they are opened, not with the
composer.
