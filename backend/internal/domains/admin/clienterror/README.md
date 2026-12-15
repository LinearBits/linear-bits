# Client and backend error reports

This package stores the reports the admin console's **Error reporting** module triages; the
console side is in
[web/src/surfaces/platform/admin/modules/errors/README.md](../../../../../web/src/surfaces/platform/admin/modules/errors/README.md).

## Backend collector

Backend error logs, recovered panics, and
unexpected HTTP 5xx also enter this inbox without a Sentry DSN through a bounded asynchronous
collector. Typed slog causes named `error` or `err` use the same cancellation filter and error
detail handling. Collector writes are scrubbed and capped like browser reports; stdout remains
available when storage fails. The collector retains a failed write for up to five minutes with
bounded backoff when PostgreSQL confirms it did not commit, including connection failures during a
restart or a timeout acquiring a pooled connection before any insert was sent. Its 128-report
queue remains bounded; shutdown allows three seconds to drain. Backend reports retain their
original capture time in `occurred_at` across queuing and retries; `received_at` still records
database arrival for inbox ordering and retention. Ambiguous writes and permanent failures are not
retried, and exhausted or overflowing reports still increment the dropped-report alert. The
existing ops worker alerts on 20 open browser or backend reports in five minutes using its
configured delivery, persisted debounce, and recovery notifications.

## Scrubbing

`POST /api/client-errors` scrubs every report before storing it, whatever the client did: URLs
lose their query, fragment and userinfo, the segment after a token path segment (`manage`, `book`,
`token`, `guest`, `invite`, `reset`, …; `tokenPathSegments` in
`backend/internal/domains/admin/clienterror/sanitize.go`) becomes `:token`, and email addresses become
`[email]`.
