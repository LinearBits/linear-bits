package erpbridge

import (
	"cmp"
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/shared/pgtext"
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

var ErrRevenuePostingNotPending = errors.New("erpbridge: revenue posting not pending")

const (
	revenueClaimLease          = "5 minutes"
	revenueRefundEnqueueLockID = "erpbridge:revenue_refunds"
)

// billing.erp_revenue_postings has no RLS, so revenue posting bookkeeping
// stays on the main pool rather than contending for the small RLS bypass pool.
func (r *Repository) revenuePool(_ context.Context) (*pgxpool.Pool, error) {
	pool := r.db.Pool()
	if pool == nil {
		return nil, errors.New("erpbridge: database pool unavailable")
	}
	return pool, nil
}

// EnqueueChargePostings adds ledger charge rows for purchases recorded since
// `since`. Used when RefundFeed supplies authoritative refund rows so a
// refunded purchase is not double-booked under both cs_... and re_....
func (r *Repository) EnqueueChargePostings(ctx context.Context, since time.Time) (int64, error) {
	return r.enqueuePurchasePostings(ctx, since, false)
}

// EnqueueRevenuePostings adds a ledger row for every purchase billing
// recorded since `since` that has none: its charge, and for a purchase marked
// refunded, its refund. It returns how many rows it added.
func (r *Repository) EnqueueRevenuePostings(ctx context.Context, since time.Time) (int64, error) {
	return r.enqueuePurchasePostings(ctx, since, true)
}

func (r *Repository) enqueuePurchasePostings(ctx context.Context, since time.Time, includeRefunds bool) (int64, error) {
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return 0, err
	}
	if r.ports.Purchases == nil || r.ports.Offers == nil {
		return 0, errors.New("erpbridge: billing/entitlement ownership ports not configured")
	}
	purchases, err := r.ports.Purchases.ListPurchasesSince(ctx, since)
	if err != nil {
		return 0, err
	}
	if len(purchases) == 0 {
		return 0, nil
	}
	offerIDs := uniqueOfferIDs(purchases)
	offers, err := r.ports.Offers.OffersMetadataByIDs(ctx, offerIDs)
	if err != nil {
		return 0, err
	}
	now := time.Now().UTC()
	objectIDs := make([]string, 0, len(purchases)*2)
	kinds := make([]string, 0, len(purchases)*2)
	chargeIDs := make([]string, 0, len(purchases)*2)
	amounts := make([]int64, 0, len(purchases)*2)
	currencies := make([]string, 0, len(purchases)*2)
	occurredAts := make([]time.Time, 0, len(purchases)*2)
	for _, p := range purchases {
		currency := strings.ToLower(strings.TrimSpace(offers[p.OfferID].Currency))
		if currency == "" {
			currency = "usd"
		}
		objectIDs = append(objectIDs, p.StripeSessionID)
		kinds = append(kinds, "charge")
		chargeIDs = append(chargeIDs, "")
		amounts = append(amounts, p.AmountCents)
		currencies = append(currencies, currency)
		occurredAts = append(occurredAts, p.CreatedAt)
		if includeRefunds && p.Status == "refunded" {
			objectIDs = append(objectIDs, p.StripeSessionID)
			kinds = append(kinds, "refund")
			chargeIDs = append(chargeIDs, p.StripeSessionID)
			amounts = append(amounts, p.AmountCents)
			currencies = append(currencies, currency)
			occurredAts = append(occurredAts, now)
		}
	}
	var affected int64
	const insertSQL = `
		INSERT INTO billing.erp_revenue_postings
		  (stripe_object_id, kind, charge_object_id, amount_minor, currency, occurred_at)
		SELECT obj_id, kind, charge_id, amount_minor, currency, occurred_at
		  FROM unnest($1::text[], $2::text[], $3::text[], $4::bigint[], $5::text[], $6::timestamptz[])
		    AS r(obj_id, kind, charge_id, amount_minor, currency, occurred_at)
		 WHERE r.kind <> 'refund'
		    OR NOT EXISTS (
		      SELECT 1
		        FROM billing.erp_revenue_postings existing
		       WHERE existing.kind = 'refund'
		         AND existing.charge_object_id = r.charge_id
		    )
		ON CONFLICT (stripe_object_id, kind) DO NOTHING`
	if includeRefunds {
		err = pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
			if _, lockErr := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", revenueRefundEnqueueLockID); lockErr != nil {
				return lockErr
			}
			tag, execErr := tx.Exec(ctx, insertSQL, objectIDs, kinds, chargeIDs, amounts, currencies, occurredAts)
			if execErr != nil {
				return execErr
			}
			affected = tag.RowsAffected()
			return nil
		})
	} else {
		tag, execErr := pool.Exec(ctx, insertSQL, objectIDs, kinds, chargeIDs, amounts, currencies, occurredAts)
		err = execErr
		if err == nil {
			affected = tag.RowsAffected()
		}
	}
	if err != nil {
		return 0, err
	}
	return affected, nil
}

func uniqueOfferIDs(purchases []PurchaseRevenueRow) []string {
	seen := make(map[string]struct{}, len(purchases))
	out := make([]string, 0, len(purchases))
	for _, p := range purchases {
		if p.OfferID == "" {
			continue
		}
		if _, dup := seen[p.OfferID]; !dup {
			seen[p.OfferID] = struct{}{}
			out = append(out, p.OfferID)
		}
	}
	return out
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
	var affected int64
	err = pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		if _, lockErr := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", revenueRefundEnqueueLockID); lockErr != nil {
			return lockErr
		}
		tag, execErr := tx.Exec(ctx, `
			INSERT INTO billing.erp_revenue_postings
			  (stripe_object_id, kind, charge_object_id, amount_minor, currency, occurred_at)
			SELECT refund_id, 'refund', charge_id, amount_minor, currency, occurred_at
			FROM unnest($1::text[], $2::text[], $3::bigint[], $4::text[], $5::timestamptz[])
			  AS r(refund_id, charge_id, amount_minor, currency, occurred_at)
			WHERE NOT EXISTS (
			  SELECT 1
			    FROM billing.erp_revenue_postings existing
			   WHERE existing.kind = 'refund'
			     AND existing.stripe_object_id = r.charge_id
			     AND existing.charge_object_id = r.charge_id
			)
			ON CONFLICT (stripe_object_id, kind) DO NOTHING`,
			refundIDs, chargeIDs, amounts, currencies, occurredAts)
		if execErr != nil {
			return execErr
		}
		affected = tag.RowsAffected()
		return nil
	})
	if err != nil {
		return 0, err
	}
	return affected, nil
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
		  SELECT p.stripe_object_id, p.kind
		    FROM billing.erp_revenue_postings p
		   WHERE p.posted_at IS NULL AND p.next_attempt_at <= now()
		     AND NOT (
		       p.kind = 'refund'
		       AND p.stripe_object_id = p.charge_object_id
		       AND EXISTS (
		         SELECT 1
		           FROM billing.erp_revenue_postings r2
		          WHERE r2.kind = 'refund'
		            AND r2.charge_object_id = p.charge_object_id
		            AND r2.stripe_object_id <> p.stripe_object_id
		       )
		     )
		   ORDER BY (p.kind = 'refund'), p.occurred_at, p.stripe_object_id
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
	sources, err := r.RevenueSourcesBySessions(ctx, []string{revenueSessionID(p)})
	if err != nil {
		return RevenueSource{}, err
	}
	return sources[revenueSessionID(p)], nil
}

func revenueSessionID(p RevenuePosting) string {
	if p.Kind == "refund" {
		return p.ChargeObjectID
	}
	return p.StripeObjectID
}

// RevenueSourcesBySessions preloads purchase/offer/profile metadata for a
// batch of due revenue postings in one round-trip per canonical owner.
func (r *Repository) RevenueSourcesBySessions(ctx context.Context, sessions []string) (map[string]RevenueSource, error) {
	out := make(map[string]RevenueSource, len(sessions))
	if len(sessions) == 0 {
		return out, nil
	}
	if r.ports.Purchases == nil || r.ports.Offers == nil || r.ports.Profiles == nil {
		return nil, errors.New("erpbridge: ownership ports not configured for revenue sources")
	}
	bySession, err := r.ports.Purchases.ListPurchasesBySessions(ctx, sessions)
	if err != nil {
		return nil, err
	}
	if len(bySession) == 0 {
		return out, nil
	}
	offerSeen := make(map[string]struct{}, len(bySession))
	offerIDs := make([]string, 0, len(bySession))
	profSeen := make(map[string]struct{}, len(bySession))
	profIDs := make([]string, 0, len(bySession))
	for _, p := range bySession {
		if p.OfferID != "" {
			if _, dup := offerSeen[p.OfferID]; !dup {
				offerSeen[p.OfferID] = struct{}{}
				offerIDs = append(offerIDs, p.OfferID)
			}
		}
		if p.ProfileID != "" {
			if _, dup := profSeen[p.ProfileID]; !dup {
				profSeen[p.ProfileID] = struct{}{}
				profIDs = append(profIDs, p.ProfileID)
			}
		}
	}
	offers, err := r.ports.Offers.OffersMetadataByIDs(ctx, offerIDs)
	if err != nil {
		return nil, err
	}
	profiles, err := r.ports.Profiles.ContactsByIDs(ctx, profIDs)
	if err != nil {
		return nil, err
	}
	for sessionID, pu := range bySession {
		offer, hasOffer := offers[pu.OfferID]
		if !hasOffer {
			continue
		}
		pr := profiles[pu.ProfileID]
		out[sessionID] = RevenueSource{
			ProfileID:   pu.ProfileID,
			Email:       pr.Email,
			DisplayName: pr.DisplayName,
			OfferName:   offer.Title,
		}
	}
	return out, nil
}

// MarkRevenuePosted records the ERP document a row was booked as.
// It returns ErrRevenuePostingNotPending when no unposted row matches.
func (r *Repository) MarkRevenuePosted(ctx context.Context, p RevenuePosting, invoiceID, invoiceNumber string) error {
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return err
	}
	tag, err := pool.Exec(ctx, `
		UPDATE billing.erp_revenue_postings
		   SET posted_at = now(), erp_invoice_id = $3, erp_invoice_number = $4,
		       attempts = attempts + 1, last_error = '', updated_at = now()
		 WHERE stripe_object_id = $1 AND kind = $2 AND posted_at IS NULL`, p.StripeObjectID, p.Kind, invoiceID, invoiceNumber)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrRevenuePostingNotPending
	}
	return nil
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

// MarkRevenueFailedWithBackoff increments attempts atomically and schedules
// next_attempt_at using exponential backoff computed from the incremented
// attempts count (capped at revenueRetryMax).
func (r *Repository) MarkRevenueFailedWithBackoff(ctx context.Context, p RevenuePosting, cause string, now time.Time) (bool, error) {
	pool, err := r.revenuePool(ctx)
	if err != nil {
		return false, err
	}
	tag, err := pool.Exec(ctx, `
		UPDATE billing.erp_revenue_postings
		   SET attempts = attempts + 1,
		       last_error = $3,
		       next_attempt_at = $4::timestamptz + make_interval(secs => LEAST($6::double precision, $5::double precision * power(2::double precision, LEAST(attempts + 1, 9)))),
		       updated_at = now()
		 WHERE stripe_object_id = $1 AND kind = $2 AND posted_at IS NULL`,
		p.StripeObjectID,
		p.Kind,
		revenueFailureText(cause),
		now,
		float64(revenueRetryBase/time.Second),
		float64(revenueRetryMax/time.Second),
	)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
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
