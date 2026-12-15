package entitlement

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

// RevokeGrantsByStripeRef revokes every still-active grant that a Stripe payment
// created. Used when that payment is refunded or disputed — otherwise the buyer
// keeps the entitlement and the money.
func (e *Engine) RevokeGrantsByStripeRef(ctx context.Context, profileID, stripeRef string) (int64, error) {
	if e == nil || e.db == nil {
		return 0, fmt.Errorf("engine unavailable")
	}
	stripeRef = strings.TrimSpace(stripeRef)
	if stripeRef == "" {
		return 0, nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	tag, err := e.db.Pool().Exec(ctx, `
update billing.grants set revoked_at = now()
where profile_id = $1 and stripe_ref = $2 and revoked_at is null`, pid, stripeRef)
	if err != nil {
		return 0, err
	}
	if tag.RowsAffected() > 0 {
		e.InvalidateResolveCache(profileID)
	}
	return tag.RowsAffected(), nil
}

// ReverseMeterGrant claws back metered credits a Stripe payment added, clamped
// to the balance still on hand (already-spent credits cannot go negative). The
// reversal is keyed by (reason, refID) like every other ledger write, so a
// re-delivered refund event is a no-op.
func (e *Engine) ReverseMeterGrant(ctx context.Context, profileID, meterKey, refID, reason string) error {
	if e == nil || e.db == nil {
		return fmt.Errorf("engine unavailable")
	}
	refID = strings.TrimSpace(refID)
	if refID == "" {
		return nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return err
	}
	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	// The clamp is read under the balance row lock every ledger write takes.
	// Read outside it, a spend landing between the read and the debit made the
	// clamped debit overdraw; the ledger refused it without an error and the
	// refund was acknowledged with nothing reversed, for good.
	var balance int32
	err = tx.QueryRow(ctx, `
select balance from billing.meter_balances
where profile_id = $1 and meter_key = $2
for update`, pid, meterKey).Scan(&balance)
	if database.IsNoRows(err) {
		return nil
	}
	if err != nil {
		return err
	}
	// Net of every row under this ref, not just the credit: a refund and a later
	// dispute of the same charge are two reasons, so each passes the ledger's
	// (reason, ref) idempotency, and the second must only take what the first
	// left behind — never the balance other purchases paid for.
	var outstanding int32
	err = tx.QueryRow(ctx, `
select coalesce(sum(delta), 0)::int from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and ref_id = $3`, pid, meterKey, refID).Scan(&outstanding)
	if err != nil {
		return err
	}
	clawback := min(int(outstanding), int(balance))
	if clawback <= 0 {
		return nil
	}
	if _, _, err := adjustOnTxWithGrant(ctx, tx, pid, meterKey, -clawback, reason, refID, "", 0); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// ReverseMeterGrantsByRef claws back every meter a Stripe payment credited.
// FulfillOffer credits whichever meter the offer's grant rules name, so the
// ledger — not a fixed meter key — is the record of what the money bought.
// Each meter keeps ReverseMeterGrant's clamp and idempotency.
func (e *Engine) ReverseMeterGrantsByRef(ctx context.Context, profileID, refID, reason string) error {
	if e == nil || e.db == nil {
		return fmt.Errorf("engine unavailable")
	}
	refID = strings.TrimSpace(refID)
	if refID == "" {
		return nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return err
	}
	rows, err := e.db.Pool().Query(ctx, `
select distinct meter_key from billing.meter_ledger
where profile_id = $1 and ref_id = $2 and delta > 0
order by meter_key`, pid, refID)
	if err != nil {
		return err
	}
	meters := make([]string, 0, 2)
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			rows.Close()
			return err
		}
		meters = append(meters, key)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	for _, key := range meters {
		if err := e.ReverseMeterGrant(ctx, profileID, key, refID, reason); err != nil {
			return fmt.Errorf("reverse meter %q for ref %s: %w", key, refID, err)
		}
	}
	return nil
}

// MarkPurchasesRefunded closes the purchase rows a Stripe Checkout Session
// recorded once its payment is refunded or disputed. HasOfferAccess reads these
// rows directly, so revoking the grants alone left the offer open forever.
func (e *Engine) MarkPurchasesRefunded(ctx context.Context, profileID, stripeSessionID string) (int64, error) {
	if e == nil || e.db == nil {
		return 0, fmt.Errorf("engine unavailable")
	}
	stripeSessionID = strings.TrimSpace(stripeSessionID)
	if stripeSessionID == "" {
		return 0, nil
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	tag, err := e.db.Pool().Exec(ctx, `
update billing.purchases set status = $3
where profile_id = $1 and stripe_session_id = $2 and status <> $3`,
		pid, stripeSessionID, PurchaseRefunded)
	if err != nil {
		return 0, err
	}
	if tag.RowsAffected() > 0 {
		e.InvalidateResolveCache(profileID)
	}
	return tag.RowsAffected(), nil
}

// RecordPurchase is idempotent per Checkout Session. A refunded row stays
// refunded: a replayed or resynced checkout must not reopen an offer whose
// money has gone back.
func (e *Engine) RecordPurchase(ctx context.Context, p Purchase) (string, error) {
	if e == nil || e.db == nil {
		return "", fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(p.ProfileID)
	if err != nil {
		return "", err
	}
	var id string
	err = e.db.Pool().QueryRow(ctx, `
insert into billing.purchases (profile_id, offer_id, stripe_session_id, amount_cents, status)
values ($1,$2,nullif($3,''),$4,coalesce(nullif($5,''),'completed'))
on conflict (stripe_session_id) do update set status = case
  when billing.purchases.status = $6 then billing.purchases.status
  else excluded.status end
returning id::text`,
		pid, p.OfferID, p.StripeSessionID, p.AmountCents, p.Status, PurchaseRefunded).Scan(&id)
	return id, err
}

func (e *Engine) ListPurchases(ctx context.Context, profileID string, limit int) ([]Purchase, error) {
	if e == nil || e.db == nil {
		return nil, fmt.Errorf("engine unavailable")
	}
	if limit <= 0 {
		limit = 50
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := e.db.Pool().Query(ctx, `
select id::text, profile_id::text, offer_id, coalesce(stripe_session_id,''), amount_cents, status, created_at
from billing.purchases where profile_id = $1 order by created_at desc limit $2`, pid, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]Purchase, 0)
	for rows.Next() {
		var p Purchase
		if err := rows.Scan(&p.ID, &p.ProfileID, &p.OfferID, &p.StripeSessionID, &p.AmountCents, &p.Status, &p.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (e *Engine) UpsertSubscriptionItem(ctx context.Context, item SubscriptionItem) error {
	if e == nil || e.db == nil {
		return fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(item.ProfileID)
	if err != nil {
		return err
	}
	_, err = e.db.Pool().Exec(ctx, `
insert into billing.subscription_items
  (profile_id, offer_id, quantity, stripe_subscription_item_id, stripe_subscription_id, status, current_period_end, updated_at)
values ($1,$2,$3,nullif($4,''),nullif($5,''),coalesce(nullif($6,''),'active'),$7, now())
on conflict (profile_id, offer_id) do update set
  quantity = excluded.quantity,
  stripe_subscription_item_id = excluded.stripe_subscription_item_id,
  stripe_subscription_id = coalesce(excluded.stripe_subscription_id, billing.subscription_items.stripe_subscription_id),
  status = excluded.status,
  current_period_end = excluded.current_period_end,
  updated_at = now()`,
		pid, item.OfferID, item.Quantity, item.StripeSubscriptionItemID, item.StripeSubscriptionID, item.Status, item.CurrentPeriodEnd)
	if err == nil {
		e.InvalidateResolveCache(item.ProfileID)
	}
	return err
}

func (e *Engine) CancelSubscriptionItem(ctx context.Context, profileID, offerID string) error {
	if e == nil || e.db == nil {
		return fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = e.db.Pool().Exec(ctx, `
update billing.subscription_items set status = 'canceled', updated_at = now()
where profile_id = $1 and offer_id = $2`, pid, offerID)
	if err == nil {
		e.InvalidateResolveCache(profileID)
	}
	return err
}

// CancelSubscriptionItemsForStripeSubExcept cancels the open (not yet canceled)
// addons that belong to stripeSubID but whose offer_id is not in keep. keep
// empty cancels every open item scoped to that Stripe subscription. Items from
// other subscriptions are left alone.
func (e *Engine) CancelSubscriptionItemsForStripeSubExcept(ctx context.Context, profileID, stripeSubID string, keep []string) error {
	if e == nil || e.db == nil {
		return fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return err
	}
	stripeSubID = strings.TrimSpace(stripeSubID)
	if stripeSubID == "" {
		return nil
	}
	if len(keep) == 0 {
		_, err = e.db.Pool().Exec(ctx, `
update billing.subscription_items set status = 'canceled', updated_at = now()
where profile_id = $1 and status <> 'canceled' and stripe_subscription_id = $2`, pid, stripeSubID)
		if err == nil {
			e.InvalidateResolveCache(profileID)
		}
		return err
	}
	// Also cancel legacy rows (null stripe_subscription_id) whose offer is gone
	// from this sync — unique(profile, offer) means one row per offer — but
	// only once their paid period is over. Nothing ties a legacy row to this
	// subscription; one still billed by its own subscription gets that id on
	// its next event, and until then it is inside a period it paid for.
	_, err = e.db.Pool().Exec(ctx, `
update billing.subscription_items set status = 'canceled', updated_at = now()
where profile_id = $1 and status <> 'canceled'
  and not (offer_id = any($3::text[]))
  and (stripe_subscription_id = $2
       or (stripe_subscription_id is null and current_period_end < now()))`,
		pid, stripeSubID, keep)
	if err == nil {
		e.InvalidateResolveCache(profileID)
	}
	return err
}

func (e *Engine) GetSubscriptionItem(ctx context.Context, profileID, offerID string) (*SubscriptionItem, error) {
	if e == nil || e.db == nil {
		return nil, fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	var item SubscriptionItem
	var period *time.Time
	err = e.db.Pool().QueryRow(ctx, `
select id::text, profile_id::text, offer_id, quantity, coalesce(stripe_subscription_item_id,''),
       coalesce(stripe_subscription_id,''), status, current_period_end
from billing.subscription_items where profile_id = $1 and offer_id = $2`, pid, offerID).
		Scan(&item.ID, &item.ProfileID, &item.OfferID, &item.Quantity, &item.StripeSubscriptionItemID,
			&item.StripeSubscriptionID, &item.Status, &period)
	if err != nil {
		if database.IsNoRows(err) {
			return nil, nil
		}
		return nil, err
	}
	item.CurrentPeriodEnd = period
	return &item, nil
}

// ErrOfferGrantsNothing means a paid offer resolved no applicable grant rule:
// it has none, or every entitlement it names is inactive or unknown.
var ErrOfferGrantsNothing = errors.New("offer grants nothing")

func (e *Engine) FulfillOffer(ctx context.Context, profileID, offerID, stripeRef string, quantity int) error {
	if e == nil || e.Registry == nil || e.db == nil {
		return fmt.Errorf("engine unavailable")
	}
	if _, err := e.Registry.Load(ctx); err != nil {
		return err
	}
	if quantity <= 0 {
		quantity = 1
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return err
	}
	rules := e.Registry.RulesFor(ctx, RuleSourceOffer, offerID)
	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	applied := 0
	for _, rule := range rules {
		if rule.ContentRefType != "" || rule.ContentRefID != "" {
			if _, err := tx.Exec(ctx, `
insert into billing.grants
  (profile_id, source_kind, source_id, entitlement_key, content_ref_type, content_ref_id, amount, starts_at, expires_at, stripe_ref)
values ($1,$2,nullif($3,''),null,nullif($4,''),nullif($5,''),null,now(),null,nullif($6,''))
on conflict (profile_id, stripe_ref, coalesce(entitlement_key,''), coalesce(content_ref_type,''), coalesce(content_ref_id,''))
  where stripe_ref is not null
do update set expires_at = excluded.expires_at`,
				pid, GrantPurchase, offerID, rule.ContentRefType, rule.ContentRefID, stripeRef); err != nil {
				return err
			}
			applied++
			continue
		}
		if rule.EntitlementKey == "" {
			continue
		}
		def, ok := e.Registry.Entitlement(ctx, rule.EntitlementKey)
		if !ok {
			continue
		}
		if def.Kind == "flag" {
			if _, err := tx.Exec(ctx, `
insert into billing.grants
  (profile_id, source_kind, source_id, entitlement_key, content_ref_type, content_ref_id, amount, starts_at, expires_at, stripe_ref)
values ($1,$2,nullif($3,''),nullif($4,''),'','',null,now(),null,nullif($5,''))
on conflict (profile_id, stripe_ref, coalesce(entitlement_key,''), coalesce(content_ref_type,''), coalesce(content_ref_id,''))
  where stripe_ref is not null
do update set expires_at = excluded.expires_at`,
				pid, GrantPurchase, offerID, rule.EntitlementKey, stripeRef); err != nil {
				return err
			}
			applied++
			continue
		}
		// A purchase only ever credits. NULL (and the Unlimited sentinel, -1)
		// mean "unlimited" on a plan rule, which a ledger cannot hold; read as a
		// delta, -1 would DEBIT the buyer for what they just paid for.
		if rule.Amount == nil || *rule.Amount <= 0 {
			continue
		}
		delta := *rule.Amount * quantity
		if err := adjustOnTx(ctx, tx, pid, rule.EntitlementKey, delta, "purchase", stripeRef, ""); err != nil {
			return err
		}
		applied++
	}
	if applied == 0 {
		// The customer paid; committing nothing would ACK the webhook with no
		// trace. Failing keeps the claim open and visible in Admin → Webhooks
		// until an operator restores the offer's rules or entitlement.
		return fmt.Errorf("%w: offer %q", ErrOfferGrantsNothing, offerID)
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	e.InvalidateResolveCache(profileID)
	telemetry.EntitlementEvent(ctx, "offer_fulfilled", "", "", "ok", "offer_id", offerID, "quantity", quantity, "applied_rules", applied)
	return nil
}

// AdminCreateGrantParams is the atomic admin grant path used by the catalog UI.
type AdminCreateGrantParams struct {
	ProfileID      string
	ActorProfileID string
	EntitlementKey string
	ContentRefType string
	ContentRefID   string
	// MeterAmount, when non-nil, adjusts the meter ledger only. The grant row
	// stores Amount=nil so Resolve Limits are not double-inflated.
	MeterAmount *int
	Reason      string
	ExpiresAt   *time.Time
	Replace     bool
	// OperationRef names the operator's intent (derived from the request's
	// Idempotency-Key). A second call with the same ref returns the first
	// grant with Replayed set and writes nothing. Empty means unkeyed.
	OperationRef string
}

// AdminCreateGrant atomically revokes prior admin grants (when Replace),
// inserts the grant row, and optionally adjusts a meter — one transaction.
func (e *Engine) AdminCreateGrant(ctx context.Context, p AdminCreateGrantParams) (string, error) {
	mutation, err := e.AdminCreateGrantWithAudit(ctx, p, nil)
	return mutation.ID, err
}
