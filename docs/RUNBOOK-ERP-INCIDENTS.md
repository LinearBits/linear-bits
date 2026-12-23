# Runbook: ERP incidents

What to do when work stops in the ERP. Every condition below pages through
`backend/internal/platform/opsalert`, which reads the mounted ERP in process once a minute and
sends to `OPS_ALERT_WEBHOOK_URL`, else to the contact inbox. Outside production it stays silent
unless `OPS_ALERTS_ALLOW_NONPRODUCTION=true`.

Look first at **Admin → ERP Platform Ops → Health**. *Waiting for a person* lists the same
conditions for every workspace. `GET /workerz` returns them as JSON under `data.stats.operations`;
it needs `Authorization: Bearer $METRICS_BEARER_TOKEN` from anywhere but the server itself.

| Alert key | Meaning |
| --- | --- |
| `erp.dead_letters` | [An event failed for good](#an-event-failed-for-good) |
| `erp.events_late` | [Events are not being delivered](#events-are-not-being-delivered) |
| `erp.journal_requests` | [Journals are not posting](#journals-are-not-posting) |
| `erp.failed_jobs` | [A scheduled job failed](#a-scheduled-job-failed) |
| `erp.audit_lost` | [Audit entries are being lost](#audit-entries-are-being-lost) |

A dead letter, journal or job run pages at most once a day while it waits. A recovery message
follows when the condition clears.

## An event failed for good

A document was saved, but a follow-up step, such as a stock movement, a journal or a message,
failed five times within about two minutes. Nothing retries it any more.

1. Open **DLQ** in ERP Platform Ops. The row shows the event, the workspace and the last error.
2. Fix the cause: often a setting in that workspace, or a bug that needs a deploy.
3. Press **Replay**. Steps that already succeeded are not run again.
4. Delete the row only when the follow-up is no longer wanted. The document keeps missing it.

## Events are not being delivered

The oldest event has waited over five minutes; they normally leave within
`OUTBOX_POLL_INTERVAL_MS` (5 seconds).

1. On **Health**, look at the outbox worker. If it stopped or panicked, read its last error.
2. Search the log for `outbox.` warnings. A database that is out of connections stops delivery.
3. Restart the server. Events are stored in the database, so none is lost, and one that was being
   delivered is picked up again after five minutes.
4. If one kind of event is slow for everyone, look for a slow step that receives it.

## Journals are not posting

A till sale, payroll run or other document asked for a journal and the ledger refused it. The
document itself is complete. Finance retries every five minutes for about four hours.

1. The alert names the kind of document and the workspace. The reason is in
   `journal_post_requests.last_error` for that workspace.
2. The usual causes are a closed period, a missing account or a missing exchange rate. These belong
   to the workspace: tell its accountant.
3. Once fixed, the workspace opens **Finance → Period close** and presses **Retry** next to
   *Till sales waiting to post*. Other kinds post on the next automatic retry; after four hours
   without success they wait for an operator.

A workspace with Finance turned off is not counted: its journals wait on purpose.

## A scheduled job failed

Renewals, revenue recognition, recurring journals, till reconciliation and depreciation run once a
day. A failed run is tried again after 5, 15 and 60 minutes, and the alert starts with the second
failure. A run missed because the server was off is done when it starts.

1. On **Health**, open the job. *Last error* says why it failed.
2. Fix the cause and press **Run now**. The jobs are safe to repeat: they do what is due and skip
   what is done.
3. Without a fix the job runs again the next day and covers the days it missed.

`retention` and `archival` are not retried before their next daily run.

## Audit entries are being lost

The audit log could not store entries, so it has a gap.

1. Search the log for `audit.write_failed` and `audit.queue_full_spill_failed`. They name the
   workspace and the database error.
2. Check the database: disk space, connections and a pending migration.
3. The lost entries cannot be written again. The log lines are what remains of them; keep them.

## A till cannot send its sales

This does not page: the server cannot see a till that is offline. The cashier sees it on the till.

1. The till keeps selling. Its sales wait on that device under **Offline sales**. Do not clear the
   browser data or uninstall the app.
2. Check that the device reaches the app address and that the cashier is still signed in.
3. *Waiting* sales are sent by themselves once the connection is back.
4. *Refused* sales were answered by the server with an error. A manager opens the sale, fixes the
   cause and sends it again, or discards it with a reason. Both are kept in the audit log.
