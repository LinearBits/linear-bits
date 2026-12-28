package admin

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// The System module's read surface: outbound mail, webhook receipts, the state
// background workers leave behind, operator alerts and AI spend. Every one of
// these tables was written by the platform and read by nothing an operator
// could open, so "did the digest go out?" and "why did that Stripe event fail?"
// were psql questions.
//
// Owner-only and read-only. No route returns a body, a payload, a lease or
// claim token, a dedupe key or an unsubscribe URL: rows carry identifiers,
// state, timestamps and a clipped error, which is what diagnosing needs.

const (
	systemErrorRunes   = 300
	systemSubjectRunes = 200
	systemMessageRunes = 500
	systemAISpendMax   = 90
	systemAISpendRows  = 2000
)

func (h *Handler) registerSystemOpsRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/system/mail", h.handleSystemMail)
	mux.HandleFunc("GET /api/admin/system/webhooks", h.handleSystemWebhooks)
	mux.HandleFunc("POST /api/admin/system/webhooks/{id}/dismiss", h.handleDismissSystemWebhook)
	mux.HandleFunc("GET /api/admin/system/jobs", h.handleSystemJobs)
	mux.HandleFunc("GET /api/admin/system/alerts", h.handleSystemAlerts)
	mux.HandleFunc("POST /api/admin/system/alerts/{key}/acknowledge", h.handleAcknowledgeSystemAlert)
	mux.HandleFunc("GET /api/admin/system/ai-spend", h.handleSystemAISpend)
}

// systemReady is the shared gate: platform owner, then a database.
func (h *Handler) systemReady(w http.ResponseWriter, r *http.Request) bool {
	if _, ok := h.ownerProfile(w, r); !ok {
		return false
	}
	return true
}

// clipSystemText bounds free text from a provider (errors, alert messages) to
// n characters so one stack trace cannot balloon a page.
func clipSystemText(s string, n int) string {
	s = strings.TrimSpace(strings.ToValidUTF8(s, ""))
	if n <= 0 {
		return ""
	}
	if len([]rune(s)) <= n {
		return s
	}
	return string([]rune(s)[:n-1]) + "…"
}

func writeSystemUnavailable(w http.ResponseWriter, extra map[string]any) {
	out := map[string]any{"rows": []any{}, "total": 0, "available": false}
	for k, v := range extra {
		out[k] = v
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

// ---- mail ------------------------------------------------------------------

var systemMailStatuses = map[string]bool{
	"pending": true, "retrying": true, "sent": true, "failed": true, "suppressed": true,
}

// parseSystemMailStatus accepts the derived delivery states the outbox rows
// can be in; an empty value means every state.
func parseSystemMailStatus(raw string) (string, bool) {
	s := strings.ToLower(strings.TrimSpace(raw))
	if s == "" {
		return "", true
	}
	return s, systemMailStatuses[s]
}

type systemMailRow struct {
	ID             int64      `json:"id"`
	Event          string     `json:"event"`
	Workspace      string     `json:"workspace"`
	Cadence        string     `json:"cadence"`
	To             string     `json:"to"`
	Subject        string     `json:"subject"`
	Status         string     `json:"status"`
	Attempts       int        `json:"attempts"`
	LastError      string     `json:"last_error"`
	CreatedAt      time.Time  `json:"created_at"`
	ScheduledFor   *time.Time `json:"scheduled_for"`
	NextAttemptAt  *time.Time `json:"next_attempt_at"`
	DeliveredAt    *time.Time `json:"delivered_at"`
	DeadLetteredAt *time.Time `json:"dead_lettered_at"`
	SuppressedAt   *time.Time `json:"suppressed_at"`
}

type systemDayCount struct {
	Day   string `json:"day"`
	Count int64  `json:"count"`
}

func (h *Handler) handleSystemMail(w http.ResponseWriter, r *http.Request) {
	if !h.systemReady(w, r) {
		return
	}
	ctx := r.Context()
	q := r.URL.Query()
	status, ok := parseSystemMailStatus(q.Get("status"))
	if !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid status")
		return
	}
	kind := strings.TrimSpace(q.Get("kind"))
	search := strings.TrimSpace(q.Get("q"))
	start, end := parsePagination(r)

	hasOutbox, err := notificationemail.HasOutboxTable(ctx, h.db.Pool())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "mail lookup failed")
		return
	}
	summary, err := h.systemMailSummary(ctx, hasOutbox)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "mail summary failed")
		return
	}
	if !hasOutbox {
		writeSystemUnavailable(w, map[string]any{"summary": summary})
		return
	}

	out, total, err := h.querySystemMail(ctx, status, kind, search, start, end)
	if err != nil {
		var stepErr *systemMailStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "mail list failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, systemMailListResponse{
		Rows: out, Total: total, Available: true, Summary: summary,
	})
}
