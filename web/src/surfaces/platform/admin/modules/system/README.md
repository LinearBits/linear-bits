# System (`/admin/system`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

- **System (`/system`)** is owner-only. All routes under `/api/admin/system/*` are read-only:
  Overview (migration state against the binary, mail and booking outbox backlog, problem-stats
  refresh, platform report runs, seed checksums, recent ops alerts), Mail (outbox rows with a 7-day
  status summary; bodies and unsubscribe links are never returned), Webhooks (Stripe and Resend
  receipts; payloads are never returned), Alerts (`ops_alert_events`) and AI spend (cost by feature,
  model and day over 7, 30 or 90 days). A missing table answers `available: false`. Workers report
  only what they write to tables; there is no live worker heartbeat.
- **System.** Mail, Webhooks, Alerts and AI spend export CSV. Alerts carry `acknowledgedAt` /
  `acknowledgedBy`; Acknowledge per row
  (`POST /api/admin/system/alerts/{key}/acknowledge`, owner-only, audited) and an "Unacknowledged
  only" filter (`?unacknowledged=1`; an alert that fires again after its acknowledgement counts as
  unacknowledged). A failed Stripe webhook that Stripe can no longer resend, or one stuck
  `processing` past its 15-minute claim lease, has Dismiss in its detail sheet
  (`POST /api/admin/system/webhooks/{id}/dismiss`, owner-only, audited): the row
  stays listed with a dismissed badge, stops paging, and the dismissal clears if the event fails
  again.

## AI spend guards

Platform AI guards with an enabled monthly or per-account daily ceiling refuse new paid calls when
their ledger is missing or unreadable. The API reports a temporary AI outage; ordinary browsing and
editing do not depend on this check. Personal provider keys retain their separate routing. Platform
clients reserve an estimated maximum before **each HTTP attempt**, including retries, using a
PostgreSQL transaction lock across replicas. Studio also reserves its per-account daily budget
before reserving the platform budget, returning the daily hold if the platform refuses the attempt.
Responses with usage settle the hold to actual token counts; a known pre-generation rejection
releases it. Timeouts, disconnects, missing usage, and failed settlement retain the estimate, rather
than allowing a retry to spend the same budget again. Late daily settlements cannot reduce the next
day's budget.

`ai_usage_ledger.usage_status` is `reserved`, `uncertain`, or `recorded`. Cost
totals include held estimates as well as recorded usage. Uncertain rows must be reconciled with
provider usage; never release them solely because they are old. Requests are budgeted in the UTC
month in which they start. Token pricing is still an estimate: keep `AI_PRICE_OVERRIDES_JSON`
current and reconcile provider invoices. Unknown model rates fall back to the conservative price
table rather than a verified provider quote. Deploy the migrations before the backend, and replace
all old backend replicas before relying on reservation enforcement; legacy clients can still perform
unreserved calls.
