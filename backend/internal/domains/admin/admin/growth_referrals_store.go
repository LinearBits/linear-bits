package admin

import (
	"context"
	"errors"
	"sort"
	"strings"
	"time"
)

var errReferralScanFailed = errors.New("referral scan failed")

func (h *Handler) referralOverview(ctx context.Context, start time.Time, days int) (referralOverview, error) {
	pool := h.db.Pool()
	out := referralOverview{TopReferrers: []referralTopReferrer{}}

	// The funnel: activated means the referrer has been paid for the claim (the
	// reward pass pays on the invitee's first study), and a revoked claim is
	// neither activated nor converted.
	if err := h.db.Pool().QueryRow(ctx, `
select
  (select count(*) from platform.referral_visits v where v.created_at >= $1),
  count(*),
  count(*) filter (where c.referrer_rewarded_at is not null and c.revoked_at is null)
from platform.comp_invitations c
where `+referralClaimsSQL+` and c.redeemed_at >= $1`, start,
	).Scan(&out.Funnel.Visits, &out.Funnel.Claims, &out.Funnel.Activated); err != nil {
		return out, err
	}
	convertedSet, err := h.convertedReferralClaimsSince(ctx, start)
	if err != nil {
		return out, err
	}
	out.Funnel.Converted = len(convertedSet)

	// Totals: codes is the stock of share codes ever minted; the rest are flows
	// inside the window. Weeks are the granted durations in days over seven,
	// one decimal, revoked grants excluded; the referrer side includes
	// milestone bonuses.
	if err := pool.QueryRow(ctx, `
select
  (select count(*) from platform.referral_codes),
  (select count(distinct c.referrer_profile_id) from platform.comp_invitations c
    where `+referralClaimsSQL+` and c.redeemed_at >= $1),
  (select round(coalesce(sum(`+referralDurationDaysSQL+`), 0)::numeric / 7, 1)::float8
     from platform.comp_invitations c
    where `+referralClaimGrantSQL+` and c.redeemed_at is not null
      and c.revoked_at is null and c.redeemed_at >= $1),
  (select round(coalesce(sum(`+referralDurationDaysSQL+`), 0)::numeric / 7, 1)::float8
     from platform.comp_invitations c
    where `+referralRewardGrantSQL+` and c.redeemed_at is not null
      and c.revoked_at is null and c.redeemed_at >= $1),
  (select count(*) from platform.referral_milestone_awards a where a.awarded_at >= $1)`, start,
	).Scan(&out.Totals.Codes, &out.Totals.ActiveReferrers, &out.Totals.WeeksGrantedReferee,
		&out.Totals.WeeksGrantedReferrer, &out.Totals.MilestonesAwarded); err != nil {
		return out, err
	}

	// Per-day counts. rewards is referrer rewards paid that day.
	rows, err := pool.Query(ctx, `
select 'visits', to_char((v.created_at at time zone 'UTC')::date, 'YYYY-MM-DD'), count(*)
  from platform.referral_visits v where v.created_at >= $1 group by 2
union all
select 'claims', to_char((c.redeemed_at at time zone 'UTC')::date, 'YYYY-MM-DD'), count(*)
  from platform.comp_invitations c where `+referralClaimsSQL+` and c.redeemed_at >= $1 group by 2
union all
select 'rewards', to_char((c.referrer_rewarded_at at time zone 'UTC')::date, 'YYYY-MM-DD'), count(*)
  from platform.comp_invitations c where `+referralClaimsSQL+` and c.referrer_rewarded_at >= $1 group by 2`,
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
  select c.id::text, c.referrer_profile_id as pid, c.redeemed_by_profile_id, c.redeemed_at, c.referrer_rewarded_at, c.revoked_at
  from platform.comp_invitations c
  where `+referralClaimsSQL+` and c.redeemed_at >= $1
)
select cl.id, cl.pid::text, coalesce(cl.redeemed_by_profile_id::text, ''), cl.redeemed_at, cl.referrer_rewarded_at, cl.revoked_at
from claims cl`, start)
	if err != nil {
		return out, err
	}
	type claimAgg struct {
		invited   int
		rewarded  int
		converted int
		lastClaim *time.Time
	}
	aggByReferrer := map[string]*claimAgg{}
	for top.Next() {
		var cid, pid, claimantID string
		var redeemedAt time.Time
		var rewardedAt, revokedAt *time.Time
		if err := top.Scan(&cid, &pid, &claimantID, &redeemedAt, &rewardedAt, &revokedAt); err != nil {
			top.Close()
			return out, err
		}
		a := aggByReferrer[pid]
		if a == nil {
			a = &claimAgg{}
			aggByReferrer[pid] = a
		}
		a.invited++
		if rewardedAt != nil && revokedAt == nil {
			a.rewarded++
		}
		if revokedAt == nil && convertedSet[cid] {
			a.converted++
		}
		if a.lastClaim == nil || redeemedAt.After(*a.lastClaim) {
			t := redeemedAt
			a.lastClaim = &t
		}
	}
	top.Close()
	if err := top.Err(); err != nil {
		return out, err
	}
	if len(aggByReferrer) > 0 {
		refIDs := make([]string, 0, len(aggByReferrer))
		for pid := range aggByReferrer {
			refIDs = append(refIDs, pid)
		}
		summaries, err := h.h1.Profiles.ProfileSummariesByIDs(ctx, pool, refIDs)
		if err != nil {
			return out, err
		}
		codeRows, err := pool.Query(ctx, `
select rc.profile_id::text, coalesce(rc.code, ''), rc.disabled_at is not null,
       (select count(*)::int from platform.referral_visits v where v.code = rc.code and v.created_at >= $1)
from platform.referral_codes rc
where rc.profile_id::text = any($2::text[])`, start, refIDs)
		if err != nil {
			return out, err
		}
		type codeMeta struct {
			code     string
			disabled bool
			visits   int
		}
		codes := map[string]codeMeta{}
		for codeRows.Next() {
			var pid, code string
			var disabled bool
			var visits int
			if err := codeRows.Scan(&pid, &code, &disabled, &visits); err != nil {
				codeRows.Close()
				return out, err
			}
			codes[pid] = codeMeta{code: code, disabled: disabled, visits: visits}
		}
		codeRows.Close()
		if err := codeRows.Err(); err != nil {
			return out, err
		}
		for pid, a := range aggByReferrer {
			s := summaries[pid]
			cm := codes[pid]
			out.TopReferrers = append(out.TopReferrers, referralTopReferrer{
				ProfileID: pid, Email: s.Email, DisplayName: s.DisplayName,
				Code: cm.code, CodeDisabled: cm.disabled, Visits: cm.visits,
				Invited: a.invited, Rewarded: a.rewarded, Converted: a.converted,
				LastClaimAt: rfc3339OrNil(a.lastClaim),
			})
		}
		sortReferralTopReferrers(out.TopReferrers)
		if len(out.TopReferrers) > referralTopReferrers {
			out.TopReferrers = out.TopReferrers[:referralTopReferrers]
		}
	}
	return out, nil
}

func (h *Handler) convertedReferralClaimsSince(ctx context.Context, start time.Time) (map[string]bool, error) {
	rows, err := h.db.Pool().Query(ctx, `
select c.id::text, c.redeemed_by_profile_id::text, c.redeemed_at
from platform.comp_invitations c
where `+referralClaimsSQL+` and c.revoked_at is null and c.redeemed_at >= $1 and c.redeemed_by_profile_id is not null`, start)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	type pair struct {
		claimID, claimantID string
		redeemedAt          time.Time
	}
	var pairs []pair
	var claimantIDs []string
	var claimTimes []time.Time
	for rows.Next() {
		var p pair
		if err := rows.Scan(&p.claimID, &p.claimantID, &p.redeemedAt); err != nil {
			return nil, err
		}
		pairs = append(pairs, p)
		claimantIDs = append(claimantIDs, p.claimantID)
		claimTimes = append(claimTimes, p.redeemedAt)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	out := map[string]bool{}
	if len(pairs) == 0 {
		return out, nil
	}
	evConv, err := h.h1.Billing.ConvertedReferralClaimProfileIDs(ctx, claimantIDs, claimTimes)
	if err != nil {
		return nil, err
	}
	summaries, err := h.h1.Profiles.ProfileSummariesByIDs(ctx, h.db.Pool(), claimantIDs)
	if err != nil {
		return nil, err
	}
	for _, p := range pairs {
		s := summaries[p.claimantID]
		if evConv[p.claimantID] || (s.SubStatus == "active" && strings.TrimSpace(s.StripeSubID) != "") {
			out[p.claimID] = true
		}
	}
	return out, nil
}

func sortReferralTopReferrers(rows []referralTopReferrer) {
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].Invited != rows[j].Invited {
			return rows[i].Invited > rows[j].Invited
		}
		li, lj := "", ""
		if rows[i].LastClaimAt != nil {
			li = *rows[i].LastClaimAt
		}
		if rows[j].LastClaimAt != nil {
			lj = *rows[j].LastClaimAt
		}
		if li != lj {
			return li > lj
		}
		return rows[i].ProfileID < rows[j].ProfileID
	})
}

func (h *Handler) listGrowthReferralClaims(
	ctx context.Context,
	search, status string,
	start, end int,
) ([]referralClaimRow, int, error) {
	rows, err := h.db.Pool().Query(ctx, `
select c.id::text, coalesce(rc.code, ''), coalesce(c.redeemed_by_profile_id::text, ''), coalesce(c.email, ''),
       coalesce(c.referrer_profile_id::text, ''), c.redeemed_at, c.granted_until,
       c.referrer_rewarded_at, c.revoked_at,
       case
         when c.revoked_at is not null then 'revoked'
         when c.referrer_rewarded_at is not null then 'activated'
         else 'pending'
       end as status,
       (select count(*)::int from platform.comp_invitations b
         where b.source = 'referral' and b.referrer_profile_id = c.referrer_profile_id
           and b.redeemed_at between c.redeemed_at - interval '24 hours'
                                 and c.redeemed_at + interval '24 hours')
from platform.comp_invitations c
left join platform.referral_codes rc on rc.profile_id = c.referrer_profile_id
where `+referralClaimsSQL+`
order by c.redeemed_at desc, c.id desc`)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	type rawClaim struct {
		row           referralClaimRow
		fallbackEmail string
		burst         int
	}
	var all []rawClaim
	idSet := map[string]struct{}{}
	for rows.Next() {
		var rc rawClaim
		var claimedAt time.Time
		var grantedUntil, rewardedAt, revokedAt *time.Time
		if err := rows.Scan(&rc.row.ID, &rc.row.Code, &rc.row.ClaimantProfileID, &rc.fallbackEmail,
			&rc.row.ReferrerProfileID, &claimedAt, &grantedUntil, &rewardedAt, &revokedAt, &rc.row.Status, &rc.burst); err != nil {
			return nil, 0, errors.Join(errReferralScanFailed, err)
		}
		rc.row.ClaimedAt = claimedAt.UTC().Format(time.RFC3339)
		rc.row.GrantedUntil, rc.row.RewardedAt, rc.row.RevokedAt =
			rfc3339OrNil(grantedUntil), rfc3339OrNil(rewardedAt), rfc3339OrNil(revokedAt)
		if rc.row.ClaimantProfileID != nil && *rc.row.ClaimantProfileID != "" {
			idSet[*rc.row.ClaimantProfileID] = struct{}{}
		}
		if rc.row.ReferrerProfileID != nil && *rc.row.ReferrerProfileID != "" {
			idSet[*rc.row.ReferrerProfileID] = struct{}{}
		}
		all = append(all, rc)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	ids := make([]string, 0, len(idSet))
	for id := range idSet {
		ids = append(ids, id)
	}
	summaries, err := h.h1.Profiles.ProfileSummariesByIDs(ctx, h.db.Pool(), ids)
	if err != nil {
		return nil, 0, err
	}
	qLower := strings.ToLower(strings.TrimSpace(search))
	status = strings.TrimSpace(strings.ToLower(status))
	filtered := make([]referralClaimRow, 0, len(all))
	for _, rc := range all {
		if status != "" && status != "all" && rc.row.Status != status {
			continue
		}
		if rc.row.ClaimantProfileID != nil {
			if s, ok := summaries[*rc.row.ClaimantProfileID]; ok && s.Email != "" {
				rc.row.ClaimantEmail = s.Email
			} else {
				rc.row.ClaimantEmail = rc.fallbackEmail
			}
		} else {
			rc.row.ClaimantEmail = rc.fallbackEmail
		}
		if rc.row.ReferrerProfileID != nil {
			if s, ok := summaries[*rc.row.ReferrerProfileID]; ok {
				rc.row.ReferrerEmail = s.Email
			}
		}
		if qLower != "" {
			if !strings.Contains(strings.ToLower(rc.row.ClaimantEmail), qLower) &&
				!strings.Contains(strings.ToLower(rc.row.ReferrerEmail), qLower) &&
				!strings.Contains(strings.ToLower(rc.row.Code), qLower) {
				continue
			}
		}
		rc.row.Flags = referralClaimFlags(rc.row.ClaimantEmail, rc.row.ReferrerEmail, rc.burst)
		filtered = append(filtered, rc.row)
	}
	total := len(filtered)
	if start >= total {
		return []referralClaimRow{}, total, nil
	}
	if end > total {
		end = total
	}
	return filtered[start:end], total, nil
}
