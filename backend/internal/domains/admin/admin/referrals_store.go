package admin

import (
	"context"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

// referralCodeFor returns the member's code, minting one only when allowed.
func referralCodeFor(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, profileID string, mintIfMissing bool) (string, error) {
	var code string
	err := q.QueryRow(ctx,
		`select code from public.referral_codes where profile_id = $1::uuid`, profileID,
	).Scan(&code)
	if err == nil {
		return code, nil
	}
	if !database.IsNoRows(err) {
		return "", err
	}
	if !mintIfMissing {
		return "", nil
	}
	for attempt := 0; attempt < referralCodeAttempts; attempt++ {
		candidate, err := newReferralCode()
		if err != nil {
			return "", err
		}
		// A second request racing the first lands on the profile's row and gets
		// whatever the winner wrote; only a code collision (unique on code)
		// surfaces as an error, and that is retried with a fresh draw.
		err = q.QueryRow(ctx, `
insert into public.referral_codes (profile_id, code)
values ($1::uuid, $2)
on conflict (profile_id) do update set profile_id = excluded.profile_id
returning code`, profileID, candidate).Scan(&code)
		if err == nil {
			return code, nil
		}
		if !database.IsUniqueViolation(err) {
			return "", err
		}
	}
	return "", errReferralCodeCollision
}

func (h *Handler) populateReferralStatus(
	ctx context.Context,
	profileID, code string,
	program referralProgram,
	status *referralStatus,
) error {
	var rewardedInWindow, milestoneCount int
	var claimedUntil *time.Time
	if err := h.db.Pool().QueryRow(ctx, `
select
  count(*) filter (where c.referrer_profile_id = $1::uuid and c.redeemed_at is not null and c.revoked_at is null),
  count(*) filter (where c.referrer_profile_id = $1::uuid and c.referrer_rewarded_at is not null and c.revoked_at is null),
  count(*) filter (where c.referrer_profile_id = $1::uuid and c.referrer_rewarded_at >= $2 and c.revoked_at is null),
  count(*) filter (where c.referrer_profile_id = $1::uuid and c.redeemed_at is not null
                     and c.revoked_at is null and c.referrer_rewarded_at is null),
  count(*) filter (where c.referrer_profile_id = $1::uuid and c.referrer_rewarded_at is not null
                     and c.revoked_at is null),
  max(c.granted_until) filter (where c.redeemed_by_profile_id = $1::uuid and c.referral_claim and c.revoked_at is null),
  exists (select 1 from public.referral_codes rc where rc.profile_id = $1::uuid and rc.disabled_at is not null),
  (select count(*) from public.referral_visits v where $3 <> '' and v.code = $3)
from public.comp_invitations c
where c.source = 'referral'
  and (c.referrer_profile_id = $1::uuid or c.redeemed_by_profile_id = $1::uuid)`,
		profileID, time.Now().UTC().Add(-program.window()), code,
	).Scan(&status.Invited, &status.Rewarded, &rewardedInWindow, &status.Pending, &milestoneCount,
		&claimedUntil, &status.CodeDisabled, &status.Visits); err != nil {
		return err
	}
	status.RewardsRemaining = max(0, program.RewardCap-rewardedInWindow)
	if claimedUntil != nil {
		formatted := claimedUntil.UTC().Format(time.RFC3339)
		status.ClaimedUntil = &formatted
	}

	awardedAt := map[int]time.Time{}
	awardRows, err := h.db.Pool().Query(ctx, `
select referrals, awarded_at from public.referral_milestone_awards where profile_id = $1::uuid`, profileID)
	if err != nil {
		return err
	}
	for awardRows.Next() {
		var n int
		var at time.Time
		if err := awardRows.Scan(&n, &at); err != nil {
			awardRows.Close()
			return err
		}
		awardedAt[n] = at
	}
	awardRows.Close()
	if err := awardRows.Err(); err != nil {
		return err
	}
	status.Program = referralProgramViewFor(program, milestoneCount, awardedAt)

	historyRows, err := h.db.Pool().Query(ctx, `
select c.id::text, coalesce(c.email, ''), c.redeemed_at, c.referrer_rewarded_at, c.revoked_at
from public.comp_invitations c
where c.source = 'referral' and c.referrer_profile_id = $1::uuid and c.redeemed_at is not null
order by c.redeemed_at desc, c.id desc
limit $2`, profileID, referralHistoryLimit)
	if err != nil {
		return err
	}
	defer historyRows.Close()
	for historyRows.Next() {
		var id, email string
		var joinedAt time.Time
		var rewardedAt, revokedAt *time.Time
		if err := historyRows.Scan(&id, &email, &joinedAt, &rewardedAt, &revokedAt); err != nil {
			return err
		}
		row := referralHistoryRow{
			ID: id, Friend: referralFriendLabel(email),
			Status:   referralClaimStatus(rewardedAt, revokedAt),
			JoinedAt: joinedAt.UTC().Format(time.RFC3339),
		}
		if rewardedAt != nil {
			formatted := rewardedAt.UTC().Format(time.RFC3339)
			row.RewardedAt = &formatted
		}
		status.History = append(status.History, row)
	}
	return historyRows.Err()
}

func (h *Handler) claimReferral(
	ctx context.Context,
	p *identitykit.Profile,
	r *http.Request,
	code string,
	program referralProgram,
) (time.Time, bool, error) {
	var until time.Time
	committed, err := h.commitUserBillingMutationOnly(ctx, p, r, p.ID,
		"Claimed "+compDurationLabel(program.RefereeReward)+" with referral code "+code,
		func(tx pgx.Tx) error {
			var grantErr error
			until, grantErr = claimReferralOnTx(ctx, tx, p.ID, code, program.RefereeReward)
			return grantErr
		})
	return until, committed, err
}

// claimReferralOnTx checks every rule and, when they all hold, writes the
// claimant's week. The checks run inside the caller's transaction, after the
// profile row is locked, so two claims from one account run in turn.
//
//   - the code belongs to somebody — and somebody else, not a second account
//     on the referrer's own inbox;
//   - the claimant has proved their address, the same bar the drip mail uses:
//     a free week on an unverified address is a free week per mailbox typo;
//   - the account has never claimed before and has never paid. Referrals buy
//     new members; a lapsed subscriber is a win-back, which is a different offer.
//
// reward is the program's referee reward (a comp duration).
func claimReferralOnTx(ctx context.Context, tx pgx.Tx, claimantID, code, reward string) (time.Time, error) {
	if _, ok := compDurations[reward]; !ok {
		reward = referralDuration
	}
	var referrerID string
	err := tx.QueryRow(ctx,
		`select profile_id::text from public.referral_codes where code = $1 and disabled_at is null`, code,
	).Scan(&referrerID)
	if database.IsNoRows(err) {
		return time.Time{}, errReferralUnknownCode
	}
	if err != nil {
		return time.Time{}, err
	}
	if referrerID == claimantID {
		return time.Time{}, errReferralSelf
	}

	var email, referrerEmail string
	var verified, claimedBefore, paidBefore bool
	if err := tx.QueryRow(ctx, `
select
  lower(coalesce(p.email, '')),
  (select lower(coalesce(r.email, '')) from public.profiles r where r.id = $2::uuid),
  p.email_verified_at is not null or exists (
    select 1 from public.auth_identities i
    where i.profile_id = p.id and i.email_verified
      and lower(btrim(i.email)) = lower(btrim(p.email))
  ),
  -- referral_claim, not referrer_profile_id: erasing the referrer nulls the
  -- latter, and the claimant could then claim again with a fresh code. The
  -- note is the claim's own mark for a row written before migration 419.
  exists (
    select 1 from public.comp_invitations c
    where c.source = 'referral'
      and (c.referral_claim or c.note like 'Referral: %')
      and c.redeemed_by_profile_id = p.id
  ),
  nullif(btrim(coalesce(p.stripe_customer_id, '')), '') is not null
    or nullif(btrim(coalesce(p.stripe_subscription_id, '')), '') is not null
    or exists (select 1 from billing.purchases b where b.profile_id = p.id)
    or exists (
      select 1 from billing.subscription_events e
      where e.profile_id = p.id
        and lower(e.status) in ('active', 'trialing', 'past_due', 'unpaid', 'canceled')
    )
from public.profiles p
where p.id = $1::uuid and not p.is_anonymous`, claimantID, referrerID,
	).Scan(&email, &referrerEmail, &verified, &claimedBefore, &paidBefore); err != nil {
		return time.Time{}, err
	}
	// A second account on the referrer's own inbox (ada+2@…, a.da@gmail.com)
	// passes verification but is still the referrer: each one paid them a week.
	if mailbox := referralMailbox(email); mailbox != "" && mailbox == referralMailbox(referrerEmail) {
		return time.Time{}, errReferralSelf
	}
	switch {
	case !verified:
		return time.Time{}, errReferralUnverified
	case claimedBefore:
		return time.Time{}, errReferralAlreadyUsed
	case paidBefore:
		return time.Time{}, errReferralPaidHistory
	}

	window, err := applyCompOnTx(ctx, tx, claimantID, referralPlanID, reward)
	if err != nil {
		return time.Time{}, err
	}
	if _, err := tx.Exec(ctx, `
insert into public.comp_invitations
  (email, plan_id, duration, note, expires_at, redeemed_at, redeemed_by_profile_id,
   granted_until, source, referrer_profile_id, referral_claim, granted_from)
values ($1, $2, $3, $4, now(), now(), $5::uuid, $6, 'referral', $7::uuid, true, $8)`,
		email, referralPlanID, reward, "Referral: claimed "+compDurationLabel(reward)+" with a member's code",
		claimantID, window.Until, referrerID, window.From,
	); err != nil {
		// The partial unique index on the claimant caught a race the lock did
		// not — two claims from one account across two sessions.
		if database.IsUniqueViolation(err) {
			return time.Time{}, errReferralAlreadyUsed
		}
		return time.Time{}, err
	}
	return window.Until, nil
}

func (h *Handler) recordReferralVisit(ctx context.Context, code, visitor, landingPath string) error {
	_, err := h.db.Pool().Exec(ctx, `
insert into public.referral_visits (code, visitor_hash, landing_path)
select $1, $2, $3
where exists (select 1 from public.referral_codes where code = $1)
on conflict do nothing`, code, visitor, landingPath)
	return err
}
