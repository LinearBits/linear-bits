package admin

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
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
	if len(q) > ledgerMaxQueryLen {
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
	if len(q) > ledgerMaxQueryLen {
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

func (h *Handler) handleRefundLedger(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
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
	from := `
from billing.refunds r
left join public.profiles p on p.id = r.profile_id
where ` + f.sql()

	// Totals per currency over the whole filtered set, not the page: "how much
	// did we refund since Monday" is the question the filter is set for.
	totalRows, err := h.db.Pool().Query(ctx, `
select r.currency, count(*), coalesce(sum(r.amount_cents), 0)::bigint`+from+`
group by r.currency order by r.currency`, f.args...)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "refund ledger failed")
		return
	}
	totals := make([]refundCurrencyTotal, 0, 2)
	total := 0
	for totalRows.Next() {
		var t refundCurrencyTotal
		if err := totalRows.Scan(&t.Currency, &t.Count, &t.AmountCents); err != nil {
			totalRows.Close()
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "refund ledger failed")
			return
		}
		total += t.Count
		totals = append(totals, t)
	}
	totalRows.Close()
	if err := totalRows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "refund ledger failed")
		return
	}

	start, end := parsePagination(r)
	args := append(append([]any{}, f.args...), start, end-start)
	n := len(f.args)
	rows, err := h.db.Pool().Query(ctx, `
select r.id::text, coalesce(r.profile_id::text, ''), coalesce(p.email, ''),
       coalesce(p.display_name, ''), r.amount_cents, r.currency, r.reason, r.note,
       r.status, r.actor_email, r.stripe_refund_id, r.stripe_charge_id,
       to_char(r.created_at at time zone 'UTC', `+ledgerTimestamp+`)`+from+`
order by r.created_at desc, r.id desc
offset $`+strconv.Itoa(n+1)+` limit $`+strconv.Itoa(n+2), args...)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "refund ledger failed")
		return
	}
	defer rows.Close()
	out := make([]refundLedgerRow, 0, 32)
	for rows.Next() {
		var row refundLedgerRow
		if err := rows.Scan(&row.ID, &row.ProfileID, &row.Email, &row.DisplayName,
			&row.AmountCents, &row.Currency, &row.Reason, &row.Note, &row.Status,
			&row.ActorEmail, &row.StripeRefundID, &row.StripeChargeID, &row.CreatedAt); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "refund ledger failed")
			return
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "refund ledger failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"rows": out, "total": total, "totals": totals})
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	f, err := buildEventFeedFilter(r.URL.Query().Get("type"), r.URL.Query().Get("q"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	from := `
from billing.subscription_events e
left join public.profiles p on p.id = e.profile_id
where ` + f.sql()
	var total int
	if err := h.db.Pool().QueryRow(ctx, `select count(*)`+from, f.args...).Scan(&total); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "event feed failed")
		return
	}
	start, end := parsePagination(r)
	args := append(append([]any{}, f.args...), start, end-start)
	n := len(f.args)
	rows, err := h.db.Pool().Query(ctx, `
select e.id, coalesce(e.profile_id::text, ''), coalesce(p.email, ''), coalesce(p.display_name, ''),
       e.status, e.previous_status, e.plan_id, e.previous_plan, e.stripe_subscription_id,
       e.cancel_reason, e.cancel_note, e.save_offer,
       to_char(e.created_at at time zone 'UTC', `+ledgerTimestamp+`)`+from+`
order by e.created_at desc, e.id desc
offset $`+strconv.Itoa(n+1)+` limit $`+strconv.Itoa(n+2), args...)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "event feed failed")
		return
	}
	defer rows.Close()
	out := make([]subscriptionEventRow, 0, 32)
	for rows.Next() {
		var row subscriptionEventRow
		if err := rows.Scan(&row.ID, &row.ProfileID, &row.Email, &row.DisplayName, &row.Status,
			&row.PreviousStatus, &row.PlanID, &row.PreviousPlan, &row.StripeSubscriptionID,
			&row.CancelReason, &row.CancelNote, &row.SaveOffer, &row.CreatedAt); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "event feed failed")
			return
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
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
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"rows": out, "total": total, "types": types})
}

// eventTypesSQL lists the statuses logged in the last year. Bounded by the
// (status, created_at) index's window rather than a DISTINCT over the whole
// append-only table on every page of the feed.
const eventTypesSQL = `
select distinct status from billing.subscription_events
where created_at >= now() - interval '365 days'
order by status limit 50`

func (h *Handler) recentEventTypes(ctx context.Context) ([]string, error) {
	rows, err := h.db.Pool().Query(ctx, eventTypesSQL)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	types := make([]string, 0, 12)
	for rows.Next() {
		var s string
		if err := rows.Scan(&s); err != nil {
			return nil, err
		}
		types = append(types, s)
	}
	return types, rows.Err()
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	const where = `
from public.profiles p
where p.is_anonymous = false and p.subscription_status = 'past_due'`
	const fromPastDueWithAnchor = `
from public.profiles p
cross join lateral (
  select coalesce(
    p.past_due_since,
    (select max(e.created_at) from billing.subscription_events e
     where e.profile_id = p.id and e.status = 'past_due'),
    p.current_period_end
  ) as past_due_anchor
) d
where p.is_anonymous = false and p.subscription_status = 'past_due'`
	var total int
	if err := h.db.Pool().QueryRow(ctx, `select count(*)`+where).Scan(&total); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "past-due queue failed")
		return
	}
	start, end := parsePagination(r)
	rows, err := h.db.Pool().Query(ctx, `
select p.id::text, coalesce(p.email, ''), coalesce(p.display_name, ''), coalesce(p.plan_id, ''),
       coalesce(p.billing_interval, ''),
       to_char(p.current_period_end at time zone 'UTC', `+ledgerTimestamp+`),
       to_char(d.past_due_anchor at time zone 'UTC', `+ledgerTimestamp+`),
       greatest(0, floor(extract(epoch from (now() - d.past_due_anchor)) / 86400))::int,
       greatest(0, ceil(extract(epoch from (coalesce(p.current_period_end, d.past_due_anchor + interval '14 days') - now())) / 86400))::int,
       coalesce(p.stripe_customer_id, '') <> ''`+fromPastDueWithAnchor+`
order by d.past_due_anchor asc nulls last, p.id
offset $1 limit $2`, start, end-start)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "past-due queue failed")
		return
	}
	defer rows.Close()
	out := make([]pastDueRow, 0, 16)
	for rows.Next() {
		var row pastDueRow
		var overdue *int
		var graceRemaining *int
		if err := rows.Scan(&row.ProfileID, &row.Email, &row.DisplayName, &row.PlanID,
			&row.BillingInterval, &row.CurrentPeriodEnd, &row.PastDueSince, &overdue,
			&graceRemaining, &row.HasStripeCustomer); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "past-due queue failed")
			return
		}
		if overdue != nil {
			row.DaysOverdue = *overdue
		}
		if graceRemaining != nil {
			row.GraceDaysRemaining = *graceRemaining
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "past-due queue failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"rows": out, "total": total})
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

// Day boundaries are UTC, explicitly. The pool sets no time zone, so a bare
// current_date or created_at::date follows the server's zone (America/Chicago
// on the local database) and would shift every bucket — and "today" — by the
// zone offset, disagreeing with the UTC days payingSeries walks.
const payingAnchorSQL = `
select (now() at time zone 'utc')::date::text,
       (select count(*) from public.profiles
        where is_anonymous = false and not is_test and subscription_status = 'active')`

// payingDeltaSQL nets each UTC day's transitions into and out of 'active' over
// the window of $1 days ending today (UTC).
const payingDeltaSQL = `
select (e.created_at at time zone 'utc')::date::text,
       sum((e.status = 'active')::int - (e.previous_status = 'active')::int)::int
from billing.subscription_events e
join public.profiles p on p.id = e.profile_id and p.is_anonymous = false and not p.is_test
where e.status <> 'cancel_intent'
  and e.created_at >= (((now() at time zone 'utc')::date - ($1::int - 1))::timestamp at time zone 'utc')
group by 1`

// handlePayingSeries is the Revenue trend: daily paying (status 'active')
// accounts, reconstructed from billing_subscription_events. It is a count of
// accounts, not money — MRR per day would need the price each account paid on
// each day, which nothing stores.
func (h *Handler) handlePayingSeries(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	days, err := parseSeriesDays(r.URL.Query().Get("days"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	var todayText string
	var current int
	if err := h.db.Pool().QueryRow(ctx, payingAnchorSQL).Scan(&todayText, &current); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "paying series failed")
		return
	}
	today, err := time.Parse("2006-01-02", todayText)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "paying series failed")
		return
	}
	// cancel_intent rows are survey answers, not transitions (previous_status is
	// blank and the subscription is still active), so they are excluded.
	rows, err := h.db.Pool().Query(ctx, payingDeltaSQL, days)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "paying series failed")
		return
	}
	defer rows.Close()
	deltas := map[string]int{}
	for rows.Next() {
		var day string
		var delta int
		if err := rows.Scan(&day, &delta); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "paying series failed")
			return
		}
		deltas[day] = delta
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "paying series failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"points":  payingSeries(today, days, current, deltas),
		"current": current,
		"days":    days,
	})
}

type unifiedRevenueRow struct {
	Source           string  `json:"source"`
	ExternalID       string  `json:"external_id"`
	EntryKind        string  `json:"entry_kind"`
	TenantID         string  `json:"tenant_id"`
	TenantName       string  `json:"tenant_name,omitempty"`
	AmountMinor      int64   `json:"amount_minor"`
	Currency         string  `json:"currency"`
	ERPInvoiceID     *string `json:"erp_invoice_id,omitempty"`
	ERPInvoiceNumber *string `json:"erp_invoice_number,omitempty"`
	Status           string  `json:"status"`
	OccurredAt       string  `json:"occurred_at"`
	PostedAt         *string `json:"posted_at,omitempty"`
}

type unifiedRevenueTotal struct {
	Source      string `json:"source"`
	Currency    string `json:"currency"`
	Count       int    `json:"count"`
	AmountMinor int64  `json:"amount_minor"`
}

// handleUnifiedRevenueLedger serves GET /api/admin/billing/unified-ledger across
// both Linear Pad Stripe postings and ERP SaaS subscription invoices via
// billing.unified_revenue_ledger.
func (h *Handler) handleUnifiedRevenueLedger(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	source := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("source")))
	if source == "all" {
		source = ""
	}
	if source != "" && source != "pad_stripe" && source != "erp_saas" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid source (want all, pad_stripe, or erp_saas)")
		return
	}
	since, err := parseLedgerSince(r.URL.Query().Get("since"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if len(q) > ledgerMaxQueryLen {
		httputil.WriteErr(w, http.StatusBadRequest, errLedgerQueryTooLong.Error())
		return
	}

	var f ledgerFilter
	if source != "" {
		f.add("u.source = " + f.arg(source))
	}
	if !since.IsZero() {
		f.add("u.occurred_at >= " + f.arg(since))
	}
	if q != "" {
		ph := f.arg(likeContains(q))
		f.add("(coalesce(u.external_id, '') ilike " + ph + ` escape '\'` +
			" or coalesce(u.erp_invoice_number, '') ilike " + ph + ` escape '\'` +
			" or coalesce(t.name, '') ilike " + ph + ` escape '\'` +
			" or u.entry_kind ilike " + ph + ` escape '\')`)
	}

	from := `
from billing.unified_revenue_ledger u
left join kernel.tenants t on t.id = u.tenant_id
where ` + f.sql()

	start, end := parsePagination(r)
	totals := make([]unifiedRevenueTotal, 0, 4)
	out := make([]unifiedRevenueRow, 0, 32)
	total := 0

	err = database.WithBypassRLSTx(r.Context(), h.db, func(tx pgx.Tx) error {
		totalRows, err := tx.Query(r.Context(), `
			select u.source, u.currency, count(*)::int, coalesce(sum(u.amount_minor), 0)::bigint`+from+`
			group by u.source, u.currency
			order by u.source, u.currency`, f.args...)
		if err != nil {
			return err
		}
		for totalRows.Next() {
			var t unifiedRevenueTotal
			if err := totalRows.Scan(&t.Source, &t.Currency, &t.Count, &t.AmountMinor); err != nil {
				totalRows.Close()
				return err
			}
			total += t.Count
			totals = append(totals, t)
		}
		totalRows.Close()
		if err := totalRows.Err(); err != nil {
			return err
		}

		listArgs := append(append([]any{}, f.args...), start, end-start)
		n := len(f.args)
		rows, err := tx.Query(r.Context(), `
			select u.source,
			       coalesce(u.external_id, ''),
			       u.entry_kind,
			       u.tenant_id::text,
			       coalesce(t.name, ''),
			       u.amount_minor,
			       u.currency,
			       u.erp_invoice_id,
			       u.erp_invoice_number,
			       u.status,
			       to_char(u.occurred_at at time zone 'UTC', `+ledgerTimestamp+`),
			       to_char(u.posted_at at time zone 'UTC', `+ledgerTimestamp+`)`+from+`
			order by u.occurred_at desc, u.external_id desc
			offset $`+strconv.Itoa(n+1)+` limit $`+strconv.Itoa(n+2), listArgs...)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var row unifiedRevenueRow
			if err := rows.Scan(
				&row.Source, &row.ExternalID, &row.EntryKind, &row.TenantID, &row.TenantName,
				&row.AmountMinor, &row.Currency, &row.ERPInvoiceID, &row.ERPInvoiceNumber,
				&row.Status, &row.OccurredAt, &row.PostedAt,
			); err != nil {
				return err
			}
			out = append(out, row)
		}
		return rows.Err()
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "unified revenue ledger failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"rows":   out,
		"total":  total,
		"totals": totals,
	})
}
