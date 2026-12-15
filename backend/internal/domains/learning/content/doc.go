// Package content serves the learning catalog API.
//
// Public reads (no auth):
//
//	GET /api/content/catalog
//	GET /api/content/catalog?view=index — the learner app's slim projection (catalog_index.go)
//	GET /api/content/browse   — tracks + categories (Postgres; JSON embed fallback)
//	GET /api/content/patterns — reusable pattern cards
//	GET /api/content/items/{id} — per-item including lesson_body (lazy)
//	GET /api/content/checkpoints/{id} — published questions and explanations
//	POST /api/content/checkpoints/{id}/answer — one Pattern Quest answer checked (practice only)
//	GET /api/content/problems/{id}
//	GET /api/content/problems/{id}?view=brief — statement fields only (no svg, extra, solutions, or quiz)
//
// Admin reads + CRUD (is_admin required):
//
//	GET  /api/content/admin/catalog
//	GET  /api/content/admin/courses — each course's source pack and live counts
//	GET  /api/content/admin/browse
//	GET  /api/content/admin/patterns
//	GET  /api/content/admin/problems/{id}
//	GET  /api/content/admin/items/{id}/revisions
//	POST/PUT/DELETE /api/content/{courses,topics,items,problems,questions}[/{id}]
//	POST/PUT/DELETE /api/content/browse/{tracks,categories}[/{id}]
//	POST/PUT/DELETE /api/content/patterns[/{id}]
//	POST /api/content/{type}/{id}/archive|unarchive
//	POST /api/content/items/{id}/reorder  { "delta": -1|1 }
//	POST /api/content/items/{id}/publish|unpublish
//
// Postgres is the source of truth. Soft-archive via archived_at cascades to
// children (course→topics→items; topic→items; item→exclusive problem+quiz;
// problem→quiz). Hard DELETE cascades through FKs. TSX simulators remain code,
// linked by plugin_id.
package content
