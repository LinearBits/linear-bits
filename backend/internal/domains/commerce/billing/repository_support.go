package billing

import (
	"context"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Refund ledger and support audit persistence (migration 158).
//
// These live on *Repository but outside the Store interface on purpose — see
// SupportOpsStore in support_ops.go for why.

func (r *Repository) RecordRefund(ctx context.Context, rec RefundRecord) error {
	var profileID any
	if strings.TrimSpace(rec.ProfileID) != "" {
		uid, err := database.ParseUUID(rec.ProfileID)
		if err != nil {
			return err
		}
		profileID = uid
	}
	var actorID any
	if rec.ActorProfileID != "" {
		uid, err := database.ParseUUID(rec.ActorProfileID)
		if err != nil {
			return err
		}
		actorID = uid
	}
	// on conflict do nothing: the Stripe refund id is unique, so a retried
	// handler call after a successful Stripe refund cannot duplicate the row.
	_, err := r.db.Pool().Exec(ctx, `
insert into billing.refunds
  (profile_id, stripe_charge_id, stripe_session_id, stripe_refund_id, stripe_customer_id,
   amount_cents, currency, reason, note, status, actor_profile_id, actor_email)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
on conflict (stripe_refund_id) do nothing`,
		profileID, rec.StripeChargeID, rec.StripeSessionID, rec.StripeRefundID, rec.StripeCustomerID,
		rec.AmountCents, rec.Currency, rec.Reason, rec.Note, rec.Status,
		actorID, rec.ActorEmail)
	return err
}

func (r *Repository) ListRefunds(ctx context.Context, profileID string, limit int) ([]RefundRecord, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := r.db.Pool().Query(ctx, `
select id::text, coalesce(stripe_charge_id, ''), stripe_refund_id,
       coalesce(stripe_customer_id, ''), amount_cents, currency,
       coalesce(reason, ''), coalesce(note, ''), coalesce(status, ''),
       coalesce(actor_email, ''), created_at
from billing.refunds
where profile_id = $1
order by created_at desc
limit $2`, uid, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]RefundRecord, 0, limit)
	for rows.Next() {
		rec := RefundRecord{ProfileID: profileID}
		if err := rows.Scan(&rec.ID, &rec.StripeChargeID, &rec.StripeRefundID,
			&rec.StripeCustomerID, &rec.AmountCents, &rec.Currency, &rec.Reason,
			&rec.Note, &rec.Status, &rec.ActorEmail, &rec.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, rec)
	}
	return out, rows.Err()
}

// RefundRevenueItem is a succeeded refund ledger row owned by billing, exported
// to downstream accounting bridges without leaking direct table access.
type RefundRevenueItem struct {
	StripeRefundID string
	StripeChargeID string
	AmountCents    int64
	Currency       string
	OccurredAt     time.Time
	ProfileID      string
	Email          string
	DisplayName    string
}

// ListSucceededRefundsSince returns recorded refunds (including partial refunds)
// since the given cutoff with their actual recorded timestamps and customer metadata.
func (r *Repository) ListSucceededRefundsSince(ctx context.Context, since time.Time) ([]RefundRevenueItem, error) {
	if r.profiles == nil {
		return nil, ErrProfileStoreUnavailable
	}
	pool, err := r.db.BypassPool(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := pool.Query(ctx, `
		select btrim(rf.stripe_refund_id),
		       coalesce(nullif(btrim(rf.stripe_session_id), ''), nullif(btrim(rf.stripe_charge_id), ''), btrim(rf.stripe_refund_id)),
		       rf.amount_cents::bigint,
		       lower(coalesce(nullif(btrim(rf.currency), ''), 'usd')),
		       rf.created_at,
		       coalesce(rf.profile_id::text, '')
		  from billing.refunds rf
		 where btrim(rf.stripe_refund_id) <> ''
		   and rf.amount_cents > 0
		   and rf.status in ('succeeded', 'completed')
		   and lower(coalesce(nullif(btrim(rf.currency), ''), 'usd')) ~ '^[a-z]{3}$'
		   and rf.created_at >= $1
		 order by rf.created_at asc, rf.stripe_refund_id asc`, since)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []RefundRevenueItem
	var ids []string
	seen := make(map[string]bool)
	for rows.Next() {
		var item RefundRevenueItem
		if err := rows.Scan(
			&item.StripeRefundID, &item.StripeChargeID, &item.AmountCents,
			&item.Currency, &item.OccurredAt, &item.ProfileID,
		); err != nil {
			return nil, err
		}
		if item.ProfileID != "" && !seen[item.ProfileID] {
			seen[item.ProfileID] = true
			ids = append(ids, item.ProfileID)
		}
		out = append(out, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(ids) > 0 {
		contacts, err := r.profiles.ProfileContactsByIDs(ctx, pool, ids)
		if err != nil {
			return nil, err
		}
		for i := range out {
			if c, ok := contacts[out[i].ProfileID]; ok {
				out[i].Email = c.Email
				out[i].DisplayName = c.DisplayName
			}
		}
	}
	return out, nil
}

func (r *Repository) RecordSupportAudit(ctx context.Context, e SupportAuditEntry) error {
	var actor *identitykit.Profile
	if e.ActorProfileID != "" || e.ActorEmail != "" || e.ActorRole != "" {
		if e.ActorProfileID != "" {
			if _, err := database.ParseUUID(e.ActorProfileID); err != nil {
				return err
			}
		}
		actor = &identitykit.Profile{
			ID:        e.ActorProfileID,
			Email:     e.ActorEmail,
			AdminRole: e.ActorRole,
		}
	}
	return audit.InsertEntryWithMeta(ctx, r.db.Pool(), actor, audit.RequestMeta{
		IPAddress: nullText(e.IP),
		UserAgent: e.UserAgent,
		RequestID: e.RequestID,
	}, audit.Entry{
		Action:   e.Action,
		Resource: e.Resource,
		RecordID: e.RecordID,
		Summary:  e.Summary,
		After:    e.After,
	})
}

func (r *Repository) ProfileEmail(ctx context.Context, profileID string) (string, error) {
	if r.profiles == nil {
		return "", ErrProfileStoreUnavailable
	}
	if _, err := database.ParseUUID(profileID); err != nil {
		return "", err
	}
	contacts, err := r.profiles.ProfileContactsByIDs(ctx, r.db.Pool(), []string{profileID})
	if err != nil {
		return "", err
	}
	return contacts[profileID].Email, nil
}

// RefundTotals aliases billingkit.RefundTotals so admin and billing share one type.
type RefundTotals = billingkit.RefundTotals

// RefundSummary aggregates the ledger for the admin dashboard. Bounded by the
// created_at index; the table only grows by one row per refund issued.
func (r *Repository) RefundSummary(ctx context.Context) (RefundTotals, error) {
	var t RefundTotals
	err := r.db.Pool().QueryRow(ctx, refundSummarySQL).Scan(
		&t.Count30d, &t.AmountCents30d, &t.NonUSDCount30d,
		&t.CountAll, &t.AmountCentsAll, &t.NonUSDCountAll)
	return t, err
}

const refundSummarySQL = `
select
  count(*) filter (where created_at > now() - interval '30 days'),
  coalesce(sum(amount_cents) filter (where created_at > now() - interval '30 days' and currency = 'usd'), 0),
  count(*) filter (where created_at > now() - interval '30 days' and currency <> 'usd'),
  count(*),
  coalesce(sum(amount_cents) filter (where currency = 'usd'), 0),
  count(*) filter (where currency <> 'usd')
from billing.refunds`

func nullText(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func (r *Repository) RecordSubscriptionEvent(ctx context.Context, ev SubscriptionEvent) error {
	uid, err := database.ParseUUID(ev.ProfileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
insert into billing.subscription_events
  (profile_id, status, previous_status, plan_id, previous_plan, stripe_subscription_id)
values ($1, $2, $3, $4, $5, $6)`,
		uid, ev.Status, ev.PreviousStatus, ev.PlanID, ev.PreviousPlan, ev.StripeSubscriptionID)
	return err
}
