//go:build integration

package admin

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

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const userLearningPath = "/api/admin/users/11111111-1111-4111-8111-111111111111/learning"

// The support view is an Accounts read: a view grant on Users opens it and an
// operator holding every other module does not.
func TestUserLearningFollowsTheUsersViewGrant(t *testing.T) {
	t.Parallel()
	outsider := map[string]string{}
	for _, id := range identitykit.AdminModuleIDs {
		if id != identitykit.ModuleUsers {
			outsider[id] = identitykit.GrantManage
		}
	}
	mux := accessMux(identitykit.RoleAdmin, "staff@linearbits.com", outsider)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, userLearningPath, nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("without a users grant = %d, want 403", rec.Code)
	}

	viewer := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleUsers: identitykit.GrantView})
	rec = httptest.NewRecorder()
	viewer.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, userLearningPath, nil))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("users:view without a database = %d, want 500 (the gate cleared)", rec.Code)
	}

	rec = httptest.NewRecorder()
	viewer.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/users/not-a-uuid/learning", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("malformed id = %d, want 400", rec.Code)
	}
}

// Every block is a key the console reads; a zero value must still carry them
// all so an empty learner is not mistaken for a dropped response.
func TestUserLearningViewAlwaysCarriesEveryBlock(t *testing.T) {
	t.Parallel()
	requiredJSONKeys(t, userLearningView{},
		"profileId", "progress", "enrollments", "reviews", "counts",
		"mail", "terms", "identities", "referral", "usage")
}

func TestDailyStreakFromMirrorsTheLearnerDashboard(t *testing.T) {
	t.Parallel()
	today := time.Date(2026, 10, 22, 0, 0, 0, 0, time.UTC)
	day := func(n int) time.Time { return today.AddDate(0, 0, -n) }
	cases := []struct {
		name string
		days []time.Time
		want int
	}{
		{"no days", nil, 0},
		{"today only", []time.Time{day(0)}, 1},
		{"ends yesterday", []time.Time{day(1), day(2), day(3)}, 3},
		{"gap breaks it", []time.Time{day(0), day(1), day(3)}, 2},
		{"stale streak", []time.Time{day(2), day(3)}, 0},
	}
	for _, tc := range cases {
		if got := dailyStreakFrom(tc.days, today); got != tc.want {
			t.Errorf("%s: streak = %d, want %d", tc.name, got, tc.want)
		}
	}
}

const (
	learningActorID  = "00000000-0000-0000-0000-000000000001"
	learningTargetID = "3d2c0f0e-5a1b-4c6d-8e9f-308308308308"
)

// Against a migrated database: every block reads its own tables, the streak
// matches the dashboard's rule, and nothing secret (the reminder unsubscribe
// token) rides along.
func TestUserLearningReadsEveryBlock(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.referral_codes where profile_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from collab.collab_profiles where user_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from learn.learner_profiles where user_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from learn.problem_progress where profile_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from learn.learning_activity_days where profile_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from learn.course_enrollments where profile_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from learn.review_schedule where profile_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from learn.bookmarks where profile_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from learn.learning_reminder_preferences where profile_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, learningActorID, learningTargetID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, learningActorID, learningTargetID)
	}
	cleanup()
	t.Cleanup(cleanup)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatalf("%s: %v", sql, err)
		}
	}
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	exec(`insert into identity.users (id, email, display_name, is_anonymous, account_status, terms_version, email_verified_at)
values ($1, $2, 'Owner', false, 'active', null, now()),
       ($3, 'learning-target@example.com', 'Target', false, 'active', 'v-profile', now())`,
		learningActorID, ownerEmail, learningTargetID)
	exec(`insert into identity.user_roles (user_id, role) values ($1, 'owner')`, learningActorID)
	exec(`insert into collab.collab_profiles (user_id, personal_room_code) values ($1, 'LRN308A'), ($2, 'LRN308T')`, learningActorID, learningTargetID)
	exec(`insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none'), ($2, 'free', 'none')`, learningActorID, learningTargetID)
	exec(`insert into learn.learner_profiles (user_id, xp) values ($1, 0), ($2, 250)`, learningActorID, learningTargetID)
	exec(`insert into learn.problem_progress (profile_id, problem_id, attempts, correct, mastered, last_attempt_at)
values ($1, 'two-sum', 3, 2, true, now() - interval '2 days'), ($1, 'three-sum', 1, 0, false, now() - interval '1 day')`, learningTargetID)
	exec(`insert into learn.learning_activity_days (profile_id, day, kind, first_at, count)
values ($1, current_date, 'run', now(), 1), ($1, current_date - 1, 'recall', now() - interval '1 day', 2)`, learningTargetID)
	exec(`insert into learn.course_enrollments (profile_id, course_id, progress) values ($1, 'arrays', 0.5)`, learningTargetID)
	exec(`insert into learn.review_schedule (profile_id, problem_id, due)
values ($1, 'two-sum', now() - interval '1 hour'), ($1, 'three-sum', now() + interval '1 day')`, learningTargetID)
	exec(`insert into learn.bookmarks (profile_id, item_id) values ($1, 'two-sum')`, learningTargetID)
	exec(`insert into learn.learning_reminder_preferences (profile_id, opted_in, unsubscribe_token)
values ($1, true, $2)`, learningTargetID, strings.Repeat("s", 64))
	exec(`insert into identity.terms_acceptances (profile_id, version, surface) values ($1, 'v-accepted', 'signup')`, learningTargetID)
	exec(`insert into identity.auth_identities (profile_id, provider, provider_subject, email, email_verified, claims)
values ($1, 'google', 'learning-google-308', 'learning-target@example.com', true, '{}'::jsonb)`, learningTargetID)
	exec(`insert into platform.referral_codes (profile_id, code) values ($1, 'LRN30800')`, learningTargetID)

	mux := http.NewServeMux()
	db := database.NewDB(pool)
	NewHandler(db, profile.NewRepository(db, nil), nil, nil, roleAuth{role: identitykit.RoleOwner, email: ownerEmail}, TestOwnership(db)).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/users/"+learningTargetID+"/learning", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}
	body := rec.Body.String()
	if strings.Contains(body, strings.Repeat("s", 64)) {
		t.Fatal("unsubscribe token leaked into the support view")
	}
	var got struct {
		ProfileID string `json:"profileId"`
		Progress  struct {
			Available  bool `json:"available"`
			Attempted  int  `json:"attempted"`
			Solved     int  `json:"solved"`
			XPTotal    int  `json:"xpTotal"`
			StreakDays int  `json:"streakDays"`
			Active30   int  `json:"activeDays30"`
		} `json:"progress"`
		Enrollments struct {
			Items []struct {
				CourseID string `json:"courseId"`
				Status   string `json:"status"`
			} `json:"items"`
		} `json:"enrollments"`
		Reviews struct{ Due, Scheduled int } `json:"reviews"`
		Counts  struct {
			Bookmarks *int `json:"bookmarks"`
			Notes     *int `json:"notes"`
		} `json:"counts"`
		Mail struct {
			Available bool            `json:"available"`
			Reminders map[string]any  `json:"reminders"`
			Drip      *map[string]any `json:"drip"`
		} `json:"mail"`
		Terms struct {
			Version string `json:"version"`
		} `json:"terms"`
		Identities struct {
			Items []struct{ Provider string } `json:"items"`
		} `json:"identities"`
		Referral struct {
			Code   string `json:"code"`
			Claims int    `json:"claims"`
		} `json:"referral"`
		Usage struct {
			Available bool `json:"available"`
		} `json:"usage"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	p := got.Progress
	if got.ProfileID != learningTargetID || !p.Available || p.Attempted != 2 || p.Solved != 1 || p.XPTotal != 250 || p.StreakDays != 2 || p.Active30 != 2 {
		t.Fatalf("progress = %+v (profileId %q)", p, got.ProfileID)
	}
	if len(got.Enrollments.Items) != 1 || got.Enrollments.Items[0].CourseID != "arrays" || got.Enrollments.Items[0].Status != "active" {
		t.Fatalf("enrollments = %+v", got.Enrollments)
	}
	if got.Reviews.Due != 1 || got.Reviews.Scheduled != 2 {
		t.Fatalf("reviews = %+v", got.Reviews)
	}
	if got.Counts.Bookmarks == nil || *got.Counts.Bookmarks != 1 || got.Counts.Notes == nil || *got.Counts.Notes != 0 {
		t.Fatalf("counts = %s", body)
	}
	if !got.Mail.Available || got.Mail.Reminders["optedIn"] != true || got.Mail.Drip != nil {
		t.Fatalf("mail = %s", body)
	}
	if got.Terms.Version != "v-accepted" {
		t.Fatalf("terms = %+v", got.Terms)
	}
	if len(got.Identities.Items) != 1 || got.Identities.Items[0].Provider != "google" {
		t.Fatalf("identities = %+v", got.Identities)
	}
	if got.Referral.Code != "LRN30800" || got.Referral.Claims != 0 {
		t.Fatalf("referral = %+v", got.Referral)
	}
	if got.Usage.Available {
		t.Fatal("usage reported available without an entitlement engine")
	}
}
