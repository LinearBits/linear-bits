package opsalert

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/erpcontract"
)

const (
	// erpItemRepage is how often one stopped item may page. The ERP console
	// keeps listing it in between.
	erpItemRepage = 24 * time.Hour
	// erpItemsNamed bounds the items one page spells out.
	erpItemsNamed = 5
	// erpEventLate is when an undelivered event means delivery has stopped;
	// events normally go out within seconds.
	erpEventLate = 5 * time.Minute
)

func (w *Worker) checkERP(ctx context.Context) {
	if w.erp == nil || w.notifier == nil {
		return
	}
	readCtx, cancel := context.WithTimeout(ctx, checkTimeout)
	ops := w.erp.Operations(readCtx)
	cancel()
	unread := map[string]bool{}
	for _, part := range ops.Unavailable {
		unread[part] = true
	}
	if len(unread) > 0 {
		slog.WarnContext(ctx, "opsalert: ERP operations not fully read", "parts", strings.Join(ops.Unavailable, ","))
	}
	if !unread["dead_letters"] {
		w.checkERPBacklog(ctx, ops.DeadLetters, erpBacklogAlert{
			key:       "erp.dead_letters",
			title:     "ERP events failed for good",
			what:      "ERP event(s) failed every delivery and wait for replay",
			advice:    "The records are saved, but their follow-up did not run. Replay them in Admin → ERP Platform Ops → DLQ.",
			recovered: "No ERP event waits for replay.",
		})
	}
	if !unread["journal_requests"] {
		w.checkERPBacklog(ctx, ops.JournalRequests, erpBacklogAlert{
			key:       "erp.journal_requests",
			title:     "ERP journals are not posting",
			what:      "journal(s) have been refused by the ledger for over an hour",
			advice:    "Usually a closed period or a missing account. Finance retries every five minutes for about four hours; after that the workspace retries on its Period close page.",
			recovered: "No journal waits over an hour.",
		})
	}
	if !unread["jobs"] {
		w.checkERPBacklog(ctx, ops.FailedJobs, erpBacklogAlert{
			key:       "erp.failed_jobs",
			title:     "ERP scheduled job failed",
			what:      "scheduled ERP job(s) failed",
			advice:    "Read the error and run the job again in Admin → ERP Platform Ops → Health.",
			recovered: "The last run of every scheduled ERP job succeeded.",
		})
	}
	if !unread["oldest_event"] {
		w.checkERPEventAge(ctx, time.Duration(ops.OldestEventSeconds*float64(time.Second)))
	}
	if !unread["backup"] {
		w.checkERPBackup(ctx, ops.Backup)
	}
	w.checkERPAudit(ctx, ops.AuditRowsLost)
}

// checkERPBackup pages once a day while the newest good backup is too old.
func (w *Worker) checkERPBackup(ctx context.Context, backup erpcontract.OperationsBackup) {
	const key = "erp.backup_late"
	if !backup.Late {
		w.recoverIfFired(ctx, key, key, "The database has a recent backup again", "The newest good backup is within its limit.")
		return
	}
	w.fired[key] = true
	const daily = key + ".daily"
	if w.notifier.FiredWithinEach(ctx, []string{daily}, erpItemRepage)[daily] {
		return
	}
	newest := "No good backup has ever reported."
	if backup.LastGoodAt != nil {
		newest = fmt.Sprintf("The newest good backup is from %s; it should be less than %d hours old.", backup.LastGoodAt.UTC().Format("2 Jan 2006 15:04 UTC"), backup.LimitHours)
	}
	if backup.LastError != "" {
		newest += " The last try failed: " + backup.LastError + "."
	}
	sent, _ := w.notifier.Notify(ctx, Event{
		Key: key, Severity: SeverityCritical, Title: "The database backup is late",
		Message: newest + " Check the backup job, then Admin → ERP Platform Ops → Health. This pages once a day until a good backup reports.",
	})
	if sent {
		w.notifier.MarkFiredMany(ctx, []string{daily}, "paged in "+key)
	}
}

type erpBacklogAlert struct{ key, title, what, advice, recovered string }

// checkERPBacklog pages for items not paged in the last day, as the Stripe
// check does: one item that stays stopped must not page every half hour.
func (w *Worker) checkERPBacklog(ctx context.Context, backlog erpcontract.OperationsBacklog, alert erpBacklogAlert) {
	if backlog.Count == 0 {
		w.recoverIfFired(ctx, alert.key, alert.key, alert.title+": cleared", alert.recovered)
		return
	}
	w.fired[alert.key] = true
	keys := make([]string, len(backlog.Items))
	for i, item := range backlog.Items {
		keys[i] = alert.key + "." + item.ID
	}
	reported := w.notifier.FiredWithinEach(ctx, keys, erpItemRepage)
	var fresh, named []string
	for i, item := range backlog.Items {
		if reported[keys[i]] {
			continue
		}
		fresh = append(fresh, keys[i])
		if len(named) < erpItemsNamed {
			named = append(named, fmt.Sprintf("%s (since %s)", item.Label, item.Since.UTC().Format("2 Jan 15:04 UTC")))
		}
	}
	if len(fresh) == 0 {
		return
	}
	if more := len(fresh) - len(named); more > 0 {
		named = append(named, fmt.Sprintf("and %d more", more))
	}
	sent, _ := w.notifier.Notify(ctx, Event{
		Key: alert.key, Severity: SeverityCritical, Title: alert.title,
		Message: fmt.Sprintf("%d %s. New: %s. %s Each one pages once a day until it is handled.",
			backlog.Count, alert.what, strings.Join(named, ", "), alert.advice),
	})
	if sent {
		w.notifier.MarkFiredMany(ctx, fresh, "paged in "+alert.key)
	}
}

func (w *Worker) checkERPEventAge(ctx context.Context, age time.Duration) {
	const key = "erp.events_late"
	if age <= erpEventLate {
		w.recoverIfFired(ctx, key, key, "ERP events are flowing again", "No ERP event waits longer than five minutes.")
		return
	}
	w.fired[key] = true
	_, _ = w.notifier.Notify(ctx, Event{
		Key: key, Severity: SeverityCritical, Title: "ERP events are not being delivered",
		Message: fmt.Sprintf("The oldest undelivered ERP event is %s old; events normally go out within seconds. Stock, journals and notifications that follow a document are late. Check the outbox worker in Admin → ERP Platform Ops → Health.", age.Round(time.Minute)),
	})
}

// checkERPAudit counts per replica, like the error collector: only the replica
// that lost rows may say it stopped.
func (w *Worker) checkERPAudit(ctx context.Context, total int64) {
	const key = "erp.audit_lost"
	lost := total - w.lastERPAuditLost
	w.lastERPAuditLost = total
	if lost <= 0 {
		if w.fired[key] {
			if _, err := w.notifier.Recover(ctx, key, "ERP audit log is complete again", "No audit entry was lost during this interval."); err == nil || errors.Is(err, ErrSuppressed) {
				w.fired[key] = false
			}
		}
		return
	}
	w.fired[key] = true
	_, _ = w.notifier.Notify(ctx, Event{
		Key: key, Severity: SeverityCritical, Title: "ERP audit entries are being lost",
		Message: fmt.Sprintf("%d audit entries could not be written on this replica during this interval. Search the log for audit.write_failed.", lost),
	})
}
