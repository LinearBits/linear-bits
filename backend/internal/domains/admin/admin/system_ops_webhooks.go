package admin

import (
	"errors"
	"net/http"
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
		if h.h1.Billing == nil {
			httputil.LogAndWriteErr(w, errH1PortsUnavailable, http.StatusInternalServerError, "webhook lookup failed")
			return
		}
		hasStripe, err := h.h1.Billing.HasStripeWebhookEventsTable(ctx)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook lookup failed")
			return
		}
		if !hasStripe {
			writeSystemUnavailable(w, map[string]any{"summary": map[string]int64{}})
			return
		}
		hasDismiss, err := h.webhookDismissColumnsExist(ctx)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook lookup failed")
			return
		}
		out, total, summary, err := h.querySystemStripeWebhooks(ctx, hasDismiss, status, search, start, end)
		if err != nil {
			var stepErr *systemWebhookStepError
			if errors.As(err, &stepErr) {
				httputil.LogAndWriteErr(w, stepErr.err, http.StatusInternalServerError, stepErr.msg)
				return
			}
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook list failed")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, systemWebhooksListResponse{
			Rows: out, Total: total, Available: true, Provider: provider, Summary: summary,
		})
		return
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

	out, total, summary, err := h.querySystemWebhooks(ctx, provider, table, statusExpr, errorExpr, dismissExpr, status, search, start, end)
	if err != nil {
		var stepErr *systemWebhookStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErr(w, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook list failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, systemWebhooksListResponse{
		Rows: out, Total: total, Available: true, Provider: provider, Summary: summary,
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
	row, err := h.dismissSystemWebhook(ctx, actor, r, eventID, actorID)
	if errors.Is(err, errSystemWebhookNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, err.Error())
		return
	}
	if errors.Is(err, errSystemWebhookNotDismissed) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		var stepErr *systemWebhookStepError
		if errors.As(err, &stepErr) {
			if strings.HasPrefix(stepErr.msg, "audit write failed") {
				httputil.LogAndWriteErr(w, stepErr.err, http.StatusInternalServerError, stepErr.msg, "event", eventID)
				return
			}
			httputil.LogAndWriteErr(w, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "webhook dismiss failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, systemWebhookRowResponse{Row: row})
}
