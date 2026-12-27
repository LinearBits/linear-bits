# Articles admin (`/admin/articles`)

The server side is `backend/internal/domains/admin/youtubestudio/`. Console access rules are in
[docs/ADMIN-CONSOLE.md](../../../../../../../../docs/ADMIN-CONSOLE.md); article authoring is in
[web/content/articles/AUTHORING.md](../../../../../../../content/articles/AUTHORING.md).

Articles is an admin preview for the platform owner and delegated admins. Article publishing is at
`/admin/articles`; account-owned drafts never enter that shared catalog. The article reader and
published-article API are also admin-gated, and article URLs are omitted from public SEO assets and
the RSS feed. Video Creatives and YouTube Studio script authoring were cut from `web` (they live in
the sibling `../linear-video` studio repository).

Article publishing lives at `/admin/articles`, backed by `crm_ops.documents` (`doc_origin = 'studio_article'`) and
`/api/admin/youtube/articles/*` (Video Creatives and YouTube Studio script authoring were cut from `web`
into the sibling `../linear-video` studio repository). Its article lifecycle, staged notes, and reader integration
are available only to admins. Account-owned article and resource drafts
(`/api/studio/youtube/documents/*`) are no longer opened from Learn; they never reach the shared
catalog. The shared resource catalog remains editable in the **Shared resources** tab of
`/admin/articles`. The editor and reader use the configured Pad API origin, including when the Learn
frontend and Pad API run on separate local ports. **Archive** hides an article or shared link from
the working list and keeps it under the **Archived** filter until restored; nothing is deleted. An
article's archive rides in `article_json` (`isArchived`/`archivedAt`, sent as `isArchived` on the
PATCH status or PUT route), leaves the Current story, and never changes the publish status or
`publishedAt`, so a published article stays readable. A link's archive is
`youtube_studio_resources.archived_at` (`archived` on the PUT route); a library re-seed never clears
it. Creating, editing, seeding, and deleting a shared link each write a `youtube_studio_resources`
audit row; a re-seed that changes nothing writes none.
