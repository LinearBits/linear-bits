//go:build integration

package admin_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type readOnlyReferralAuth struct{ billingOverrideAuth }

func (readOnlyReferralAuth) IsImpersonating(context.Context) bool { return true }

// The referral loop end to end against a migrated database: a claim pays the
// claimant at once and the referrer only after the claimant has studied, each
// exactly once, with every refusal the handler promises.
func TestReferralClaimPaysClaimantNowAndReferrerOnActivation(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const referrerID = "52000000-0000-4000-8000-000000000291"
	const claimantID = "52000000-0000-4000-8000-000000000292"
	const unverifiedID = "52000000-0000-4000-8000-000000000293"
	const paidID = "52000000-0000-4000-8000-000000000294"
	ids := []string{referrerID, claimantID, unverifiedID, paidID}
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.comp_invitations where redeemed_by_profile_id = any($1::uuid[]) or referrer_profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from platform.referral_codes where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from learn.problem_attempts where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from billing.subscription_events where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from billing.purchases where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = any($1::uuid[]) or record_id = any($1::text[])`, ids)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = any($1::uuid[])`, ids)
	}
	clean()
	defer clean()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values
  ($1, 'referrer-291@example.com', 'Referrer', false, now()),
  ($2, 'claimant-291@example.com', 'Claimant', false, now()),
  ($3, 'unverified-291@example.com', 'Unverified', false, null),
  ($4, 'paid-291@example.com', 'Paid', false, now())`,
		referrerID, claimantID, unverifiedID, paidID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1, 'free', 'none'), ($2, 'free', 'none'), ($3, 'free', 'none'), ($4, 'free', 'none')`,
		referrerID, claimantID, unverifiedID, paidID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.purchases (profile_id, offer_id, amount_cents, status)
select $1, id, 700, 'completed' from billing.offers limit 1`, paidID); err != nil {
		t.Fatalf("seed purchase: %v", err)
	}

	db := database.NewDB(pool)
	muxFor := func(id, email string) *http.ServeMux {
		mux := http.NewServeMux()
		h := admin.NewHandler(db, profile.NewRepository(db, nil), app.NewBillingRepository(db), nil,
			billingOverrideAuth{actor: &identitykit.Profile{ID: id, Email: email}}, app.AdminOwnership(db))
		h.Register(mux)
		return mux
	}
	request := func(mux *http.ServeMux, method, path, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec
	}
	referrer := muxFor(referrerID, "referrer-291@example.com")
	claimant := muxFor(claimantID, "claimant-291@example.com")
	readOnlyMux := http.NewServeMux()
	readOnlyHandler := admin.NewHandler(db, profile.NewRepository(db, nil), app.NewBillingRepository(db), nil,
		readOnlyReferralAuth{billingOverrideAuth{actor: &identitykit.Profile{
			ID: referrerID, Email: "referrer-291@example.com",
		}}}, app.AdminOwnership(db))
	readOnlyHandler.Register(readOnlyMux)
	readOnly := request(readOnlyMux, http.MethodGet, "/api/referrals/me", "")
	if readOnly.Code != http.StatusOK {
		t.Fatalf("read-only me status=%d body=%s", readOnly.Code, readOnly.Body.String())
	}
	var readOnlyStatus struct {
		Code      string `json:"code"`
		SharePath string `json:"share_path"`
	}
	if err := json.Unmarshal(readOnly.Body.Bytes(), &readOnlyStatus); err != nil {
		t.Fatal(err)
	}
	if readOnlyStatus.Code != "" || readOnlyStatus.SharePath != "" {
		t.Fatalf("read-only me minted a link: %+v", readOnlyStatus)
	}
	var codeCount int
	if err := pool.QueryRow(ctx, `select count(*) from platform.referral_codes where profile_id = $1::uuid`,
		referrerID).Scan(&codeCount); err != nil || codeCount != 0 {
		t.Fatalf("read-only me left %d codes: %v", codeCount, err)
	}

	// The code is minted on first read and stable afterwards.
	var me struct {
		Code      string `json:"code"`
		SharePath string `json:"share_path"`
		Invited   int    `json:"invited"`
		Rewarded  int    `json:"rewarded"`
		Remaining int    `json:"rewards_remaining"`
	}
	rec := request(referrer, http.MethodGet, "/api/referrals/me", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("me status=%d body=%s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &me); err != nil {
		t.Fatal(err)
	}
	if len(me.Code) != 8 || me.SharePath != "/start?ref="+me.Code+"#room" || me.Remaining != 10 {
		t.Fatalf("me = %+v", me)
	}
	var again struct{ Code string }
	rec = request(referrer, http.MethodGet, "/api/referrals/me", "")
	if err := json.Unmarshal(rec.Body.Bytes(), &again); err != nil || again.Code != me.Code {
		t.Fatalf("second read minted a new code: %q vs %q (%v)", again.Code, me.Code, err)
	}
	claimBody := `{"code":"` + strings.ToLower(me.Code) + `"}`

	// Refusals, in the order the handler checks them.
	if rec := request(referrer, http.MethodPost, "/api/referrals/claim", claimBody); rec.Code != http.StatusBadRequest {
		t.Fatalf("self-claim status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := request(claimant, http.MethodPost, "/api/referrals/claim", `{"code":"ZZZZ9999"}`); rec.Code != http.StatusNotFound {
		t.Fatalf("unknown code status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := request(muxFor(unverifiedID, "unverified-291@example.com"), http.MethodPost, "/api/referrals/claim", claimBody); rec.Code != http.StatusForbidden {
		t.Fatalf("unverified status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := request(muxFor(paidID, "paid-291@example.com"), http.MethodPost, "/api/referrals/claim", claimBody); rec.Code != http.StatusConflict {
		t.Fatalf("paid history status=%d body=%s", rec.Code, rec.Body.String())
	}

	// The claim: Pro for a week, one ledger row naming the referrer.
	rec = request(claimant, http.MethodPost, "/api/referrals/claim", claimBody)
	if rec.Code != http.StatusOK {
		t.Fatalf("claim status=%d body=%s", rec.Code, rec.Body.String())
	}
	var plan, status string
	if err := pool.QueryRow(ctx, `select plan_id, subscription_status from billing.accounts where user_id = $1`, claimantID).Scan(&plan, &status); err != nil || plan != "pro" || status != "comp" {
		t.Fatalf("claimant plan=%s status=%s err=%v", plan, status, err)
	}
	var claims int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.comp_invitations
where source = 'referral' and redeemed_by_profile_id = $1 and referrer_profile_id = $2
  and referrer_rewarded_at is null`, claimantID, referrerID).Scan(&claims); err != nil || claims != 1 {
		t.Fatalf("claim rows=%d err=%v", claims, err)
	}
	if rec := request(claimant, http.MethodPost, "/api/referrals/claim", claimBody); rec.Code != http.StatusConflict {
		t.Fatalf("second claim status=%d body=%s", rec.Code, rec.Body.String())
	}

	// Nothing is owed to the referrer until the claimant has studied.
	worker := admin.NewReferralRewardWorker(pool, nil, app.AdminReferralOwnership(database.NewDB(pool)))
	if n, err := worker.RewardDue(ctx); err != nil || n != 0 {
		t.Fatalf("reward before activation: n=%d err=%v", n, err)
	}
	if err := pool.QueryRow(ctx, `select plan_id from billing.accounts where user_id = $1`, referrerID).Scan(&plan); err != nil || plan != "free" {
		t.Fatalf("referrer paid early: plan=%s err=%v", plan, err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.problem_attempts (id, profile_id, problem_id, kind, correct)
values (gen_random_uuid(), $1, 'two-sum-sorted', 'recall', true)`, claimantID); err != nil {
		t.Fatal(err)
	}
	if n, err := worker.RewardDue(ctx); err != nil || n != 1 {
		t.Fatalf("reward after activation: n=%d err=%v", n, err)
	}
	if err := pool.QueryRow(ctx, `select plan_id, subscription_status from billing.accounts where user_id = $1`, referrerID).Scan(&plan, &status); err != nil || plan != "pro" || status != "comp" {
		t.Fatalf("referrer plan=%s status=%s err=%v", plan, status, err)
	}
	var rewards int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.comp_invitations
where source = 'referral' and redeemed_by_profile_id = $1 and referrer_profile_id is null`, referrerID).Scan(&rewards); err != nil || rewards != 1 {
		t.Fatalf("reward rows=%d err=%v", rewards, err)
	}
	// The funnel and paying series read the comp from the transition log.
	var transitions int
	if err := pool.QueryRow(ctx, `
select count(*) from billing.subscription_events
where profile_id = $1 and status = 'comp' and plan_id = 'pro' and previous_plan = 'free'`, referrerID).Scan(&transitions); err != nil || transitions != 1 {
		t.Fatalf("referrer comp transitions=%d err=%v", transitions, err)
	}
	// Idempotent: the claim is marked, so the next pass pays nobody.
	if n, err := worker.RewardDue(ctx); err != nil || n != 0 {
		t.Fatalf("second pass: n=%d err=%v", n, err)
	}
	rec = request(referrer, http.MethodGet, "/api/referrals/me", "")
	if err := json.Unmarshal(rec.Body.Bytes(), &me); err != nil {
		t.Fatal(err)
	}
	if me.Invited != 1 || me.Rewarded != 1 || me.Remaining != 9 {
		t.Fatalf("me after reward = %+v", me)
	}
	var activeClaim struct {
		ClaimedUntil *string `json:"claimed_until"`
	}
	rec = request(claimant, http.MethodGet, "/api/referrals/me", "")
	if err := json.Unmarshal(rec.Body.Bytes(), &activeClaim); err != nil || activeClaim.ClaimedUntil == nil {
		t.Fatalf("claimant status before revocation = %+v: %v", activeClaim, err)
	}
	tag, err := pool.Exec(ctx, `
update platform.comp_invitations set revoked_at = now()
where source = 'referral' and redeemed_by_profile_id = $1::uuid and referrer_profile_id = $2::uuid`,
		claimantID, referrerID)
	if err != nil || tag.RowsAffected() != 1 {
		t.Fatalf("revoke referral claim: rows=%d err=%v", tag.RowsAffected(), err)
	}
	var revokedClaim struct {
		ClaimedUntil *string `json:"claimed_until"`
	}
	rec = request(claimant, http.MethodGet, "/api/referrals/me", "")
	if err := json.Unmarshal(rec.Body.Bytes(), &revokedClaim); err != nil || revokedClaim.ClaimedUntil != nil {
		t.Fatalf("claimant status after revocation = %+v: %v", revokedClaim, err)
	}
}

// Erasing the referrer nulls referrer_profile_id on the claim row. The claim
// must still count: before migration 419 the claimant could then claim again
// with a second member's code, one free week per referrer that closed.
func TestReferralClaimStillCountsAfterTheReferrerIsErased(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const firstReferrerID = "52000000-0000-4000-8000-000000000421"
	const secondReferrerID = "52000000-0000-4000-8000-000000000422"
	const claimantID = "52000000-0000-4000-8000-000000000423"
	ids := []string{firstReferrerID, secondReferrerID, claimantID}
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.comp_invitations where redeemed_by_profile_id = any($1::uuid[]) or referrer_profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from platform.referral_codes where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = any($1::uuid[]) or record_id = any($1::text[])`, ids)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = any($1::uuid[])`, ids)
	}
	clean()
	defer clean()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values
  ($1, 'referrer-a-420@example.com', 'Referrer A', false, now()),
  ($2, 'referrer-b-420@example.com', 'Referrer B', false, now()),
  ($3, 'claimant-420@example.com', 'Claimant', false, now())`,
		firstReferrerID, secondReferrerID, claimantID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1, 'free', 'none'), ($2, 'free', 'none'), ($3, 'free', 'none')`,
		firstReferrerID, secondReferrerID, claimantID); err != nil {
		t.Fatal(err)
	}

	db := database.NewDB(pool)
	muxFor := func(id, email string) *http.ServeMux {
		mux := http.NewServeMux()
		h := admin.NewHandler(db, profile.NewRepository(db, nil), app.NewBillingRepository(db), nil,
			billingOverrideAuth{actor: &identitykit.Profile{ID: id, Email: email}}, app.AdminOwnership(db))
		h.Register(mux)
		return mux
	}
	request := func(mux *http.ServeMux, method, path, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		return rec
	}
	codeOf := func(mux *http.ServeMux) string {
		t.Helper()
		var me struct {
			Code string `json:"code"`
		}
		rec := request(mux, http.MethodGet, "/api/referrals/me", "")
		if rec.Code != http.StatusOK {
			t.Fatalf("me status=%d body=%s", rec.Code, rec.Body.String())
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &me); err != nil || me.Code == "" {
			t.Fatalf("me code=%q err=%v", me.Code, err)
		}
		return me.Code
	}
	firstCode := codeOf(muxFor(firstReferrerID, "referrer-a-420@example.com"))
	secondCode := codeOf(muxFor(secondReferrerID, "referrer-b-420@example.com"))
	claimant := muxFor(claimantID, "claimant-420@example.com")

	if rec := request(claimant, http.MethodPost, "/api/referrals/claim", `{"code":"`+firstCode+`"}`); rec.Code != http.StatusOK {
		t.Fatalf("first claim status=%d body=%s", rec.Code, rec.Body.String())
	}
	var marked bool
	if err := pool.QueryRow(ctx, `
select referral_claim from platform.comp_invitations
where source = 'referral' and redeemed_by_profile_id = $1::uuid`, claimantID).Scan(&marked); err != nil || !marked {
		t.Fatalf("claim row referral_claim=%v err=%v", marked, err)
	}

	// What erasure of the referrer does to the claim row (profile erasure plan).
	if _, err := pool.Exec(ctx, `
update platform.comp_invitations set referrer_profile_id = null
where source = 'referral' and referrer_profile_id = $1::uuid`, firstReferrerID); err != nil {
		t.Fatal(err)
	}
	if rec := request(claimant, http.MethodPost, "/api/referrals/claim", `{"code":"`+secondCode+`"}`); rec.Code != http.StatusConflict {
		t.Fatalf("claim after referrer erasure status=%d body=%s (want 409)", rec.Code, rec.Body.String())
	}
	var claims int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.comp_invitations
where source = 'referral' and redeemed_by_profile_id = $1::uuid`, claimantID).Scan(&claims); err != nil || claims != 1 {
		t.Fatalf("claim rows=%d err=%v", claims, err)
	}
	var status struct {
		ClaimedUntil *string `json:"claimed_until"`
	}
	rec := request(claimant, http.MethodGet, "/api/referrals/me", "")
	if err := json.Unmarshal(rec.Body.Bytes(), &status); err != nil || status.ClaimedUntil == nil {
		t.Fatalf("claimant status after referrer erasure = %+v: %v", status, err)
	}

	// The index backs the check even if a racing writer skipped it.
	_, err = pool.Exec(ctx, `
insert into platform.comp_invitations
  (email, plan_id, duration, note, expires_at, redeemed_at, redeemed_by_profile_id,
   granted_until, source, referrer_profile_id, referral_claim)
values ('claimant-420@example.com', 'pro', 'week', 'Referral: claimed a free week with a member''s code',
        now(), now(), $1::uuid, now() + interval '7 days', 'referral', $2::uuid, true)`,
		claimantID, secondReferrerID)
	if !database.IsUniqueViolation(err) {
		t.Fatalf("second marked claim insert err=%v, want unique violation", err)
	}
}
