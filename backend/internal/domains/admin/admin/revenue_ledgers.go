package admin

import (
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Cross-customer revenue ledgers for the Revenue module: every refund, every
// subscription transition, the dunning queue and a paying-account trend. The
// per-customer views (payments, a customer's refunds) answer "what happened to
// this person"; these answer "what happened to the business this week", which
// before this meant opening customers one at a time.
//
// All four are reads at the Revenue module's view level (CanViewBilling), the
// same predicate /api/admin/metrics uses for the MRR and refund tiles they
// break down. None returns payment-method data, webhook payloads or secrets.

func (h *Handler) registerRevenueLedgerRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/billing/refunds", h.handleRefundLedger)
	mux.HandleFunc("GET /api/admin/billing/events", h.handleSubscriptionEventFeed)
	mux.HandleFunc("GET /api/admin/billing/past-due", h.handlePastDueQueue)
	mux.HandleFunc("GET /api/admin/billing/mrr-series", h.handlePayingSeries)
	mux.HandleFunc("GET /api/admin/billing/unified-ledger", h.handleUnifiedRevenueLedger)
}

// ledgerFilter accumulates a parameterised WHERE clause.
type ledgerFilter struct {
	where []string
	args  []any
}

func (f *ledgerFilter) arg(v any) string {
	f.args = append(f.args, v)
	return "$" + strconv.Itoa(len(f.args))
}

func (f *ledgerFilter) add(clause string) { f.where = append(f.where, clause) }

func (f *ledgerFilter) sql() string {
	if len(f.where) == 0 {
		return "true"
	}
	return strings.Join(f.where, " and ")
}

const ledgerMaxQueryLen = 200

var errLedgerQueryTooLong = errors.New("q must be at most 200 characters")

// buildRefundLedgerFilter filters billing_refunds r (joined to profiles p).
// q is taken literally and matches the customer, the operator who issued the
// refund, or the Stripe ids support is usually holding when they ask.
func buildRefundLedgerFilter(since time.Time, q string) (ledgerFilter, error) {
	var f ledgerFilter
	if !since.IsZero() {
		f.add("r.created_at >= " + f.arg(since))
	}
	q = strings.TrimSpace(q)
	if utf8.RuneCountInString(q) > ledgerMaxQueryLen {
		return f, errLedgerQueryTooLong
	}
	if q != "" {
		ph := f.arg(likeContains(q))
		f.add("(coalesce(p.email, '') ilike " + ph + ` escape '\'` +
			" or coalesce(p.display_name, '') ilike " + ph + ` escape '\'` +
			" or r.actor_email ilike " + ph + ` escape '\'` +
			" or r.stripe_refund_id ilike " + ph + ` escape '\'` +
			" or r.stripe_charge_id ilike " + ph + ` escape '\')`)
	}
	return f, nil
}

// eventTypePattern is the shape of a billing_subscription_events.status value:
// Stripe's statuses, 'comp', 'none' and the 'cancel_intent' marker. The column
// is deliberately unconstrained, so the filter accepts any well-formed value
// rather than a list that would rot when Stripe adds a status.
var eventTypePattern = regexp.MustCompile(`^[a-z_]{1,40}$`)

func buildEventFeedFilter(eventType, q string) (ledgerFilter, error) {
	var f ledgerFilter
	eventType = strings.TrimSpace(strings.ToLower(eventType))
	if eventType != "" && eventType != "all" {
		if !eventTypePattern.MatchString(eventType) {
			return f, errors.New("invalid type")
		}
		f.add("e.status = " + f.arg(eventType))
	}
	q = strings.TrimSpace(q)
	if utf8.RuneCountInString(q) > ledgerMaxQueryLen {
		return f, errLedgerQueryTooLong
	}
	if q != "" {
		ph := f.arg(likeContains(q))
		f.add("(coalesce(p.email, '') ilike " + ph + ` escape '\'` +
			" or coalesce(p.display_name, '') ilike " + ph + ` escape '\'` +
			" or e.plan_id ilike " + ph + ` escape '\'` +
			" or e.stripe_subscription_id ilike " + ph + ` escape '\')`)
	}
	return f, nil
}

func parseLedgerSince(v string) (time.Time, error) {
	v = strings.TrimSpace(v)
	if v == "" {
		return time.Time{}, nil
	}
	t, err := parseAuditTime(v, false)
	if err != nil {
		return time.Time{}, errors.New("invalid since (want RFC3339 or YYYY-MM-DD)")
	}
	return t, nil
}

const ledgerTimestamp = `'YYYY-MM-DD"T"HH24:MI:SS"Z"'`

type refundLedgerRow struct {
	ID             string `json:"id"`
	ProfileID      string `json:"profile_id"`
	Email          string `json:"email"`
	DisplayName    string `json:"display_name"`
	AmountCents    int64  `json:"amount_cents"`
	Currency       string `json:"currency"`
	Reason         string `json:"reason"`
	Note           string `json:"note"`
	Status         string `json:"status"`
	ActorEmail     string `json:"actor_email"`
	StripeRefundID string `json:"stripe_refund_id"`
	StripeChargeID string `json:"stripe_charge_id"`
	CreatedAt      string `json:"created_at"`
}

type refundCurrencyTotal struct {
	Currency    string `json:"currency"`
	Count       int    `json:"count"`
	AmountCents int64  `json:"amount_cents"`
}

func (h *Handler) hasDatabasePool() bool {
	return true
}

func (h *Handler) handleRefundLedger(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	since, err := parseLedgerSince(r.URL.Query().Get("since"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	f, err := buildRefundLedgerFilter(since, r.URL.Query().Get("q"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	start, end := parsePagination(r)
	out, totals, total, err := h.queryRefundLedger(ctx, f, start, end)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "refund ledger failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, refundLedgerResponse{Rows: out, Total: total, Totals: totals})
}

type subscriptionEventRow struct {
	ID                   int64  `json:"id"`
	ProfileID            string `json:"profile_id"`
	Email                string `json:"email"`
	DisplayName          string `json:"display_name"`
	Status               string `json:"status"`
	PreviousStatus       string `json:"previous_status"`
	PlanID               string `json:"plan_id"`
	PreviousPlan         string `json:"previous_plan"`
	StripeSubscriptionID string `json:"stripe_subscription_id"`
	CancelReason         string `json:"cancel_reason"`
	CancelNote           string `json:"cancel_note"`
	SaveOffer            string `json:"save_offer"`
	CreatedAt            string `json:"created_at"`
}

func (h *Handler) handleSubscriptionEventFeed(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	f, err := buildEventFeedFilter(r.URL.Query().Get("type"), r.URL.Query().Get("q"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	start, end := parsePagination(r)
	out, total, err := h.querySubscriptionEventFeed(ctx, f, start, end)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "event feed failed")
		return
	}
	// The statuses actually present, so the type filter offers real values
	// (Stripe's vocabulary grows) instead of a hard-coded list.
	// A facet failure costs the dropdown its extra options, not the feed: the
	// console falls back to its known statuses, so it is logged, not fatal.
	types, err := h.recentEventTypes(ctx)
	if err != nil {
		slog.Warn("admin: subscription event types facet failed", "error", err)
		types = []string{}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, subscriptionEventsResponse{Rows: out, Total: total, Types: types})
}

type pastDueRow struct {
	ProfileID          string  `json:"profile_id"`
	Email              string  `json:"email"`
	DisplayName        string  `json:"display_name"`
	PlanID             string  `json:"plan_id"`
	BillingInterval    string  `json:"billing_interval"`
	CurrentPeriodEnd   *string `json:"current_period_end"`
	PastDueSince       *string `json:"past_due_since"`
	DaysOverdue        int     `json:"days_overdue"`
	GraceDaysRemaining int     `json:"grace_days_remaining"`
	HasStripeCustomer  bool    `json:"has_stripe_customer"`
}

// handlePastDueQueue is the dunning queue: every account Stripe is failing to
// renew, oldest unpaid period first. There is no stored payment-failure reason
// (the webhook mails the customer and flips the status; the decline code lives
// in Stripe), so the queue says when it went past due instead.
func (h *Handler) handlePastDueQueue(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	start, end := parsePagination(r)
	out, total, err := h.queryPastDueQueue(ctx, start, end)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "past-due queue failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, pastDueListResponse{Rows: out, Total: total})
}

type payingPoint struct {
	Day    string `json:"day"`
	Paying int    `json:"paying"`
}

const (
	payingSeriesDefaultDays = 90
	payingSeriesMaxDays     = 365
)

func parseSeriesDays(v string) (int, error) {
	v = strings.TrimSpace(v)
	if v == "" {
		return payingSeriesDefaultDays, nil
	}
	n, err := strconv.Atoi(v)
	if err != nil || n < 2 || n > payingSeriesMaxDays {
		return 0, errors.New("days must be between 2 and 365")
	}
	return n, nil
}

// payingSeries walks back from today's real paying count. Each logged
// transition into 'active' added one paying account and each one out of it
// removed one, so the count at the end of day D is today's count minus the net
// change logged after D. Anchoring on the live profiles (not summing events
// forward from zero) keeps accounts that became paying before the event log
// existed in every point. Clamped at zero: a negative count can only mean a
// transition the best-effort log missed, and is not a number to plot.
func payingSeries(today time.Time, days, current int, deltas map[string]int) []payingPoint {
	out := make([]payingPoint, days)
	running := current
	for i := 0; i < days; i++ {
		day := today.AddDate(0, 0, -i).Format("2006-01-02")
		value := running
		if value < 0 {
			value = 0
		}
		out[days-1-i] = payingPoint{Day: day, Paying: value}
		running -= deltas[day]
	}
	return out
}

// handlePayingSeries is the Revenue trend: daily paying (status 'active')
// accounts, reconstructed from billing_subscription_events. It is a count of
// accounts, not money — MRR per day would need the price each account paid on
// each day, which nothing stores.
func (h *Handler) handlePayingSeries(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	days, err := parseSeriesDays(r.URL.Query().Get("days"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	today, current, deltas, err := h.queryPayingSeriesData(r.Context(), days)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "paying series failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, payingSeriesResponse{
		Points:  payingSeries(today, days, current, deltas),
		Current: current,
		Days:    days,
	})
}
