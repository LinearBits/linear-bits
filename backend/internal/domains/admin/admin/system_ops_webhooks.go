package admin

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// ---- webhooks --------------------------------------------------------------

var systemWebhookStatuses = map[string]map[string]bool{
	// A null Stripe status is a row from before migration 036 added the column;
	// the receiver treats it as processed, and so does this view.
	"stripe": {"processed": true, "processing": true, "failed": true},
	// Resend receipts are an idempotency ledger: a row exists once processed.
	"resend": {"processed": true},
}

func parseSystemWebhookFilter(providerRaw, statusRaw string) (provider, status string, ok bool) {
	provider = strings.ToLower(strings.TrimSpace(providerRaw))
	if provider == "" {
		provider = "stripe"
	}
	allowed, known := systemWebhookStatuses[provider]
	if !known {
		return "", "", false
	}
	status = strings.ToLower(strings.TrimSpace(statusRaw))
	if status != "" && !allowed[status] {
		return "", "", false
	}
	return provider, status, true
}

type systemWebhookRow struct {
	EventID     string     `json:"event_id"`
	Provider    string     `json:"provider"`
	EventType   string     `json:"event_type"`
	Status      string     `json:"status"`
	Error       string     `json:"error"`
	ProcessedAt *time.Time `json:"processed_at"`
	// DismissedAt/By record an owner dismissing a failed Stripe event so it
	// stops paging (migration 347). By is the operator's email, or their id
	// when the profile has no email; both null until someone dismisses it,
	// and null again once the event fails anew.
	DismissedAt *time.Time `json:"dismissed_at"`
	DismissedBy *string    `json:"dismissed_by"`
}

// webhookDismissColumnsExist reports whether migration 347 has added the
// dismissal columns, so the list keeps working one release behind.
func (h *Handler) webhookDismissColumnsExist(ctx context.Context) (bool, error) {
	var ok bool
	err := h.db.Pool().QueryRow(ctx, `select exists (
  select 1 from information_schema.columns
  where table_schema = 'billing' and table_name = 'stripe_webhook_events' and column_name = 'dismissed_at')`).Scan(&ok)
	return ok, err
}

func (h *Handler) handleSystemWebhooks(w http.ResponseWriter, r *http.Request) {
	if !h.systemReady(w, r) {
		return
	}
	ctx := r.Context()
	q := r.URL.Query()
	provider, status, ok := parseSystemWebhookFilter(q.Get("provider"), q.Get("status"))
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid provider or status")
		return
	}
	search := strings.TrimSpace(q.Get("q"))
	start, end := parsePagination(r)

	var table, statusExpr, errorExpr string
	dismissExpr := "null::timestamptz as dismissed_at, null::text as dismissed_by"
	var err error
	switch provider {
	case "stripe":
		table, err = h.firstExistingTable(ctx, "billing.stripe_webhook_events")
		statusExpr, errorExpr = "coalesce(status, 'processed')", "coalesce(error, '')"
		if err == nil && table != "" {
			var hasDismiss bool
			if hasDismiss, err = h.webhookDismissColumnsExist(ctx); hasDismiss {
				dismissExpr = `w.dismissed_at, (select coalesce(nullif(p.email, ''), p.id::text)
    from public.profiles p where p.id = w.dismissed_by) as dismissed_by`
			}
		}
	default:
		// Moved to the Jobs schema by migration 044; that schema is dropped once
		// the Jobs cutover empties it, so either location (or neither) is normal.
		table, err = h.firstExistingTable(ctx, "public.resend_webhook_events", jobcontract.ResendWebhookEventsTable)
		statusExpr, errorExpr = "'processed'", "''"
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook lookup failed")
		return
	}
	if table == "" {
		writeSystemUnavailable(w, map[string]any{"provider": provider, "summary": map[string]int64{}})
		return
	}

	where := []string{"true"}
	args := []any{}
	add := func(v any) string {
		args = append(args, v)
		return "$" + strconv.Itoa(len(args))
	}
	if status != "" {
		where = append(where, "status = "+add(status))
	}
	if search != "" {
		p := add(likeContains(search))
		where = append(where, "(event_id ilike "+p+` escape '\'`+" or event_type ilike "+p+` escape '\'`+")")
	}
	base := `with e as (select event_id, event_type, ` + statusExpr + ` as status, ` + errorExpr + ` as error,
  processed_at, ` + dismissExpr + ` from ` + table + ` w)
select %s from e where ` + strings.Join(where, " and ")

	var total int
	if err := h.db.Pool().QueryRow(ctx, fmt.Sprintf(base, "count(*)"), args...).Scan(&total); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook count failed")
		return
	}
	listSQL := fmt.Sprintf(base, "event_id, event_type, status, error, processed_at, dismissed_at, dismissed_by") +
		" order by processed_at desc nulls last, event_id desc limit " + add(end-start) + " offset " + add(start)
	rows, err := h.db.Pool().Query(ctx, listSQL, args...)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook list failed")
		return
	}
	defer rows.Close()
	out := []systemWebhookRow{}
	for rows.Next() {
		row := systemWebhookRow{Provider: provider}
		if err := rows.Scan(&row.EventID, &row.EventType, &row.Status, &row.Error, &row.ProcessedAt,
			&row.DismissedAt, &row.DismissedBy); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook list failed")
			return
		}
		row.Error = clipSystemText(row.Error, systemErrorRunes)
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook list failed")
		return
	}
	rows.Close()

	summary := map[string]int64{}
	srows, err := h.db.Pool().Query(ctx, `select `+statusExpr+`, count(*) from `+table+`
  where processed_at >= now() - interval '7 days' group by 1`)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook summary failed")
		return
	}
	defer srows.Close()
	for srows.Next() {
		var s string
		var n int64
		if err := srows.Scan(&s, &n); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook summary failed")
			return
		}
		summary[s] = n
	}
	if err := srows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook summary failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"rows": out, "total": total, "available": true, "provider": provider, "summary": summary,
	})
}

// stripeWebhookClaimLease is how long a 'processing' Stripe claim is live.
// Past it the handler that took it is treated as dead and the next delivery
// may reclaim the row (TryInsertStripeWebhookEvent in db/queries/billing.sql).
const stripeWebhookClaimLease = 15 * time.Minute

// webhookDismissable reports whether an owner may dismiss a Stripe event: a
// failed one, or one stuck 'processing' past its claim lease. A handler that
// crashed mid-apply leaves the second kind, and it paged forever because only
// failed rows could be dismissed. A claim inside its lease may still finish.
func webhookDismissable(status string, processedAt *time.Time, now time.Time) bool {
	switch status {
	case "failed":
		return true
	case "processing":
		return processedAt != nil && now.Sub(*processedAt) > stripeWebhookClaimLease
	}
	return false
}

// handleDismissSystemWebhook marks one failed or stuck Stripe event as seen so
// the backlog alert stops paging for it (opsalert stuckWebhooksQuery skips it).
// The row stays listed and keeps its status and error; only a row
// webhookDismissable accepts can be dismissed, and the event failing again
// clears the dismissal (billing.FailWebhookEvent), so a new failure still pages.
func (h *Handler) handleDismissSystemWebhook(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	eventID := strings.TrimSpace(r.PathValue("id"))
	if eventID == "" || len(eventID) > 255 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid event id")
		return
	}
	ctx := r.Context()
	hasDismiss, err := h.webhookDismissColumnsExist(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook lookup failed")
		return
	}
	if !hasDismiss {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "dismissing webhooks needs migration 347")
		return
	}
	actorID, err := database.ParseUUID(actor.ID)
	if err != nil {
		httputil.WriteErr(w, http.StatusForbidden, "owner profile id invalid")
		return
	}
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook dismiss failed")
		return
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	var status string
	var processedAt, dismissedAt *time.Time
	err = tx.QueryRow(ctx, `
select coalesce(status, 'processed'), processed_at, dismissed_at
  from billing.stripe_webhook_events where event_id = $1 for update`, eventID).Scan(&status, &processedAt, &dismissedAt)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "webhook event not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook dismiss failed")
		return
	}
	if !webhookDismissable(status, processedAt, time.Now()) {
		httputil.WriteErr(w, http.StatusConflict,
			"only a failed webhook event, or one stuck processing past its claim lease, can be dismissed")
		return
	}
	row := systemWebhookRow{Provider: "stripe"}
	if err := tx.QueryRow(ctx, `
update billing.stripe_webhook_events w
   set dismissed_at = coalesce(w.dismissed_at, now()),
       dismissed_by = case when w.dismissed_at is null then $2 else w.dismissed_by end
 where w.event_id = $1
returning w.event_id, w.event_type, coalesce(w.status, 'processed'), coalesce(w.error, ''), w.processed_at,
  w.dismissed_at, (select coalesce(nullif(p.email, ''), p.id::text) from public.profiles p where p.id = w.dismissed_by)`,
		eventID, actorID).Scan(&row.EventID, &row.EventType, &row.Status, &row.Error, &row.ProcessedAt,
		&row.DismissedAt, &row.DismissedBy); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook dismiss failed")
		return
	}
	row.Error = clipSystemText(row.Error, systemErrorRunes)
	if dismissedAt == nil {
		afterJSON, _ := json.Marshal(map[string]any{"dismissedAt": row.DismissedAt, "status": row.Status})
		if err := insertAudit(ctx, tx, actor, r, auditEntry{
			Action: auditUpdate, Resource: "stripe_webhook_events", RecordID: eventID,
			Summary: "Dismissed " + status + " Stripe webhook " + eventID, After: afterJSON,
		}); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError,
				"audit write failed; the webhook was not dismissed", "event", eventID)
			return
		}
	}
	if err := tx.Commit(ctx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook dismiss failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"row": row})
}
