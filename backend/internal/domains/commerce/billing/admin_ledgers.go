package billing

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AdminRefundLedgerRow is one row of billing.refunds without profile join.
type AdminRefundLedgerRow struct {
	ID             string
	ProfileID      string
	AmountCents    int
	Currency       string
	Reason         string
	Note           string
	Status         string
	ActorEmail     string
	StripeRefundID string
	StripeChargeID string
	CreatedAt      string
}

// AdminRefundCurrencyTotal aggregates refunds per currency.
type AdminRefundCurrencyTotal struct {
	Currency    string
	Count       int
	AmountCents int64
}

// AdminSubscriptionEventRow is one row of billing.subscription_events without profile join.
type AdminSubscriptionEventRow struct {
	ID                   int64
	ProfileID            string
	Status               string
	PreviousStatus       string
	PlanID               string
	PreviousPlan         string
	StripeSubscriptionID string
	CancelReason         string
	CancelNote           string
	SaveOffer            string
	CreatedAt            string
}

// AdminStripeWebhookRow is one row of billing.stripe_webhook_events.
type AdminStripeWebhookRow struct {
	EventID     string
	EventType   string
	Status      string
	Error       string
	ProcessedAt *time.Time
	DismissedAt *time.Time
	DismissedBy *string
}

// StripeWebhookMetrics summarizes webhook lag and backlog.
type StripeWebhookMetrics struct {
	Unprocessed int
	Backlog     int
	LagSeconds  *float64
}

// ActiveCyclePriceKey uniquely identifies a monthly-equivalent active plan price.
type ActiveCyclePriceKey struct {
	PlanID    string
	Interval  string
	PriceBook string
}

// ListActiveCycleMonthlyCents returns active plan prices normalized to monthly cents.
func ListActiveCycleMonthlyCents(ctx context.Context, q AdminQueryer) (map[ActiveCyclePriceKey]int, error) {
	rows, err := q.Query(ctx, `
select plan_id, interval, price_book,
       case interval
         when 'year' then round(price_cents / 12.0)::integer
         when 'week' then round(price_cents * 52.0 / 12.0)::integer
         else price_cents
       end as monthly_cents
from billing.plan_prices
where active = true`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[ActiveCyclePriceKey]int{}
	for rows.Next() {
		var k ActiveCyclePriceKey
		var cents int
		if err := rows.Scan(&k.PlanID, &k.Interval, &k.PriceBook, &cents); err != nil {
			return nil, err
		}
		out[k] = cents
	}
	return out, rows.Err()
}

// InsertSubscriptionEventTx records a billing transition inside tx.
func InsertSubscriptionEventTx(ctx context.Context, tx pgx.Tx, profileID, status, prevStatus, planID, prevPlan, subID string) error {
	_, err := tx.Exec(ctx, `
insert into billing.subscription_events
  (profile_id, status, previous_status, plan_id, previous_plan, stripe_subscription_id)
values ($1::uuid, $2, $3, $4, $5, $6)`,
		profileID, status, prevStatus, planID, prevPlan, subID)
	return err
}

// ListRefundLedger queries billing.refunds with caller-supplied safe WHERE SQL and args.
func ListRefundLedger(ctx context.Context, q AdminQueryer, whereSQL string, args []any, tsFormat string, offset, limit int) ([]AdminRefundLedgerRow, []AdminRefundCurrencyTotal, int, error) {
	from := ` from billing.refunds r where ` + whereSQL
	totalRows, err := q.Query(ctx, `select r.currency, count(*), coalesce(sum(r.amount_cents), 0)::bigint`+from+` group by r.currency order by r.currency`, args...)
	if err != nil {
		return nil, nil, 0, err
	}
	totals := make([]AdminRefundCurrencyTotal, 0, 2)
	total := 0
	for totalRows.Next() {
		var t AdminRefundCurrencyTotal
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
	listArgs := append(append([]any{}, args...), offset, limit)
	n := len(args)
	rows, err := q.Query(ctx, `
select r.id::text, coalesce(r.profile_id::text, ''), r.amount_cents, r.currency, r.reason, r.note,
       r.status, r.actor_email, r.stripe_refund_id, r.stripe_charge_id,
       to_char(r.created_at at time zone 'UTC', `+tsFormat+`)`+from+`
order by r.created_at desc, r.id desc
offset $`+strconv.Itoa(n+1)+` limit $`+strconv.Itoa(n+2), listArgs...)
	if err != nil {
		return nil, nil, 0, err
	}
	defer rows.Close()
	out := make([]AdminRefundLedgerRow, 0, limit)
	for rows.Next() {
		var r AdminRefundLedgerRow
		if err := rows.Scan(&r.ID, &r.ProfileID, &r.AmountCents, &r.Currency, &r.Reason, &r.Note,
			&r.Status, &r.ActorEmail, &r.StripeRefundID, &r.StripeChargeID, &r.CreatedAt); err != nil {
			return nil, nil, 0, err
		}
		out = append(out, r)
	}
	return out, totals, total, rows.Err()
}

// ListSubscriptionEvents queries billing.subscription_events with safe WHERE SQL and args.
func ListSubscriptionEvents(ctx context.Context, q AdminQueryer, whereSQL string, args []any, tsFormat string, offset, limit int) ([]AdminSubscriptionEventRow, int, error) {
	from := ` from billing.subscription_events e where ` + whereSQL
	var total int
	if err := q.QueryRow(ctx, `select count(*)`+from, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	listArgs := append(append([]any{}, args...), offset, limit)
	n := len(args)
	rows, err := q.Query(ctx, `
select e.id, coalesce(e.profile_id::text, ''), e.status, e.previous_status, e.plan_id,
       e.previous_plan, e.stripe_subscription_id, e.cancel_reason, e.cancel_note, e.save_offer,
       to_char(e.created_at at time zone 'UTC', `+tsFormat+`)`+from+`
order by e.created_at desc, e.id desc
offset $`+strconv.Itoa(n+1)+` limit $`+strconv.Itoa(n+2), listArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out := make([]AdminSubscriptionEventRow, 0, limit)
	for rows.Next() {
		var r AdminSubscriptionEventRow
		if err := rows.Scan(&r.ID, &r.ProfileID, &r.Status, &r.PreviousStatus, &r.PlanID,
			&r.PreviousPlan, &r.StripeSubscriptionID, &r.CancelReason, &r.CancelNote, &r.SaveOffer, &r.CreatedAt); err != nil {
			return nil, 0, err
		}
		out = append(out, r)
	}
	return out, total, rows.Err()
}

// ListUserSubscriptionEvents returns the latest limit subscription events for profileID.
func ListUserSubscriptionEvents(ctx context.Context, q AdminQueryer, profileID, tsFormat string, limit int) ([]AdminSubscriptionEventRow, error) {
	return listUserSubEvents(ctx, q, profileID, tsFormat, limit)
}

func listUserSubEvents(ctx context.Context, q AdminQueryer, profileID, tsFormat string, limit int) ([]AdminSubscriptionEventRow, error) {
	rows, err := q.Query(ctx, `
select e.id, coalesce(e.profile_id::text, ''), e.status, e.previous_status, e.plan_id,
       e.previous_plan, e.stripe_subscription_id, e.cancel_reason, e.cancel_note, e.save_offer,
       to_char(e.created_at at time zone 'UTC', `+tsFormat+`)
from billing.subscription_events e
where e.profile_id = $1::uuid
order by e.created_at desc, e.id desc
limit $2`, profileID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminSubscriptionEventRow{}
	for rows.Next() {
		var r AdminSubscriptionEventRow
		if err := rows.Scan(&r.ID, &r.ProfileID, &r.Status, &r.PreviousStatus, &r.PlanID,
			&r.PreviousPlan, &r.StripeSubscriptionID, &r.CancelReason, &r.CancelNote, &r.SaveOffer, &r.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// RecentSubscriptionEventTypes returns distinct statuses recorded in the last year.
func RecentSubscriptionEventTypes(ctx context.Context, q AdminQueryer) ([]string, error) {
	rows, err := q.Query(ctx, `select distinct status from billing.subscription_events where created_at >= now() - interval '365 days' order by status limit 50`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0, 12)
	for rows.Next() {
		var s string
		if err := rows.Scan(&s); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// LatestPastDueAnchorByProfiles returns profile_id -> max(created_at) for status='past_due'.
func LatestPastDueAnchorByProfiles(ctx context.Context, q AdminQueryer, profileIDs []string) (map[string]time.Time, error) {
	out := map[string]time.Time{}
	if len(profileIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select profile_id::text, max(created_at)
from billing.subscription_events
where profile_id = any($1::uuid[]) and status = 'past_due'
group by profile_id`, profileIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var at time.Time
		if err := rows.Scan(&id, &at); err != nil {
			return nil, err
		}
		out[id] = at
	}
	return out, rows.Err()
}

// PayingDailyDeltas returns UTC day -> net active transition delta over days ending today.
func PayingDailyDeltas(ctx context.Context, q AdminQueryer, nonTestNonAnonIDs []string, days int) (time.Time, map[string]int, error) {
	var todayText string
	if err := q.QueryRow(ctx, `select (now() at time zone 'utc')::date::text`).Scan(&todayText); err != nil {
		return time.Time{}, nil, err
	}
	today, err := time.Parse("2006-01-02", todayText)
	if err != nil {
		return time.Time{}, nil, err
	}
	deltas := map[string]int{}
	if len(nonTestNonAnonIDs) == 0 {
		return today, deltas, nil
	}
	rows, err := q.Query(ctx, `
select (e.created_at at time zone 'utc')::date::text,
       sum((e.status = 'active')::int - (e.previous_status = 'active')::int)::int
from billing.subscription_events e
where e.profile_id = any($1::uuid[])
  and e.status <> 'cancel_intent'
  and e.created_at >= (((now() at time zone 'utc')::date - ($2::int - 1))::timestamp at time zone 'utc')
group by 1`, nonTestNonAnonIDs, days)
	if err != nil {
		return time.Time{}, nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var day string
		var delta int
		if err := rows.Scan(&day, &delta); err != nil {
			return time.Time{}, nil, err
		}
		deltas[day] = delta
	}
	return today, deltas, rows.Err()
}

// HasStripeWebhookEventsTable reports whether billing.stripe_webhook_events exists.
func HasStripeWebhookEventsTable(ctx context.Context, q AdminQueryer) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select to_regclass('billing.stripe_webhook_events') is not null`).Scan(&ok)
	return ok, err
}

// StripeWebhookDismissColumnsExist reports whether migration 347 added dismissed_at.
func StripeWebhookDismissColumnsExist(ctx context.Context, q AdminQueryer) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select exists (
  select 1 from information_schema.columns
  where table_schema = 'billing' and table_name = 'stripe_webhook_events' and column_name = 'dismissed_at')`).Scan(&ok)
	return ok, err
}

// QueryStripeWebhookMetrics returns webhook unprocessed, backlog, and lag seconds.
func QueryStripeWebhookMetrics(ctx context.Context, q AdminQueryer, backlogMinutes int) (StripeWebhookMetrics, error) {
	var out StripeWebhookMetrics
	err := q.QueryRow(ctx, fmt.Sprintf(`
select
  (select count(*)::int from billing.stripe_webhook_events where processed_at is null),
  (select count(*)::int from billing.stripe_webhook_events
    where status in ('processing', 'failed') and dismissed_at is null
      and processed_at < now() - interval '%d minutes'),
  (select extract(epoch from (now()-max(processed_at))) from billing.stripe_webhook_events)`,
		backlogMinutes)).Scan(&out.Unprocessed, &out.Backlog, &out.LagSeconds)
	return out, err
}

// ListStripeWebhookEvents lists and summarizes billing.stripe_webhook_events.
func ListStripeWebhookEvents(ctx context.Context, q AdminQueryer, hasDismiss bool, status, likePattern string, offset, limit int) ([]AdminStripeWebhookRow, int, map[string]int64, error) {
	dismissExpr := "null::timestamptz as dismissed_at, null::text as dismissed_by"
	if hasDismiss {
		dismissExpr = "w.dismissed_at, w.dismissed_by::text as dismissed_by"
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
	if likePattern != "" {
		p := add(likePattern)
		where = append(where, "(event_id ilike "+p+` escape '\'`+" or event_type ilike "+p+` escape '\'`+")")
	}
	base := `with e as (select event_id, event_type, coalesce(status, 'processed') as status, coalesce(error, '') as error,
  processed_at, ` + dismissExpr + ` from billing.stripe_webhook_events w)
select %s from e where ` + strings.Join(where, " and ")
	var total int
	if err := q.QueryRow(ctx, fmt.Sprintf(base, "count(*)"), args...).Scan(&total); err != nil {
		return nil, 0, nil, err
	}
	listSQL := fmt.Sprintf(base, "event_id, event_type, status, error, processed_at, dismissed_at, dismissed_by") +
		" order by processed_at desc nulls last, event_id desc limit " + add(limit) + " offset " + add(offset)
	rows, err := q.Query(ctx, listSQL, args...)
	if err != nil {
		return nil, 0, nil, err
	}
	defer rows.Close()
	out := []AdminStripeWebhookRow{}
	for rows.Next() {
		var r AdminStripeWebhookRow
		if err := rows.Scan(&r.EventID, &r.EventType, &r.Status, &r.Error, &r.ProcessedAt, &r.DismissedAt, &r.DismissedBy); err != nil {
			return nil, 0, nil, err
		}
		out = append(out, r)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, nil, err
	}
	rows.Close()
	summary := map[string]int64{}
	srows, err := q.Query(ctx, `select coalesce(status, 'processed'), count(*) from billing.stripe_webhook_events where processed_at >= now() - interval '7 days' group by 1`)
	if err != nil {
		return nil, 0, nil, err
	}
	defer srows.Close()
	for srows.Next() {
		var s string
		var n int64
		if err := srows.Scan(&s, &n); err != nil {
			return nil, 0, nil, err
		}
		summary[s] = n
	}
	return out, total, summary, srows.Err()
}

// LockStripeWebhookForUpdate locks one webhook event row inside tx.
func LockStripeWebhookForUpdate(ctx context.Context, tx pgx.Tx, eventID string) (status string, processedAt, dismissedAt *time.Time, found bool, err error) {
	err = tx.QueryRow(ctx, `select coalesce(status, 'processed'), processed_at, dismissed_at from billing.stripe_webhook_events where event_id = $1 for update`, eventID).
		Scan(&status, &processedAt, &dismissedAt)
	if database.IsNoRows(err) {
		return "", nil, nil, false, nil
	}
	if err != nil {
		return "", nil, nil, false, err
	}
	return status, processedAt, dismissedAt, true, nil
}

// DismissStripeWebhookTx stamps dismissed_at and dismissed_by inside tx.
func DismissStripeWebhookTx(ctx context.Context, tx pgx.Tx, eventID string, actorID any) (AdminStripeWebhookRow, error) {
	var r AdminStripeWebhookRow
	err := tx.QueryRow(ctx, `
update billing.stripe_webhook_events w
   set dismissed_at = coalesce(w.dismissed_at, now()),
       dismissed_by = case when w.dismissed_at is null then $2 else w.dismissed_by end
 where w.event_id = $1
returning w.event_id, w.event_type, coalesce(w.status, 'processed'), coalesce(w.error, ''), w.processed_at,
  w.dismissed_at, w.dismissed_by::text`, eventID, actorID).
		Scan(&r.EventID, &r.EventType, &r.Status, &r.Error, &r.ProcessedAt, &r.DismissedAt, &r.DismissedBy)
	return r, err
}

// HasEverPaidSubscriptionEvent reports whether profileID has a non-free subscription event.
func HasEverPaidSubscriptionEvent(ctx context.Context, q AdminQueryer, profileID string) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `
select exists (
  select 1 from billing.subscription_events e
  where e.profile_id = $1::uuid
    and lower(e.status) in ('active', 'trialing', 'past_due', 'unpaid', 'canceled')
)`, profileID).Scan(&ok)
	return ok, err
}

// ConvertedReferralClaimProfileIDs returns claimant IDs that transitioned to active non-free on/after claimTime.
func ConvertedReferralClaimProfileIDs(ctx context.Context, q AdminQueryer, claimantIDs []string, claimTimes []time.Time) (map[string]bool, error) {
	out := map[string]bool{}
	if len(claimantIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select distinct x.id::text
from unnest($1::uuid[], $2::timestamptz[]) as x(id, claimed_at)
where exists (
  select 1 from billing.subscription_events e
  where e.profile_id = x.id
    and e.status = 'active' and e.plan_id not in ('', 'free')
    and e.created_at >= x.claimed_at
)`, claimantIDs, claimTimes)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = true
	}
	return out, rows.Err()
}
