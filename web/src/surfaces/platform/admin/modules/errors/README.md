# Error reporting (`/admin/errors`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).
The server-side collector and report scrubbing are in
[backend/internal/domains/admin/clienterror/README.md](../../../../../../../backend/internal/domains/admin/clienterror/README.md).

- **Error reporting (`/admin/errors`).** A dedicated Platform module (Site Config manage) provides a
  searchable browser/backend inbox, release search, status filters, and private source-map uploads.
  The Overview keeps a compact view of the same groups. Groups carry a triage `status` (open /
  resolved / muted, table `client_error_triage`) and `note`; the list filters by
  status (open by default, `?status=`), and Resolve / Mute / Reopen take an optional note
  (`POST /api/admin/client-errors/{fingerprint}/triage`, Site Config manage, audited). CSV of the
  loaded groups. A resolved group reopens on its next inserted report; muted groups
  stay muted, and recurrence preserves the operator note.
- **Source maps.** Private source maps
  upload through `POST /api/admin/error-source-maps/{release}/{asset}` (Site Config
  manage, audited, 8 MiB per map). Maps are immutable per release and asset; details translate only
  frames from that exact release and preserve the raw stack when a matching map is unavailable.
