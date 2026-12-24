# Interview ops (`/admin/interview`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

Interview ops lists durable whiteboard sessions. Rows left `active` with no REST write and no
participant activity for `INTERVIEW_IDLE_DAYS` (7 by default) are ended by the pad API so leftover
guest links stop working, unless a confirmed booking still covers the room. The board stays and an
operator can still reopen the session. The Interview ops grant is sufficient on its own. View reads
the `interview_sessions` and `interview_participants` resources and the scheduling calendar. Manage
adds `PATCH /api/admin/interview/sessions/{id}` — review notes, recommendation, guest link, canvas
lock, and end/reopen, each audited, and no other column; a notes edit carries `expected_notes` (the
text it started from) and answers 409 if the interviewer changed the notes since — and the
scheduling writes under `/api/admin/scheduling/*`. Site Config manage keeps its earlier access to
scheduling. The module does not need a Database grant; the generic resource PATCH stays Database
manage. Linear Apps Admin opens this Learn workbench and preserves session links in the URL. The
selected session is kept as `?open=<id>` and the scheduling tab as `?tab=scheduling`, with its own view in `?section=`. Weekly
availability keeps every time block a day holds, and event-type saves send only the changed fields,
so an archive or link-off save stays allowed while the `interview` flag is off.

- **Interview ops.** Select sessions and End selected (one PATCH per row, summary toast). Event
  types export CSV (walks the filter to 5,000, audited).
- **Interview ops.** Export CSV on sessions (audited through the resource-export route) and
  bookings, current filter, up to 5,000 rows.
