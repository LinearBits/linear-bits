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
