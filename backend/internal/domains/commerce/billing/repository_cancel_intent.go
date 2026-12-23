package billing

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func (r *Repository) ClaimSaveOfferDiscount(ctx context.Context, profileID, subscriptionID, planID, reason, note string) (int64, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, false, err
	}
	var id int64
	err = r.db.Pool().QueryRow(ctx, `
insert into billing.subscription_events
  (profile_id, status, previous_status, plan_id, previous_plan, stripe_subscription_id,
   cancel_reason, cancel_note, save_offer)
values ($1, 'cancel_intent', '', $3, '', $2, $4, $5, $6)
on conflict (profile_id) where status = 'cancel_intent' and save_offer = 'discount'
do nothing
returning id`,
		uid, subscriptionID, strings.ToLower(strings.TrimSpace(planID)), reason, note, saveOfferDiscount,
	).Scan(&id)
	if database.IsNoRows(err) {
		return 0, true, nil
	}
	return id, false, err
}

func (r *Repository) ReleaseSaveOfferDiscountClaim(ctx context.Context, eventID int64, profileID string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
update billing.subscription_events
   set save_offer = ''
 where id = $1 and profile_id = $2 and status = 'cancel_intent' and save_offer = $3`,
		eventID, uid, saveOfferDiscount)
	return err
}

func (r *Repository) BillingInterval(ctx context.Context, profileID string) (string, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return "", err
	}
	var interval string
	err = r.db.Pool().QueryRow(ctx, `
select coalesce(billing_interval, '') from public.profiles where id=$1::uuid`, uid).Scan(&interval)
	if database.IsNoRows(err) {
		return "", nil
	}
	return interval, err
}

func (r *Repository) SaveOfferDiscountTaken(ctx context.Context, profileID string) (bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	var taken bool
	err = r.db.Pool().QueryRow(ctx, `
select exists (
  select 1 from billing.subscription_events
  where profile_id = $1 and status = 'cancel_intent' and save_offer = $2
)`, uid, saveOfferDiscount).Scan(&taken)
	return taken, err
}

func (r *Repository) RecordCancelIntent(ctx context.Context, profileID, subscriptionID, planID, reason, note, offer string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
insert into billing.subscription_events
  (profile_id, status, previous_status, plan_id, previous_plan, stripe_subscription_id,
   cancel_reason, cancel_note, save_offer)
values ($1, 'cancel_intent', '', $3, '', $2, $4, $5, $6)`,
		uid, subscriptionID, strings.ToLower(strings.TrimSpace(planID)), reason, note, offer)
	return err
}

func (r *Repository) RecordCheckoutStart(ctx context.Context, profileID, planID, interval, priceBook string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
insert into billing.checkout_starts (profile_id, plan_id, interval, price_book)
values ($1, $2, $3, $4)`,
		uid, strings.ToLower(strings.TrimSpace(planID)), normalizeInterval(interval), priceBook)
	return err
}
