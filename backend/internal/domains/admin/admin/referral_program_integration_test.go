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
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The configurable program against a migrated database: the owner's settings
// drive the claim and the reward pass, a paused program and a disabled code
// refuse claims, visits are counted once per visitor and day, and a milestone
// bonus is paid exactly once however many passes run.
func TestReferralProgramSettingsVisitsAndMilestones(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	// Each actor below gets its own Handler; the secret lets them agree on who visited.
	t.Setenv("OAUTH_STATE_SECRET", "referral-visit-test")
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const ownerID = "54000000-0000-4000-8000-000000000337"
	const referrerID = "54000000-0000-4000-8000-000000000338"
	claimants := []string{
		"54000000-0000-4000-8000-000000000339",
		"54000000-0000-4000-8000-00000000033a",
		"54000000-0000-4000-8000-00000000033b",
	}
	ids := append([]string{ownerID, referrerID}, claimants...)

	// The settings row is global; put back whatever was there.
	var saved struct {
		enabled                bool
		referee, referrer, msg string
		cap, window            int
		milestones             []byte
	}
	if err := pool.QueryRow(ctx, `
select enabled, referee_reward, referrer_reward, reward_cap, reward_window_days, milestones, share_message
from platform.referral_program where id`).Scan(&saved.enabled, &saved.referee, &saved.referrer,
		&saved.cap, &saved.window, &saved.milestones, &saved.msg); err != nil {
		t.Fatalf("migration 337 left no settings row: %v", err)
	}
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.referral_milestone_awards where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from platform.referral_visits where code in (select code from platform.referral_codes where profile_id = any($1::uuid[]))`, ids)
		_, _ = pool.Exec(ctx, `delete from platform.comp_invitations where redeemed_by_profile_id = any($1::uuid[]) or referrer_profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from platform.referral_codes where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from learn.problem_attempts where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = any($1::uuid[]) or record_id = any($1::text[])`, ids)
		_, _ = pool.Exec(ctx, `update platform.referral_program set updated_by_profile_id = null where updated_by_profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = any($1::uuid[])`, ids)
	}
	clean()
	defer func() {
		_, _ = pool.Exec(ctx, `
update platform.referral_program
set enabled = $1, referee_reward = $2, referrer_reward = $3, reward_cap = $4,
    reward_window_days = $5, milestones = $6, share_message = $7
where id`, saved.enabled, saved.referee, saved.referrer, saved.cap, saved.window, saved.milestones, saved.msg)
		clean()
	}()
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $6, 'Owner', false, now()),
       ($2, 'referrer-337@acme-337.io', 'Referrer', false, now()),
       ($3, 'one-337@acme-337.io', 'One', false, now()),
       ($4, 'two-337@acme-337.io', 'Two', false, now()),
       ($5, 'three-337@acme-337.io', 'Three', false, now())`,
		ownerID, referrerID, claimants[0], claimants[1], claimants[2], ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
select unnest($1::uuid[]), 'free', 'none'`, ids); err != nil {
		t.Fatal(err)
	}

	db := database.NewDB(pool)
	muxFor := func(actor *identitykit.Profile) *http.ServeMux {
		mux := http.NewServeMux()
		admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
			billingOverrideAuth{actor: actor}, app.AdminOwnership(db)).Register(mux)
		return mux
	}
	owner := muxFor(&identitykit.Profile{ID: ownerID, Email: ownerEmail,
		AdminRole: identitykit.RoleOwner, IsAdmin: true})
	referrer := muxFor(&identitykit.Profile{ID: referrerID, Email: "referrer-337@acme-337.io"})
	members := make([]*http.ServeMux, len(claimants))
	for i, id := range claimants {
		members[i] = muxFor(&identitykit.Profile{ID: id, Email: "member@acme-337.io"})
	}
	do := func(mux *http.ServeMux, method, path, body string, out any) int {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("User-Agent", "integration-337")
		mux.ServeHTTP(rec, req)
		if out != nil && rec.Code < 300 && rec.Code != http.StatusNoContent {
			if err := json.Unmarshal(rec.Body.Bytes(), out); err != nil {
				t.Fatalf("%s %s: %v (%s)", method, path, err, rec.Body.String())
			}
		}
		return rec.Code
	}

	// The owner sets the terms: two weeks for the friend, a month at two friends.
	var settings struct {
		RefereeReward  string  `json:"referee_reward"`
		UpdatedByEmail *string `json:"updated_by_email"`
		Milestones     []struct {
			Referrals int    `json:"referrals"`
			Reward    string `json:"reward"`
		} `json:"milestones"`
	}
	if code := do(owner, http.MethodPut, "/api/admin/growth/referrals/settings",
		`{"enabled":true,"referee_reward":"two_week","referrer_reward":"week","reward_cap":10,`+
			`"milestones":[{"referrals":2,"reward":"month"}],"reason":"integration 337"}`, &settings); code != http.StatusOK {
		t.Fatalf("PUT settings = %d", code)
	}
	if settings.RefereeReward != "two_week" || len(settings.Milestones) != 1 ||
		settings.UpdatedByEmail == nil || *settings.UpdatedByEmail != ownerEmail {
		t.Fatalf("settings = %+v", settings)
	}
	var audits int
	if err := pool.QueryRow(ctx, `select count(*) from platform.audit_logs
where actor_profile_id = $1 and action = 'growth.referral_settings_update'`, ownerID).Scan(&audits); err != nil || audits != 1 {
		t.Fatalf("settings audits = %d (%v)", audits, err)
	}
	if code := do(owner, http.MethodPut, "/api/admin/growth/referrals/settings",
		`{"milestones":[{"referrals":5,"reward":"week"},{"referrals":4,"reward":"week"}],"reason":"bad"}`, nil); code != http.StatusBadRequest {
		t.Fatalf("decreasing milestones = %d, want 400", code)
	}

	var me struct {
		Code         string `json:"code"`
		Invited      int    `json:"invited"`
		Rewarded     int    `json:"rewarded"`
		Pending      int    `json:"pending"`
		Visits       int    `json:"visits"`
		CodeDisabled bool   `json:"code_disabled"`
		Program      struct {
			Enabled            bool   `json:"enabled"`
			RefereeRewardLabel string `json:"referee_reward_label"`
			Milestones         []struct {
				Referrals int     `json:"referrals"`
				Reached   bool    `json:"reached"`
				AwardedAt *string `json:"awarded_at"`
			} `json:"milestones"`
		} `json:"program"`
		History []struct {
			Friend string `json:"friend"`
			Status string `json:"status"`
		} `json:"history"`
	}
	if code := do(referrer, http.MethodGet, "/api/referrals/me", "", &me); code != http.StatusOK || len(me.Code) != 8 {
		t.Fatalf("me = %d %+v", code, me)
	}
	if me.Program.RefereeRewardLabel != "two free weeks" || len(me.Program.Milestones) != 1 || me.Program.Milestones[0].Reached {
		t.Fatalf("program view = %+v", me.Program)
	}
	code := me.Code
	claimBody := `{"code":"` + code + `"}`

	// Visits: one per visitor per day, unknown codes silently ignored.
	for i := 0; i < 3; i++ {
		if got := do(muxFor(nil), http.MethodPost, "/api/referrals/visit",
			`{"code":"`+code+`","path":"/start?ref=`+code+`#room"}`, nil); got != http.StatusNoContent {
			t.Fatalf("visit = %d", got)
		}
	}
	if got := do(muxFor(nil), http.MethodPost, "/api/referrals/visit", `{"code":"ZZZZ9999"}`, nil); got != http.StatusNoContent {
		t.Fatalf("unknown-code visit = %d", got)
	}
	var visits int
	var landing string
	if err := pool.QueryRow(ctx, `select count(*), max(landing_path) from platform.referral_visits where code = $1`, code).Scan(&visits, &landing); err != nil || visits != 1 || landing != "/start" {
		t.Fatalf("visits = %d landing=%q (%v)", visits, landing, err)
	}

	// Retention: a visit older than the 400-day window goes on the next pass,
	// a recent one stays.
	if _, err := pool.Exec(ctx, `
insert into platform.referral_visits (code, visitor_hash, landing_path, created_at)
values ($1, repeat('a', 64), '/start', now() - interval '500 days')`, code); err != nil {
		t.Fatalf("seed old visit: %v", err)
	}
	if pruned, err := admin.NewReferralRewardWorker(pool, nil, app.AdminReferralOwnership(database.NewDB(pool))).PruneVisits(ctx); err != nil || pruned < 1 {
		t.Fatalf("prune = %d (%v), want at least the seeded row", pruned, err)
	}
	if err := pool.QueryRow(ctx, `select count(*) from platform.referral_visits where code = $1`, code).Scan(&visits); err != nil || visits != 1 {
		t.Fatalf("visits after prune = %d (%v), want the recent one only", visits, err)
	}

	// A disabled code is unknown to a claimant; re-enabled, it works again.
	if got := do(owner, http.MethodPost, "/api/admin/growth/referrals/codes/"+code+"/disable", `{"reason":"review"}`, nil); got != http.StatusOK {
		t.Fatalf("disable = %d", got)
	}
	if got := do(members[0], http.MethodPost, "/api/referrals/claim", claimBody, nil); got != http.StatusNotFound {
		t.Fatalf("claim of a disabled code = %d, want 404", got)
	}
	if do(referrer, http.MethodGet, "/api/referrals/me", "", &me); !me.CodeDisabled {
		t.Fatal("/me should report the disabled code")
	}
	if got := do(owner, http.MethodPost, "/api/admin/growth/referrals/codes/"+code+"/enable", ``, nil); got != http.StatusOK {
		t.Fatalf("enable = %d", got)
	}

	// A paused program refuses claims and still answers /me.
	if got := do(owner, http.MethodPut, "/api/admin/growth/referrals/settings", `{"enabled":false,"reason":"pause"}`, nil); got != http.StatusOK {
		t.Fatalf("pause = %d", got)
	}
	if got := do(members[0], http.MethodPost, "/api/referrals/claim", claimBody, nil); got != http.StatusConflict {
		t.Fatalf("claim while paused = %d, want 409", got)
	}
	if got := do(referrer, http.MethodGet, "/api/referrals/me", "", &me); got != http.StatusOK || me.Program.Enabled {
		t.Fatalf("/me while paused = %d enabled=%v", got, me.Program.Enabled)
	}
	if got := do(owner, http.MethodPut, "/api/admin/growth/referrals/settings", `{"enabled":true,"reason":"resume"}`, nil); got != http.StatusOK {
		t.Fatalf("resume = %d", got)
	}

	// Three friends claim the configured two weeks.
	for i, member := range members {
		var claim struct {
			DurationLabel string `json:"duration_label"`
		}
		if got := do(member, http.MethodPost, "/api/referrals/claim", claimBody, &claim); got != http.StatusOK || claim.DurationLabel != "two free weeks" {
			t.Fatalf("claim %d = %d %+v", i, got, claim)
		}
	}
	var duration string
	if err := pool.QueryRow(ctx, `select duration from platform.comp_invitations
where redeemed_by_profile_id = $1 and referrer_profile_id = $2`, claimants[0], referrerID).Scan(&duration); err != nil || duration != "two_week" {
		t.Fatalf("claim duration = %q (%v)", duration, err)
	}

	// Two friends study; the pass pays two weeks of referrer reward and the
	// two-friend milestone, once.
	for _, id := range claimants[:2] {
		if _, err := pool.Exec(ctx, `
insert into learn.problem_attempts (id, profile_id, problem_id, kind, correct)
values (gen_random_uuid(), $1, 'two-sum-sorted', 'recall', true)`, id); err != nil {
			t.Fatal(err)
		}
	}
	worker := admin.NewReferralRewardWorker(pool, nil, app.AdminReferralOwnership(database.NewDB(pool)))
	if n, err := worker.RewardDue(ctx); err != nil || n != 2 {
		t.Fatalf("first pass paid %d (%v), want 2", n, err)
	}
	milestoneRows := func() (awards, comps int) {
		t.Helper()
		if err := pool.QueryRow(ctx, `
select (select count(*) from platform.referral_milestone_awards where profile_id = $1 and comp_invitation_id is not null),
       (select count(*) from platform.comp_invitations
         where redeemed_by_profile_id = $1 and source = 'referral' and referrer_profile_id is null
           and duration = 'month' and note = 'Referral milestone: 2 friends')`, referrerID).Scan(&awards, &comps); err != nil {
			t.Fatal(err)
		}
		return awards, comps
	}
	if awards, comps := milestoneRows(); awards != 1 || comps != 1 {
		t.Fatalf("after first pass: %d award rows, %d milestone comps; want 1 and 1", awards, comps)
	}
	if n, err := worker.RewardDue(ctx); err != nil || n != 0 {
		t.Fatalf("second pass paid %d (%v), want 0", n, err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.problem_attempts (id, profile_id, problem_id, kind, correct)
values (gen_random_uuid(), $1, 'two-sum-sorted', 'recall', true)`, claimants[2]); err != nil {
		t.Fatal(err)
	}
	if n, err := worker.RewardDue(ctx); err != nil || n != 1 {
		t.Fatalf("third pass paid %d (%v), want 1", n, err)
	}
	if awards, comps := milestoneRows(); awards != 1 || comps != 1 {
		t.Fatalf("a passed milestone was paid again: %d award rows, %d comps", awards, comps)
	}

	if do(referrer, http.MethodGet, "/api/referrals/me", "", &me); me.Invited != 3 || me.Rewarded != 3 ||
		me.Pending != 0 || me.Visits != 1 || me.CodeDisabled || len(me.History) != 3 {
		t.Fatalf("/me after rewards = %+v", me)
	}
	if m := me.Program.Milestones[0]; !m.Reached || m.AwardedAt == nil {
		t.Fatalf("milestone view = %+v", m)
	}
	if h := me.History[0]; h.Status != "activated" || !strings.Contains(h.Friend, "***@acme-337.io") {
		t.Fatalf("history row = %+v", h)
	}

	// The console's reads.
	var overview struct {
		Funnel struct{ Visits, Claims, Activated, Converted int } `json:"funnel"`
		Series []struct {
			Date   string `json:"date"`
			Claims int    `json:"claims"`
		} `json:"series"`
		Totals struct {
			MilestonesAwarded   int     `json:"milestones_awarded"`
			WeeksGrantedReferee float64 `json:"weeks_granted_referee"`
		} `json:"totals"`
		TopReferrers []struct {
			ProfileID string `json:"profile_id"`
			Invited   int    `json:"invited"`
			Rewarded  int    `json:"rewarded"`
			Visits    int    `json:"visits"`
		} `json:"top_referrers"`
	}
	if got := do(owner, http.MethodGet, "/api/admin/growth/referrals/overview?days=7", "", &overview); got != http.StatusOK {
		t.Fatalf("overview = %d", got)
	}
	if len(overview.Series) != 7 || overview.Series[6].Date != time.Now().UTC().Format("2006-01-02") ||
		overview.Series[6].Claims < 3 || overview.Funnel.Claims < 3 || overview.Funnel.Activated < 3 ||
		overview.Funnel.Visits < 1 || overview.Totals.MilestonesAwarded < 1 || overview.Totals.WeeksGrantedReferee < 6 {
		t.Fatalf("overview = %+v", overview)
	}
	found := false
	for _, row := range overview.TopReferrers {
		if row.ProfileID == referrerID {
			found = row.Invited == 3 && row.Rewarded == 3 && row.Visits == 1
		}
	}
	if !found {
		t.Fatalf("top referrers = %+v", overview.TopReferrers)
	}
	var claims struct {
		Total int `json:"total"`
		Items []struct {
			Code   string   `json:"code"`
			Status string   `json:"status"`
			Flags  []string `json:"flags"`
		} `json:"items"`
	}
	if got := do(owner, http.MethodGet, "/api/admin/growth/referrals?q=referrer-337&status=activated&_start=0&_end=2", "", &claims); got != http.StatusOK {
		t.Fatalf("claims = %d", got)
	}
	if claims.Total != 3 || len(claims.Items) != 2 || claims.Items[0].Code != code ||
		claims.Items[0].Status != "activated" || len(claims.Items[0].Flags) != 1 || claims.Items[0].Flags[0] != "same_domain" {
		t.Fatalf("claims = %+v", claims)
	}
}
