package admin

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Growth › Referrals: the owner's view of the referral program — the funnel
// from link visit to paid plan, every claim with its fraud flags, the
// program's terms, and the switch that turns one code off.
//
// Owner-only, like comps: every number here is a free-access ledger, and the
// settings decide how much Pro the product gives away.

const (
	referralOverviewDefaultDays = 30
	referralOverviewMinDays     = 7
	referralOverviewMaxDays     = 365
	referralTopReferrers        = 20
	// referralBurstClaims is the claim count (this one included) a referrer
	// must reach within 24 hours either side of a claim for it to be flagged.
	referralBurstClaims = 5
)

func (h *Handler) registerGrowthReferralRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/growth/referrals/overview", h.handleGrowthReferralOverview)
	mux.HandleFunc("GET /api/admin/growth/referrals", h.handleGrowthReferralClaims)
	mux.HandleFunc("GET /api/admin/growth/referrals/settings", h.handleGetReferralSettings)
	mux.HandleFunc("PUT /api/admin/growth/referrals/settings", h.handlePutReferralSettings)
	mux.HandleFunc("POST /api/admin/growth/referrals/codes/{code}/disable", h.handleDisableReferralCode)
	mux.HandleFunc("POST /api/admin/growth/referrals/codes/{code}/enable", h.handleEnableReferralCode)
}

// referralConvertedSQL decides "converted" for the claim aliased c: the
// claimant later held an active PAID plan. The source of truth is the
// subscription ledger (billing.subscription_events, migration 159) —
// a transition to status 'active' on a non-free plan after the claim. 'comp'
// is not paid (the referral week is itself a comp) and neither is 'trialing'
// (no money yet). The live profile row is the backstop for a subscription the
// ledger never saw: subscription_status 'active' with a Stripe subscription
// id, which an owner billing override (no Stripe id) cannot fake.
const referralConvertedSQL = `(
  exists (
    select 1 from billing.subscription_events e
    where e.profile_id = c.redeemed_by_profile_id
      and e.status = 'active' and e.plan_id not in ('', 'free')
      and e.created_at >= c.redeemed_at
  )
  or exists (
    select 1 from public.profiles cp
    where cp.id = c.redeemed_by_profile_id
      and cp.subscription_status = 'active'
      and nullif(btrim(coalesce(cp.stripe_subscription_id, '')), '') is not null
  )
)`

// referralDurationDaysSQL is a comp duration in days, for "weeks granted".
const referralDurationDaysSQL = `case duration
  when 'week' then 7 when 'two_week' then 14 when 'month' then 30 when 'year' then 365 else 0 end`

// referralClaimsSQL scopes comp_invitations to claims: referral rows that name
// a referrer (the referrer's own reward and milestone rows name none).
const referralClaimsSQL = `c.source = 'referral' and c.referrer_profile_id is not null and c.redeemed_at is not null`

// A claim row keeps its "Referral: …" note (claimReferralOnTx) when erasure
// nulls the referrer, while the referrer's own reward and milestone rows never
// carry a referrer (and lose their note if the referrer is erased). These two
// predicates sort the grant totals by that, so an erased referrer's friends do
// not turn into referrer rewards.
const (
	referralClaimGrantSQL  = `c.source = 'referral' and (c.referrer_profile_id is not null or c.note like 'Referral: %')`
	referralRewardGrantSQL = `c.source = 'referral' and c.referrer_profile_id is null and c.note not like 'Referral: %'`
)

// ---------------------------------------------------------------- overview

type referralFunnel struct {
	Visits    int `json:"visits"`
	Claims    int `json:"claims"`
	Activated int `json:"activated"`
	Converted int `json:"converted"`
}

type referralSeriesPoint struct {
	Date    string `json:"date"`
	Visits  int    `json:"visits"`
	Claims  int    `json:"claims"`
	Rewards int    `json:"rewards"`
}

type referralTotals struct {
	Codes                int     `json:"codes"`
	ActiveReferrers      int     `json:"active_referrers"`
	WeeksGrantedReferee  float64 `json:"weeks_granted_referee"`
	WeeksGrantedReferrer float64 `json:"weeks_granted_referrer"`
	MilestonesAwarded    int     `json:"milestones_awarded"`
}

type referralTopReferrer struct {
	ProfileID    string  `json:"profile_id"`
	Email        string  `json:"email"`
	DisplayName  string  `json:"display_name"`
	Code         string  `json:"code"`
	CodeDisabled bool    `json:"code_disabled"`
	Visits       int     `json:"visits"`
	Invited      int     `json:"invited"`
	Rewarded     int     `json:"rewarded"`
	Converted    int     `json:"converted"`
	LastClaimAt  *string `json:"last_claim_at"`
}

type referralOverview struct {
	Funnel       referralFunnel        `json:"funnel"`
	Series       []referralSeriesPoint `json:"series"`
	Totals       referralTotals        `json:"totals"`
	TopReferrers []referralTopReferrer `json:"top_referrers"`
}

// parseReferralOverviewDays reads ?days=: absent is 30, anything else must be
// a whole number of days from 7 to 365.
func parseReferralOverviewDays(raw string) (int, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return referralOverviewDefaultDays, nil
	}
	days, err := strconv.Atoi(raw)
	if err != nil || days < referralOverviewMinDays || days > referralOverviewMaxDays {
		return 0, errors.New("days must be a whole number from 7 to 365")
	}
	return days, nil
}

// referralWindowStart is UTC midnight of the first of `days` days ending today,
// so the series has exactly `days` rows and the funnel counts the same span.
func referralWindowStart(now time.Time, days int) time.Time {
	now = now.UTC()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	return today.AddDate(0, 0, -(days - 1))
}

// zeroFilledReferralSeries lays the per-day counts on one row per UTC day,
// oldest first, with zeros where nothing happened.
func zeroFilledReferralSeries(start time.Time, days int, counts map[string]*referralSeriesPoint) []referralSeriesPoint {
	out := make([]referralSeriesPoint, 0, days)
	for i := 0; i < days; i++ {
		date := start.AddDate(0, 0, i).Format("2006-01-02")
		point := referralSeriesPoint{Date: date}
		if c, ok := counts[date]; ok {
			point.Visits, point.Claims, point.Rewards = c.Visits, c.Claims, c.Rewards
		}
		out = append(out, point)
	}
	return out
}

func (h *Handler) handleGrowthReferralOverview(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	days, err := parseReferralOverviewDays(r.URL.Query().Get("days"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	start := referralWindowStart(time.Now(), days)
	out, err := h.referralOverview(ctx, start, days)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read the referral program")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}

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

func rfc3339OrNil(t *time.Time) *string {
	if t == nil {
		return nil
	}
	formatted := t.UTC().Format(time.RFC3339)
	return &formatted
}

// ---------------------------------------------------------------- claims

type referralClaimRow struct {
	ID                string   `json:"id"`
	Code              string   `json:"code"`
	ClaimantProfileID *string  `json:"claimant_profile_id"`
	ClaimantEmail     string   `json:"claimant_email"`
	ReferrerProfileID *string  `json:"referrer_profile_id"`
	ReferrerEmail     string   `json:"referrer_email"`
	ClaimedAt         string   `json:"claimed_at"`
	GrantedUntil      *string  `json:"granted_until"`
	RewardedAt        *string  `json:"rewarded_at"`
	RevokedAt         *string  `json:"revoked_at"`
	Status            string   `json:"status"`
	Flags             []string `json:"flags"`
}

var referralClaimStatuses = map[string]bool{"pending": true, "activated": true, "revoked": true}

// referralWebmailDomains are shared consumer inboxes: two strangers on
// gmail.com share nothing, two accounts on acme-corp.io probably share a desk.
var referralWebmailDomains = map[string]bool{
	"gmail.com": true, "googlemail.com": true, "outlook.com": true, "hotmail.com": true,
	"live.com": true, "msn.com": true, "yahoo.com": true, "ymail.com": true, "icloud.com": true,
	"me.com": true, "mac.com": true, "aol.com": true, "proton.me": true, "protonmail.com": true,
	"pm.me": true, "gmx.com": true, "gmx.de": true, "gmx.net": true, "mail.com": true,
	"yandex.com": true, "yandex.ru": true, "zoho.com": true, "fastmail.com": true, "hey.com": true,
	"qq.com": true, "163.com": true, "126.com": true, "naver.com": true, "web.de": true,
	"hotmail.co.uk": true, "yahoo.co.uk": true, "live.co.uk": true, "outlook.fr": true,
	"hotmail.fr": true, "yahoo.fr": true, "orange.fr": true, "libero.it": true, "mail.ru": true,
	"rediffmail.com": true, "yahoo.co.in": true, "tutanota.com": true, "duck.com": true,
}

func referralEmailDomain(email string) string {
	email = strings.ToLower(strings.TrimSpace(email))
	at := strings.LastIndexByte(email, '@')
	if at <= 0 || at == len(email)-1 {
		return ""
	}
	return email[at+1:]
}

// referralClaimFlags derives the review hints on one claim:
//
//   - same_domain: claimant and referrer share a domain that is not a public
//     webmail provider — a colleague, or the same person with a work alias;
//   - burst: the referrer collected referralBurstClaims or more claims (this
//     one included) within 24 hours either side of it.
//
// Flags are hints for a human, never an automatic refusal.
func referralClaimFlags(claimantEmail, referrerEmail string, burstClaims int) []string {
	flags := []string{}
	cd, rd := referralEmailDomain(claimantEmail), referralEmailDomain(referrerEmail)
	if cd != "" && cd == rd && !referralWebmailDomains[cd] {
		flags = append(flags, "same_domain")
	}
	if burstClaims >= referralBurstClaims {
		flags = append(flags, "burst")
	}
	return flags
}

// buildReferralClaimFilter filters the claims subquery (alias x). q matches
// either address or the code, taken literally.
func buildReferralClaimFilter(q, status string) (string, []any, error) {
	var f ledgerFilter
	q = strings.TrimSpace(q)
	if utf8.RuneCountInString(q) > ledgerMaxQueryLen {
		return "", nil, errLedgerQueryTooLong
	}
	if q != "" {
		like := f.arg(likeContains(q))
		f.add("(x.claimant_email ilike " + like + ` escape '\' or x.referrer_email ilike ` + like +
			` escape '\' or x.code ilike ` + like + ` escape '\')`)
	}
	status = strings.TrimSpace(strings.ToLower(status))
	if status != "" && status != "all" {
		if !referralClaimStatuses[status] {
			return "", nil, errors.New("status must be pending, activated, revoked, or all")
		}
		f.add("x.status = " + f.arg(status))
	}
	return f.sql(), f.args, nil
}

const referralClaimListFrom = `
from (
  select c.id, c.redeemed_by_profile_id, c.referrer_profile_id, c.redeemed_at, c.granted_until,
         c.referrer_rewarded_at, c.revoked_at,
         coalesce(nullif(cp.email, ''), c.email, '') as claimant_email,
         coalesce(rp.email, '') as referrer_email,
         coalesce(rc.code, '') as code,
         case
           when c.revoked_at is not null then 'revoked'
           when c.referrer_rewarded_at is not null then 'activated'
           else 'pending'
         end as status
  from public.comp_invitations c
  left join public.profiles cp on cp.id = c.redeemed_by_profile_id
  left join public.profiles rp on rp.id = c.referrer_profile_id
  left join public.referral_codes rc on rc.profile_id = c.referrer_profile_id
  where ` + referralClaimsSQL + `
) x`

func (h *Handler) handleGrowthReferralClaims(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	whereSQL, args, err := buildReferralClaimFilter(r.URL.Query().Get("q"), r.URL.Query().Get("status"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	start, end := parsePagination(r)
	var total int
	if err := h.db.Pool().QueryRow(ctx, `select count(*)`+referralClaimListFrom+` where `+whereSQL,
		args...).Scan(&total); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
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
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "scan failed")
			return
		}
		row.ClaimedAt = claimedAt.UTC().Format(time.RFC3339)
		row.GrantedUntil, row.RewardedAt, row.RevokedAt =
			rfc3339OrNil(grantedUntil), rfc3339OrNil(rewardedAt), rfc3339OrNil(revokedAt)
		row.Flags = referralClaimFlags(row.ClaimantEmail, row.ReferrerEmail, burst)
		items = append(items, row)
	}
	if err := rows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"items": items, "total": total})
}
