package admin

import (
	"context"
	"strconv"
	"time"
)

func (h *Handler) queryRefundLedger(
	ctx context.Context,
	f ledgerFilter,
	start, end int,
) ([]refundLedgerRow, []refundCurrencyTotal, int, error) {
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
		return nil, nil, 0, err
	}
	totals := make([]refundCurrencyTotal, 0, 2)
	total := 0
	for totalRows.Next() {
		var t refundCurrencyTotal
		if err := totalRows.Scan(&t.Currency, &t.Count, &t.AmountCents); err != nil {
			totalRows.Close()
			return nil, nil, 0, err
		}
		total += t.Count
		totals = append(totals, t)
	}
	totalRows.Close()
	if err := totalRows.Err(); err != nil {
		return nil, nil, 0, err
	}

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
		return nil, nil, 0, err
	}
	defer rows.Close()
	out := make([]refundLedgerRow, 0, 32)
	for rows.Next() {
		var row refundLedgerRow
		if err := rows.Scan(&row.ID, &row.ProfileID, &row.Email, &row.DisplayName,
			&row.AmountCents, &row.Currency, &row.Reason, &row.Note, &row.Status,
			&row.ActorEmail, &row.StripeRefundID, &row.StripeChargeID, &row.CreatedAt); err != nil {
			return nil, nil, 0, err
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, 0, err
	}
	return out, totals, total, nil
}

func (h *Handler) querySubscriptionEventFeed(
	ctx context.Context,
	f ledgerFilter,
	start, end int,
) ([]subscriptionEventRow, int, error) {
	from := `
from billing.subscription_events e
left join public.profiles p on p.id = e.profile_id
where ` + f.sql()
	var total int
	if err := h.db.Pool().QueryRow(ctx, `select count(*)`+from, f.args...).Scan(&total); err != nil {
		return nil, 0, err
	}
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
		return nil, 0, err
	}
	defer rows.Close()
	out := make([]subscriptionEventRow, 0, 32)
	for rows.Next() {
		var row subscriptionEventRow
		if err := rows.Scan(&row.ID, &row.ProfileID, &row.Email, &row.DisplayName, &row.Status,
			&row.PreviousStatus, &row.PlanID, &row.PreviousPlan, &row.StripeSubscriptionID,
			&row.CancelReason, &row.CancelNote, &row.SaveOffer, &row.CreatedAt); err != nil {
			return nil, 0, err
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return out, total, nil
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

func (h *Handler) queryPastDueQueue(ctx context.Context, start, end int) ([]pastDueRow, int, error) {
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
		return nil, 0, err
	}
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
		return nil, 0, err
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
			return nil, 0, err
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
		return nil, 0, err
	}
	return out, total, nil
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

func (h *Handler) queryPayingSeriesData(ctx context.Context, days int) (time.Time, int, map[string]int, error) {
	var todayText string
	var current int
	if err := h.db.Pool().QueryRow(ctx, payingAnchorSQL).Scan(&todayText, &current); err != nil {
		return time.Time{}, 0, nil, err
	}
	today, err := time.Parse("2006-01-02", todayText)
	if err != nil {
		return time.Time{}, 0, nil, err
	}
	// cancel_intent rows are survey answers, not transitions (previous_status is
	// blank and the subscription is still active), so they are excluded.
	rows, err := h.db.Pool().Query(ctx, payingDeltaSQL, days)
	if err != nil {
		return time.Time{}, 0, nil, err
	}
	defer rows.Close()
	deltas := map[string]int{}
	for rows.Next() {
		var day string
		var delta int
		if err := rows.Scan(&day, &delta); err != nil {
			return time.Time{}, 0, nil, err
		}
		deltas[day] = delta
	}
	if err := rows.Err(); err != nil {
		return time.Time{}, 0, nil, err
	}
	return today, current, deltas, nil
}
