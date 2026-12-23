package admin

import (
	"context"
	"errors"
	"strconv"
	"time"
)

var errReferralScanFailed = errors.New("referral scan failed")

func (h *Handler) referralOverview(ctx context.Context, start time.Time, days int) (referralOverview, error) {
	pool := h.db.Pool()
	out := referralOverview{TopReferrers: []referralTopReferrer{}}

	// The funnel: activated means the referrer has been paid for the claim (the
	// reward pass pays on the invitee's first study), and a revoked claim is
	// neither activated nor converted.
	if err := pool.QueryRow(ctx, `
select
  (select count(*) from public.referral_visits v where v.created_at >= $1),
  count(*),
  count(*) filter (where c.referrer_rewarded_at is not null and c.revoked_at is null),
  count(*) filter (where c.revoked_at is null and `+referralConvertedSQL+`)
from public.comp_invitations c
where `+referralClaimsSQL+` and c.redeemed_at >= $1`, start,
	).Scan(&out.Funnel.Visits, &out.Funnel.Claims, &out.Funnel.Activated, &out.Funnel.Converted); err != nil {
		return out, err
	}

	// Totals: codes is the stock of share codes ever minted; the rest are flows
	// inside the window. Weeks are the granted durations in days over seven,
	// one decimal, revoked grants excluded; the referrer side includes
	// milestone bonuses.
	if err := pool.QueryRow(ctx, `
select
  (select count(*) from public.referral_codes),
  (select count(distinct c.referrer_profile_id) from public.comp_invitations c
    where `+referralClaimsSQL+` and c.redeemed_at >= $1),
  (select round(coalesce(sum(`+referralDurationDaysSQL+`), 0)::numeric / 7, 1)::float8
     from public.comp_invitations c
    where `+referralClaimGrantSQL+` and c.redeemed_at is not null
      and c.revoked_at is null and c.redeemed_at >= $1),
  (select round(coalesce(sum(`+referralDurationDaysSQL+`), 0)::numeric / 7, 1)::float8
     from public.comp_invitations c
    where `+referralRewardGrantSQL+` and c.redeemed_at is not null
      and c.revoked_at is null and c.redeemed_at >= $1),
  (select count(*) from public.referral_milestone_awards a where a.awarded_at >= $1)`, start,
	).Scan(&out.Totals.Codes, &out.Totals.ActiveReferrers, &out.Totals.WeeksGrantedReferee,
		&out.Totals.WeeksGrantedReferrer, &out.Totals.MilestonesAwarded); err != nil {
		return out, err
	}

	// Per-day counts. rewards is referrer rewards paid that day.
	rows, err := pool.Query(ctx, `
select 'visits', to_char((v.created_at at time zone 'UTC')::date, 'YYYY-MM-DD'), count(*)
  from public.referral_visits v where v.created_at >= $1 group by 2
union all
select 'claims', to_char((c.redeemed_at at time zone 'UTC')::date, 'YYYY-MM-DD'), count(*)
  from public.comp_invitations c where `+referralClaimsSQL+` and c.redeemed_at >= $1 group by 2
union all
select 'rewards', to_char((c.referrer_rewarded_at at time zone 'UTC')::date, 'YYYY-MM-DD'), count(*)
  from public.comp_invitations c where `+referralClaimsSQL+` and c.referrer_rewarded_at >= $1 group by 2`,
		start)
	if err != nil {
		return out, err
	}
	counts := map[string]*referralSeriesPoint{}
	for rows.Next() {
		var kind, date string
		var n int
		if err := rows.Scan(&kind, &date, &n); err != nil {
			rows.Close()
			return out, err
		}
		point := counts[date]
		if point == nil {
			point = &referralSeriesPoint{Date: date}
			counts[date] = point
		}
		switch kind {
		case "visits":
			point.Visits = n
		case "claims":
			point.Claims = n
		case "rewards":
			point.Rewards = n
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return out, err
	}
	out.Series = zeroFilledReferralSeries(start, days, counts)

	top, err := pool.Query(ctx, `
with claims as (
  select c.referrer_profile_id as pid, c.redeemed_at, c.referrer_rewarded_at, c.revoked_at,
         `+referralConvertedSQL+` as converted
  from public.comp_invitations c
  where `+referralClaimsSQL+` and c.redeemed_at >= $1
), per as (
  select pid,
         count(*) as invited,
         count(*) filter (where referrer_rewarded_at is not null and revoked_at is null) as rewarded,
         count(*) filter (where converted and revoked_at is null) as converted,
         max(redeemed_at) as last_claim_at
  from claims group by pid
  order by invited desc, last_claim_at desc
  limit $2
)
select per.pid::text, coalesce(p.email, ''), coalesce(p.display_name, ''), coalesce(rc.code, ''),
       rc.disabled_at is not null,
       (select count(*) from public.referral_visits v where v.code = rc.code and v.created_at >= $1),
       per.invited, per.rewarded, per.converted, per.last_claim_at
from per
left join public.profiles p on p.id = per.pid
left join public.referral_codes rc on rc.profile_id = per.pid
order by per.invited desc, per.last_claim_at desc, per.pid`, start, referralTopReferrers)
	if err != nil {
		return out, err
	}
	defer top.Close()
	for top.Next() {
		var row referralTopReferrer
		var disabled *bool
		var last *time.Time
		if err := top.Scan(&row.ProfileID, &row.Email, &row.DisplayName, &row.Code, &disabled,
			&row.Visits, &row.Invited, &row.Rewarded, &row.Converted, &last); err != nil {
			return out, err
		}
		row.CodeDisabled = disabled != nil && *disabled
		row.LastClaimAt = rfc3339OrNil(last)
		out.TopReferrers = append(out.TopReferrers, row)
	}
	return out, top.Err()
}

func (h *Handler) listGrowthReferralClaims(
	ctx context.Context,
	whereSQL string,
	args []any,
	start, end int,
) ([]referralClaimRow, int, error) {
	var total int
	if err := h.db.Pool().QueryRow(ctx, `select count(*)`+referralClaimListFrom+` where `+whereSQL,
		args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	n := len(args)
	listArgs := append(append([]any{}, args...), start, end-start)
	rows, err := h.db.Pool().Query(ctx, `
select x.id::text, x.code, x.redeemed_by_profile_id::text, x.claimant_email,
       x.referrer_profile_id::text, x.referrer_email, x.redeemed_at, x.granted_until,
       x.referrer_rewarded_at, x.revoked_at, x.status,
       (select count(*) from public.comp_invitations b
         where b.source = 'referral' and b.referrer_profile_id = x.referrer_profile_id
           and b.redeemed_at between x.redeemed_at - interval '24 hours'
                                 and x.redeemed_at + interval '24 hours')`+referralClaimListFrom+`
where `+whereSQL+`
order by x.redeemed_at desc, x.id desc
offset $`+strconv.Itoa(n+1)+` limit $`+strconv.Itoa(n+2), listArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	items := make([]referralClaimRow, 0, end-start)
	for rows.Next() {
		var row referralClaimRow
		var claimedAt time.Time
		var grantedUntil, rewardedAt, revokedAt *time.Time
		var burst int
		if err := rows.Scan(&row.ID, &row.Code, &row.ClaimantProfileID, &row.ClaimantEmail,
			&row.ReferrerProfileID, &row.ReferrerEmail, &claimedAt, &grantedUntil,
			&rewardedAt, &revokedAt, &row.Status, &burst); err != nil {
			return nil, 0, errors.Join(errReferralScanFailed, err)
		}
		row.ClaimedAt = claimedAt.UTC().Format(time.RFC3339)
		row.GrantedUntil, row.RewardedAt, row.RevokedAt =
			rfc3339OrNil(grantedUntil), rfc3339OrNil(rewardedAt), rfc3339OrNil(revokedAt)
		row.Flags = referralClaimFlags(row.ClaimantEmail, row.ReferrerEmail, burst)
		items = append(items, row)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return items, total, nil
}
