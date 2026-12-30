package entitlement

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurchaseRevenueRow holds billing.purchases fields consumed by erpbridge
// revenue posting without crossing table ownership boundaries.
type PurchaseRevenueRow struct {
	StripeSessionID string
	OfferID         string
	ProfileID       string
	AmountCents     int64
	Status          string
	CreatedAt       time.Time
}

// ListQuotaExhaustedProfiles returns profiles that hit zero sandbox_runs
// balance with a consumption event on the UTC day of now.
func ListQuotaExhaustedProfiles(
	ctx context.Context,
	q database.DBTX,
	now time.Time,
	heldIDs []string,
	limit int,
) ([]string, error) {
	if q == nil {
		return nil, nil
	}
	rows, err := q.Query(ctx, `
select b.profile_id::text
from billing.meter_balances b
where b.meter_key = 'sandbox_runs'
  and b.balance <= 0
  and exists (
    select 1 from billing.meter_ledger l
    where l.profile_id = b.profile_id and l.meter_key = 'sandbox_runs'
      and l.reason = 'sandbox_run' and l.delta < 0
      and l.created_at >= date_trunc('day', $1::timestamptz at time zone 'utc') at time zone 'utc'
  )
  and b.profile_id <> all(coalesce($3::uuid[], '{}'::uuid[]))
order by b.updated_at
limit $2`, now, limit, heldIDs)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// ListPurchasesSince returns completed or refunded purchases with a non-empty
// stripe_session_id and positive amount_cents recorded since since.
func ListPurchasesSince(ctx context.Context, q database.DBTX, since time.Time) ([]PurchaseRevenueRow, error) {
	if q == nil {
		return nil, nil
	}
	rows, err := q.Query(ctx, `
select stripe_session_id, offer_id, profile_id::text, amount_cents, status, created_at
from billing.purchases
where stripe_session_id is not null and btrim(stripe_session_id) <> ''
  and amount_cents > 0
  and status in ('completed', 'refunded')
  and created_at >= $1`, since)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (PurchaseRevenueRow, error) {
		var p PurchaseRevenueRow
		err := row.Scan(&p.StripeSessionID, &p.OfferID, &p.ProfileID, &p.AmountCents, &p.Status, &p.CreatedAt)
		return p, err
	})
}

// ListPurchasesBySessions returns purchases keyed by stripe_session_id.
func ListPurchasesBySessions(ctx context.Context, q database.DBTX, sessions []string) (map[string]PurchaseRevenueRow, error) {
	out := make(map[string]PurchaseRevenueRow, len(sessions))
	if q == nil || len(sessions) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select stripe_session_id, offer_id, profile_id::text, amount_cents, status, created_at
from billing.purchases
where stripe_session_id = any($1::text[])`, sessions)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var p PurchaseRevenueRow
		if err := rows.Scan(&p.StripeSessionID, &p.OfferID, &p.ProfileID, &p.AmountCents, &p.Status, &p.CreatedAt); err != nil {
			return nil, err
		}
		out[p.StripeSessionID] = p
	}
	return out, rows.Err()
}
