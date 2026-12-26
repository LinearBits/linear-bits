package admin

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// referralMilestoneGrant is one milestone bonus applied in a pass.
type referralMilestoneGrant struct {
	referralMilestone
	Until time.Time
}

// referralMilestoneNote is the ledger note on a milestone bonus row.
func referralMilestoneNote(referrals int) string {
	return fmt.Sprintf("Referral milestone: %d friends", referrals)
}

// awardReferralMilestonesOnTx pays every milestone the referrer has reached
// and not been paid, inside the caller's transaction (which already holds the
// referrer's profile row). The count is the member's activated, unrevoked
// invitees, read after this pass's own reward was marked. The award row is
// written first and its primary key decides: a row that already exists means
// somebody paid this milestone, and nothing is applied twice.
func awardReferralMilestonesOnTx(
	ctx context.Context, profiles H1ProfilePort, tx pgx.Tx, referrerID, email string, milestones []referralMilestone, now time.Time,
) ([]referralMilestoneGrant, error) {
	if len(milestones) == 0 {
		return nil, nil
	}
	var rewarded int
	if err := tx.QueryRow(ctx, `
select count(*) from platform.comp_invitations
where source = 'referral' and referrer_profile_id = $1::uuid
  and referrer_rewarded_at is not null and revoked_at is null`, referrerID,
	).Scan(&rewarded); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx,
		`select referrals from platform.referral_milestone_awards where profile_id = $1::uuid`, referrerID)
	if err != nil {
		return nil, err
	}
	awarded := map[int]bool{}
	for rows.Next() {
		var n int
		if err := rows.Scan(&n); err != nil {
			rows.Close()
			return nil, err
		}
		awarded[n] = true
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var grants []referralMilestoneGrant
	for _, m := range referralMilestonesDue(milestones, rewarded, awarded) {
		tag, err := tx.Exec(ctx, `
insert into platform.referral_milestone_awards (profile_id, referrals, reward, awarded_at)
values ($1::uuid, $2, $3, $4)
on conflict (profile_id, referrals) do nothing`, referrerID, m.Referrals, m.Reward, now)
		if err != nil {
			return nil, err
		}
		if tag.RowsAffected() == 0 {
			continue
		}
		window, err := applyCompWithPorts(ctx, profiles, tx, referrerID, referralPlanID, m.Reward)
		if err != nil {
			return nil, err
		}
		var compID string
		if err := tx.QueryRow(ctx, `
insert into platform.comp_invitations
  (email, plan_id, duration, note, expires_at, redeemed_at, redeemed_by_profile_id,
   granted_until, source, granted_from)
values ($1, $2, $3, $4, $5, $5, $6::uuid, $7, 'referral', $8)
returning id::text`,
			email, referralPlanID, m.Reward, referralMilestoneNote(m.Referrals), now, referrerID, window.Until, window.From,
		).Scan(&compID); err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, `
update platform.referral_milestone_awards set comp_invitation_id = $3::uuid
where profile_id = $1::uuid and referrals = $2`, referrerID, m.Referrals, compID); err != nil {
			return nil, err
		}
		grants = append(grants, referralMilestoneGrant{referralMilestone: m, Until: window.Until})
	}
	return grants, nil
}
