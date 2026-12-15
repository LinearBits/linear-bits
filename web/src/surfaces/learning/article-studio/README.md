# Articles Studio

`web/src/surfaces/learning/article-studio/` is the Learn surface for writing and publishing
articles. Article format, assets and importer rules are in
[the articles authoring guide](../../../../content/articles/AUTHORING.md); repository boundaries are in
[the architecture](../../../../../docs/ARCHITECTURE.md).

Learn owns the Articles Studio in `web/src/surfaces/learning/article-studio/`. Articles Studio is in
an admin preview: only the platform owner and delegated admins may see its navigation, open its
routes, or use `/api/articles*`; support, editor, members, guests, and impersonated sessions cannot.
Video Creatives and YouTube Studio script authoring have been cut from `web` (formerly in
`linear-apps/linear-video`, now archived outside the active workspace), while the backend
`/api/studio/youtube/*` and `/api/admin/youtube/*` routes remain in `backend/` for compatibility and
article publishing. Article publishing stays in Articles admin at `/admin/articles`; its shared
catalog is separate from private drafts. Direct `/learn/articles/:slug` links remain read-only for
published articles and gate review/unpublished drafts. `/learn/articles` is the articles front page,
`/learn/articles/library` the filterable library, and every article body is a block-editor document
(see `web/content/articles/README.md`).

Article Markdown and public art live under `web/content/articles/` and `web/public/articles/`.
