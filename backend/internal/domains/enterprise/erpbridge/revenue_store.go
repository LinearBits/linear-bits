package erpbridge

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/pgtext"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// RevenuePosting is one row of billing.erp_revenue_postings: a Stripe money
// movement Pad billing recorded, and whether the ERP has booked it.
type RevenuePosting struct {
	StripeObjectID string
	Kind           string
	ChargeObjectID string
	AmountMinor    int64
	Currency       string
	OccurredAt     time.Time
	Attempts       int
}

// RevenueSource is what billing knows about who paid and for what, read when
// a posting is booked so the ledger holds no personal data.
type RevenueSource struct {
	ProfileID   string
	Email       string
	DisplayName string
	OfferName   string
}

const revenueClaimLease = "5 minutes"

func (r *Repository) revenuePool(ctx context.Context) (*pgxpool.Pool, error) {
	db, err := r.pool()
	if err != nil {
		return nil, err
	}
	pool, berr := db.BypassPool(ctx)
	if berr != nil {
		return nil, fmt.Errorf("erpbridge: RLS bypass pool unavailable: %w", berr)
	}
	if pool == nil {
		return nil, errors.New("erpbridge: RLS bypass pool unavailable")
	}
	return pool, nil
}

// EnqueueChargePostings adds ledger charge rows for purchases recorded since
// `since`. Used when RefundFeed supplies authoritative refund rows so a
// refunded purchase is not double-booked under both cs_... and re_....
func (r *Repository) EnqueueChargePostings(ctx context.Context, since time.Time) (int64, error) {
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return 0, err
	}
	tag, err := pool.Exec(ctx, `
		INSERT INTO billing.erp_revenue_postings
		  (stripe_object_id, kind, charge_object_id, amount_minor, currency, occurred_at)
		SELECT p.stripe_session_id, 'charge', '',
		       p.amount_cents, lower(COALESCE(NULLIF(btrim(o.currency), ''), 'usd')),
		       p.created_at
		  FROM billing.purchases p
		  JOIN billing.offers o ON o.id = p.offer_id
		 WHERE p.stripe_session_id IS NOT NULL AND btrim(p.stripe_session_id) <> ''
		   AND p.amount_cents > 0
		   AND p.status IN ('completed', 'refunded')
		   AND p.created_at >= $1
		ON CONFLICT (stripe_object_id, kind) DO NOTHING`, since)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// EnqueueRevenuePostings adds a ledger row for every purchase billing
// recorded since `since` that has none: its charge, and for a purchase marked
// refunded, its refund. It returns how many rows it added.
func (r *Repository) EnqueueRevenuePostings(ctx context.Context, since time.Time) (int64, error) {
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return 0, err
	}
	tag, err := pool.Exec(ctx, `
		INSERT INTO billing.erp_revenue_postings
		  (stripe_object_id, kind, charge_object_id, amount_minor, currency, occurred_at)
		SELECT p.stripe_session_id, k.kind,
		       CASE WHEN k.kind = 'refund' THEN p.stripe_session_id ELSE '' END,
		       p.amount_cents, lower(COALESCE(NULLIF(btrim(o.currency), ''), 'usd')),
		       CASE WHEN k.kind = 'refund' THEN now() ELSE p.created_at END
		  FROM billing.purchases p
		  JOIN billing.offers o ON o.id = p.offer_id
		  CROSS JOIN (VALUES ('charge'), ('refund')) AS k(kind)
		 WHERE p.stripe_session_id IS NOT NULL AND btrim(p.stripe_session_id) <> ''
		   AND p.amount_cents > 0
		   AND p.status IN ('completed', 'refunded')
		   AND (k.kind = 'charge' OR p.status = 'refunded')
		   AND p.created_at >= $1
		ON CONFLICT (stripe_object_id, kind) DO NOTHING`, since)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// EnqueueRefundPostings records partial and full refunds supplied by the
// billing domain using each refund's actual recorded timestamp.
func (r *Repository) EnqueueRefundPostings(ctx context.Context, refunds []RevenueRefund) (int64, error) {
	if len(refunds) == 0 {
		return 0, nil
	}
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return 0, err
	}
	var (
		refundIDs   = make([]string, 0, len(refunds))
		chargeIDs   = make([]string, 0, len(refunds))
		amounts     = make([]int64, 0, len(refunds))
		currencies  = make([]string, 0, len(refunds))
		occurredAts = make([]time.Time, 0, len(refunds))
	)
	now := time.Now().UTC()
	for _, rf := range refunds {
		refundID := strings.TrimSpace(rf.StripeRefundID)
		chargeID := strings.TrimSpace(rf.StripeChargeID)
		if chargeID == "" {
			chargeID = refundID
		}
		currency := strings.ToLower(strings.TrimSpace(rf.Currency))
		if currency == "" {
			currency = "usd"
		}
		if refundID == "" || rf.AmountCents <= 0 || len(currency) != 3 {
			continue
		}
		occurredAt := rf.OccurredAt
		if occurredAt.IsZero() {
			occurredAt = now
		}
		refundIDs = append(refundIDs, refundID)
		chargeIDs = append(chargeIDs, chargeID)
		amounts = append(amounts, rf.AmountCents)
		currencies = append(currencies, currency)
		occurredAts = append(occurredAts, occurredAt)
	}
	if len(refundIDs) == 0 {
		return 0, nil
	}
	tag, err := pool.Exec(ctx, `
		INSERT INTO billing.erp_revenue_postings
		  (stripe_object_id, kind, charge_object_id, amount_minor, currency, occurred_at)
		SELECT refund_id, 'refund', charge_id, amount_minor, currency, occurred_at
		FROM unnest($1::text[], $2::text[], $3::bigint[], $4::text[], $5::timestamptz[])
		  AS r(refund_id, charge_id, amount_minor, currency, occurred_at)
		ON CONFLICT (stripe_object_id, kind) DO NOTHING`,
		refundIDs, chargeIDs, amounts, currencies, occurredAts)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// DueRevenuePostings atomically claims unbooked rows due for an attempt using
// FOR UPDATE SKIP LOCKED and a short lease on next_attempt_at so concurrent
// replicas cannot double-post the same money movement. Returned rows are sorted
// with charges before refunds, oldest first.
func (r *Repository) DueRevenuePostings(ctx context.Context, limit int) ([]RevenuePosting, error) {
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := pool.Query(ctx, `
		WITH due AS (
		  SELECT stripe_object_id, kind
		    FROM billing.erp_revenue_postings
		   WHERE posted_at IS NULL AND next_attempt_at <= now()
		   ORDER BY (kind = 'refund'), occurred_at, stripe_object_id
		   FOR UPDATE SKIP LOCKED
		   LIMIT $1
		)
		UPDATE billing.erp_revenue_postings p
		   SET next_attempt_at = now() + $2::interval,
		       updated_at = now()
		  FROM due
		 WHERE p.stripe_object_id = due.stripe_object_id
		   AND p.kind = due.kind
		RETURNING p.stripe_object_id, p.kind, p.charge_object_id, p.amount_minor, p.currency, p.occurred_at, p.attempts`,
		limit, revenueClaimLease)
	if err != nil {
		return nil, err
	}
	postings, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (RevenuePosting, error) {
		var p RevenuePosting
		err := row.Scan(&p.StripeObjectID, &p.Kind, &p.ChargeObjectID, &p.AmountMinor, &p.Currency, &p.OccurredAt, &p.Attempts)
		return p, err
	})
	if err != nil {
		return nil, err
	}
	slices.SortFunc(postings, func(a, b RevenuePosting) int {
		aRefund, bRefund := a.Kind == "refund", b.Kind == "refund"
		if aRefund != bRefund {
			if aRefund {
				return 1
			}
			return -1
		}
		if !a.OccurredAt.Equal(b.OccurredAt) {
			if a.OccurredAt.Before(b.OccurredAt) {
				return -1
			}
			return 1
		}
		return cmp.Compare(a.StripeObjectID, b.StripeObjectID)
	})
	return postings, nil
}

// RevenueSourceOf reads who made the purchase behind a ledger row; a
// purchase whose account was closed comes back empty.
func (r *Repository) RevenueSourceOf(ctx context.Context, p RevenuePosting) (RevenueSource, error) {
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return RevenueSource{}, err
	}
	session := revenueSessionID(p)
	var src RevenueSource
	err = pool.QueryRow(ctx, `
		SELECT pu.profile_id::text, COALESCE(pr.email, ''), COALESCE(pr.display_name, ''), COALESCE(o.title, '')
		  FROM billing.purchases pu
		  JOIN billing.offers o ON o.id = pu.offer_id
		  LEFT JOIN public.profiles pr ON pr.id = pu.profile_id
		 WHERE pu.stripe_session_id = $1`, session).Scan(&src.ProfileID, &src.Email, &src.DisplayName, &src.OfferName)
	if err != nil && !database.IsNoRows(err) {
		return RevenueSource{}, err
	}
	return src, nil
}

func revenueSessionID(p RevenuePosting) string {
	if p.Kind == "refund" {
		return p.ChargeObjectID
	}
	return p.StripeObjectID
}

// RevenueSourcesBySessions preloads purchase/offer/profile metadata for a
// batch of due revenue postings in one SQL round-trip.
func (r *Repository) RevenueSourcesBySessions(ctx context.Context, sessions []string) (map[string]RevenueSource, error) {
	out := make(map[string]RevenueSource, len(sessions))
	if len(sessions) == 0 {
		return out, nil
	}
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := pool.Query(ctx, `
		SELECT pu.stripe_session_id, pu.profile_id::text, COALESCE(pr.email, ''), COALESCE(pr.display_name, ''), COALESCE(o.title, '')
		  FROM billing.purchases pu
		  JOIN billing.offers o ON o.id = pu.offer_id
		  LEFT JOIN public.profiles pr ON pr.id = pu.profile_id
		 WHERE pu.stripe_session_id = ANY($1::text[])`, sessions)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var sessionID string
		var src RevenueSource
		if err := rows.Scan(&sessionID, &src.ProfileID, &src.Email, &src.DisplayName, &src.OfferName); err != nil {
			return nil, err
		}
		out[sessionID] = src
	}
	return out, rows.Err()
}

// MarkRevenuePosted records the ERP document a row was booked as.
func (r *Repository) MarkRevenuePosted(ctx context.Context, p RevenuePosting, invoiceID, invoiceNumber string) error {
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return err
	}
	_, err = pool.Exec(ctx, `
		UPDATE billing.erp_revenue_postings
		   SET posted_at = now(), erp_invoice_id = $3, erp_invoice_number = $4,
		       attempts = attempts + 1, last_error = '', updated_at = now()
		 WHERE stripe_object_id = $1 AND kind = $2`, p.StripeObjectID, p.Kind, invoiceID, invoiceNumber)
	return err
}

// MarkRevenueFailed records a failed attempt and when to try again.
func (r *Repository) MarkRevenueFailed(ctx context.Context, p RevenuePosting, cause string, retryAt time.Time) error {
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return err
	}
	_, err = pool.Exec(ctx, `
		UPDATE billing.erp_revenue_postings
		   SET attempts = attempts + 1, last_error = $3, next_attempt_at = $4, updated_at = now()
		 WHERE stripe_object_id = $1 AND kind = $2 AND posted_at IS NULL`, p.StripeObjectID, p.Kind, revenueFailureText(cause), retryAt)
	return err
}

// revenueFailureText bounds an error for last_error. A plain byte cut could
// split a character, Postgres then refused the whole UPDATE, and the row was
// retried every tick without its attempt or backoff ever being recorded.
func revenueFailureText(cause string) string {
	cause = pgtext.Text(cause)
	if len(cause) > 1000 {
		cause = strings.ToValidUTF8(cause[:1000], "")
	}
	return cause
}
