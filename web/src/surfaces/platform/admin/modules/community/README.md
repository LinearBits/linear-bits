# Community (`/admin/community`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

- **Community (`/community`).** A grantable module (`community`, legacy resource `feedback`, so the
  `support` role reads and moderates it). Overview tiles count comments (total, live, removed, 7 and
  30 days) and orbit and content reactions, with a most-discussed table. Comments filter by text,
  entity type, status (Live / Removed / All) and profile id; filters, page and the open comment live
  in the URL. The comment sheet shows the body, the author (linked to Accounts only when the viewer
  holds Users view), the entity (a problem links to its learner page; other kinds are plain text)
  and the thread. Remove and Restore both need Community manage (`communityCanManage`); both take a
  reason (≤500 chars) that is audited (`community.comment_delete` / `community.comment_restore`),
  and a wrong state answers 409. Export CSV calls `GET /api/admin/community/export.csv` with the
  current filter; the server writes the export audit row first. Reactions lists orbit shells
  (`locks-in`, `over-the-top`, `hard-to-picture`; memory room and article votes are here) and
  content reactions (scene, animation, game), both sortable
  by total or recent; columns come from the response's `counts` keys, and a row opens the details
  sidebar with its breakdown. A missing table answers `available: false` and renders as not
  installed.
- Community content reactions can be sorted.
