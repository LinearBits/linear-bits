package admin

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// Referrals: "give a week, get a week".
//
// A member's share code is redeemed by a brand-new account, which gets a free
// Pro week on the spot. The referrer's week waits until that account is
// activated — it has studied, not merely signed up — and is paid by the reward
// pass in referral_rewards.go. Both grants are rows in comp_invitations with
// source = 'referral', so the console lists them beside owner gifts, erasure
// scrubs them the same way, and applyCompOnTx stays the one place a comp is
// written.
//
// The routes are customer routes, not admin ones: the member is signed in as
// themselves when they read their code or claim somebody else's.

const (
	referralPlanID   = "pro"
	referralDuration = "week"
	// referralSharePath is where a share link lands: the first room, so the
	// invitee walks a hall before anything asks them to sign up.
	referralSharePath = "/start?ref=%s#room"
	referralCodeLen   = 8
	// referralCodeAlphabet leaves out 0/O and 1/I so a code read aloud survives.
	referralCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	referralCodeAttempts = 5
)

var (
	referralCodePattern = regexp.MustCompile(`^[A-Z0-9]{8}$`)

	// errReferralUnknownCode also covers a code the owner disabled: a claimant
	// is told the same thing either way.
	errReferralUnknownCode   = errors.New("referral code unknown")
	errReferralSelf          = errors.New("referral code is the claimant's own")
	errReferralUnverified    = errors.New("referral claimant has not verified their address")
	errReferralAlreadyUsed   = errors.New("referral already claimed by this profile")
	errReferralPaidHistory   = errors.New("referral claimant has paid before")
	errReferralCodeCollision = errors.New("referral code collision")
)

func (h *Handler) registerReferralRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/referrals/me", h.handleReferralMe)
	mux.HandleFunc("POST /api/referrals/claim", h.handleReferralClaim)
	// Public: the share link's landing page reports the visit before anyone
	// has an account. Rate-limited per address in internal/transport/http.
	mux.HandleFunc("POST /api/referrals/visit", h.handleReferralVisit)
}

// newReferralCode draws eight characters from the readable alphabet.
func newReferralCode() (string, error) {
	buf := make([]byte, referralCodeLen)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	out := make([]byte, referralCodeLen)
	for i, b := range buf {
		out[i] = referralCodeAlphabet[int(b)%len(referralCodeAlphabet)]
	}
	return string(out), nil
}

// normalizeReferralCode upper-cases and trims what a form or URL carried, and
// reports whether it has the shape of a code at all. Anything else never
// reaches the database.
func normalizeReferralCode(raw string) (string, bool) {
	code := strings.ToUpper(strings.TrimSpace(raw))
	return code, referralCodePattern.MatchString(code)
}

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

// referralStatus is what the profile card renders.
type referralStatus struct {
	Code      string `json:"code"`
	SharePath string `json:"share_path"`
	// Invited counts claims of this member's code; Rewarded those that have
	// activated and paid the member a week.
	Invited  int `json:"invited"`
	Rewarded int `json:"rewarded"`
	// RewardsRemaining is how many more weeks the rolling cap allows.
	RewardsRemaining int `json:"rewards_remaining"`
	RewardCap        int `json:"reward_cap"`
	RewardWindowDays int `json:"reward_window_days"`
	// ClaimedUntil is set when this member themself redeemed a code.
	ClaimedUntil *string `json:"claimed_until,omitempty"`
	// CodeDisabled is true when the owner switched this member's code off.
	CodeDisabled bool `json:"code_disabled"`
	// Visits counts deduplicated visits to the member's link, all time.
	Visits int `json:"visits"`
	// Pending counts live claims whose invitee has not activated yet.
	Pending int                  `json:"pending"`
	Program referralProgramView  `json:"program"`
	History []referralHistoryRow `json:"history"`
}

// referralProgramView is the program as the profile card describes it.
type referralProgramView struct {
	Enabled             bool                    `json:"enabled"`
	RefereeRewardLabel  string                  `json:"referee_reward_label"`
	ReferrerRewardLabel string                  `json:"referrer_reward_label"`
	ShareMessage        string                  `json:"share_message"`
	Milestones          []referralMilestoneView `json:"milestones"`
}

type referralMilestoneView struct {
	Referrals   int     `json:"referrals"`
	RewardLabel string  `json:"reward_label"`
	Reached     bool    `json:"reached"`
	AwardedAt   *string `json:"awarded_at"`
}

// referralHistoryRow is one friend who claimed the member's code. The friend
// is shown masked: the member knows who they invited, and the page must not
// hand a full address to whoever is looking over their shoulder.
type referralHistoryRow struct {
	ID         string  `json:"id"`
	Friend     string  `json:"friend"`
	Status     string  `json:"status"`
	JoinedAt   string  `json:"joined_at"`
	RewardedAt *string `json:"rewarded_at"`
}

// referralHistoryLimit bounds the friends list on the profile card.
const referralHistoryLimit = 50

// referralClaimStatus names a claim from the member's side: joined (claimed,
// not yet activated), activated (the member was paid), or revoked.
func referralClaimStatus(rewardedAt, revokedAt *time.Time) string {
	switch {
	case revokedAt != nil:
		return "revoked"
	case rewardedAt != nil:
		return "activated"
	default:
		return "joined"
	}
}

func referralFriendLabel(email string) string {
	if strings.TrimSpace(email) == "" {
		return "a friend"
	}
	return maskEmail(strings.TrimSpace(email))
}

// referralProgramViewFor describes the program to one member. reached counts
// the member's activated, unrevoked invitees — the milestone count.
func referralProgramViewFor(p referralProgram, reached int, awardedAt map[int]time.Time) referralProgramView {
	view := referralProgramView{
		Enabled:             p.Enabled,
		RefereeRewardLabel:  compDurationLabel(p.RefereeReward),
		ReferrerRewardLabel: compDurationLabel(p.ReferrerReward),
		ShareMessage:        p.ShareMessage,
		Milestones:          make([]referralMilestoneView, 0, len(p.Milestones)),
	}
	for _, m := range p.Milestones {
		row := referralMilestoneView{
			Referrals:   m.Referrals,
			RewardLabel: compDurationLabel(m.Reward),
			Reached:     reached >= m.Referrals,
		}
		if at, ok := awardedAt[m.Referrals]; ok {
			formatted := at.UTC().Format(time.RFC3339)
			row.AwardedAt = &formatted
			row.Reached = true
		}
		view.Milestones = append(view.Milestones, row)
	}
	return view
}

func (h *Handler) handleReferralMe(w http.ResponseWriter, r *http.Request) {
	p, ok := h.customerProfile(w, r)
	if !ok {
		return
	}
	if h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	ctx := r.Context()
	mintIfMissing := false
	if impersonation, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok {
		mintIfMissing = !impersonation.IsImpersonating(ctx)
	}
	code, err := referralCodeFor(ctx, h.db.Pool(), p.ID, mintIfMissing)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read your code")
		return
	}
	program, err := loadReferralProgram(ctx, h.db.Pool())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read the referral program")
		return
	}
	sharePath := ""
	if code != "" {
		sharePath = fmt.Sprintf(referralSharePath, code)
	}
	status := referralStatus{
		Code:             code,
		SharePath:        sharePath,
		RewardCap:        program.RewardCap,
		RewardWindowDays: program.RewardWindowDays,
		History:          []referralHistoryRow{},
	}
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
		p.ID, time.Now().UTC().Add(-program.window()), code,
	).Scan(&status.Invited, &status.Rewarded, &rewardedInWindow, &status.Pending, &milestoneCount,
		&claimedUntil, &status.CodeDisabled, &status.Visits); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read your referrals")
		return
	}
	status.RewardsRemaining = max(0, program.RewardCap-rewardedInWindow)
	if claimedUntil != nil {
		formatted := claimedUntil.UTC().Format(time.RFC3339)
		status.ClaimedUntil = &formatted
	}

	awardedAt := map[int]time.Time{}
	awardRows, err := h.db.Pool().Query(ctx, `
select referrals, awarded_at from public.referral_milestone_awards where profile_id = $1::uuid`, p.ID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read your referrals")
		return
	}
	for awardRows.Next() {
		var n int
		var at time.Time
		if err := awardRows.Scan(&n, &at); err != nil {
			awardRows.Close()
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read your referrals")
			return
		}
		awardedAt[n] = at
	}
	awardRows.Close()
	if err := awardRows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read your referrals")
		return
	}
	status.Program = referralProgramViewFor(program, milestoneCount, awardedAt)

	historyRows, err := h.db.Pool().Query(ctx, `
select c.id::text, coalesce(c.email, ''), c.redeemed_at, c.referrer_rewarded_at, c.revoked_at
from public.comp_invitations c
where c.source = 'referral' and c.referrer_profile_id = $1::uuid and c.redeemed_at is not null
order by c.redeemed_at desc, c.id desc
limit $2`, p.ID, referralHistoryLimit)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read your referrals")
		return
	}
	defer historyRows.Close()
	for historyRows.Next() {
		var id, email string
		var joinedAt time.Time
		var rewardedAt, revokedAt *time.Time
		if err := historyRows.Scan(&id, &email, &joinedAt, &rewardedAt, &revokedAt); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read your referrals")
			return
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
	if err := historyRows.Err(); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not read your referrals")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, status)
}

// customerProfile resolves the signed-in member behind a customer route.
func (h *Handler) customerProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	return p, true
}

func (h *Handler) handleReferralClaim(w http.ResponseWriter, r *http.Request) {
	p, ok := h.customerProfile(w, r)
	if !ok {
		return
	}
	var body struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	code, valid := normalizeReferralCode(body.Code)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "that does not look like a referral code")
		return
	}
	if h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	program, err := loadReferralProgram(r.Context(), h.db.Pool())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "claim failed")
		return
	}
	if !program.Enabled {
		httputil.WriteErr(w, http.StatusConflict, "The referral program is paused.")
		return
	}

	var until time.Time
	committed, err := h.commitUserBillingMutationOnly(r.Context(), p, r, p.ID,
		"Claimed "+compDurationLabel(program.RefereeReward)+" with referral code "+code,
		func(tx pgx.Tx) error {
			var grantErr error
			until, grantErr = claimReferralOnTx(r.Context(), tx, p.ID, code, program.RefereeReward)
			return grantErr
		})
	switch {
	case errors.Is(err, errReferralUnknownCode):
		httputil.WriteErr(w, http.StatusNotFound, "That referral code is not one we know.")
	case errors.Is(err, errReferralSelf):
		httputil.WriteErr(w, http.StatusBadRequest, "That is your own code — share it with someone else.")
	case errors.Is(err, errReferralUnverified):
		httputil.WriteErr(w, http.StatusForbidden,
			"Verify your email address first, then claim the week.")
	case errors.Is(err, errReferralAlreadyUsed):
		httputil.WriteErr(w, http.StatusConflict, "A referral week was already claimed on this account.")
	case errors.Is(err, errReferralPaidHistory):
		httputil.WriteErr(w, http.StatusConflict,
			"Referral weeks are for new members; this account has a billing history.")
	case errors.Is(err, errLiveStripeSubscription):
		httputil.WriteErr(w, http.StatusConflict,
			"You already have a paid subscription, so a free week would replace your plan "+
				"without stopping the charge.")
	case err != nil:
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "claim failed")
	case !committed:
		httputil.WriteErr(w, http.StatusNotFound, "account not found")
	default:
		httputil.WriteJSON(w, http.StatusOK, map[string]any{
			"ok": true, "plan_id": referralPlanID, "plan_name": "Pro",
			"duration_label": compDurationLabel(program.RefereeReward),
			"granted_until":  until.Format(time.RFC3339),
		})
	}
}

// referralMailbox reduces an address to the inbox it delivers to: a plus tag
// is dropped everywhere, and Gmail also ignores dots in the local part.
func referralMailbox(email string) string {
	email = strings.ToLower(strings.TrimSpace(email))
	at := strings.LastIndexByte(email, '@')
	if at <= 0 || at == len(email)-1 {
		return ""
	}
	local, domain := email[:at], email[at+1:]
	if plus := strings.IndexByte(local, '+'); plus >= 0 {
		local = local[:plus]
	}
	if domain == "googlemail.com" {
		domain = "gmail.com"
	}
	if domain == "gmail.com" {
		local = strings.ReplaceAll(local, ".", "")
	}
	if local == "" {
		return ""
	}
	return local + "@" + domain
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

// handleReferralVisit counts one visit to a share link. It is public and
// answers 204 for every well-formed code, known or not, so the route cannot be
// used to discover which codes exist. A visit is stored only for a code that
// exists, at most once per code, visitor and UTC day, and never with an IP.
func (h *Handler) handleReferralVisit(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Code string `json:"code"`
		Path string `json:"path"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<10)).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	code, valid := normalizeReferralCode(body.Code)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "that does not look like a referral code")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	if h.db == nil || h.db.Pool() == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	visitor := referralVisitorHash(h.referralVisitSalt(), clientip.From(r), r.UserAgent(), time.Now())
	if _, err := h.db.Pool().Exec(r.Context(), `
insert into public.referral_visits (code, visitor_hash, landing_path)
select $1, $2, $3
where exists (select 1 from public.referral_codes where code = $1)
on conflict do nothing`, code, visitor, normalizeReferralLandingPath(body.Path)); err != nil {
		// A lost visit is a slightly lower number on a chart; the visitor's
		// page must not learn anything from it.
		slog.WarnContext(r.Context(), "referrals: visit not recorded", "error", err)
	}
	w.WriteHeader(http.StatusNoContent)
}
