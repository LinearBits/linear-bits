package admin

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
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
	if cd != "" && cd == rd && !identitykit.IsWebmailDomain(cd) {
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
	start, end := parsePagination(r)
	items, total, err := h.listGrowthReferralClaims(r.Context(), whereSQL, args, start, end)
	if errors.Is(err, errReferralScanFailed) {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "scan failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, referralClaimsListResponse{Items: items, Total: total})
}
