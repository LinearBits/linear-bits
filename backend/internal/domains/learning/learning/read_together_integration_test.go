//go:build integration

package learning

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

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing/billingtest"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/profiletest"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/dbtest"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func countedLearningDB(t *testing.T) (*pgxpool.Pool, *dbtest.RoundTrips) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	config, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	trips := dbtest.CountRoundTrips(config)
	pool, err := pgxpool.NewWithConfig(context.Background(), config)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(context.Background(), pool); err != nil {
		t.Fatal(err)
	}
	return pool, trips
}

func TestSyncPullsReadRowsAndDeleteRecordsInOneRoundTrip(t *testing.T) {
	pool, trips := countedLearningDB(t)
	ctx := context.Background()
	owner := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, owner, "free")
	repo := TestRepository(database.NewDB(pool))
	at := time.Now().UTC().Add(-time.Hour)
	if _, err := repo.UpsertNotes(ctx, owner, []NoteDTO{
		{ItemID: "kept", Kind: "note", Body: "kept", UpdatedAt: at}, {ItemID: "gone", Kind: "note", Body: "gone", UpdatedAt: at},
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertDrafts(ctx, owner, []CodeDraftDTO{
		{ItemID: "kept", Language: "python", Code: "a", UpdatedAt: at}, {ItemID: "gone", Language: "python", Code: "b", UpdatedAt: at},
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertReads(ctx, owner, []LessonReadDTO{{ItemID: "kept", ReadAt: at}, {ItemID: "gone", ReadAt: at}}); err != nil {
		t.Fatal(err)
	}
	if ok, err := repo.DeleteNote(ctx, owner, "gone", "note", time.Now()); err != nil || !ok {
		t.Fatalf("delete note = %v, %v", ok, err)
	}
	if ok, err := repo.DeleteDraft(ctx, owner, "gone", "python", time.Now()); err != nil || !ok {
		t.Fatalf("delete draft = %v, %v", ok, err)
	}
	if ok, err := repo.DeleteRead(ctx, owner, "gone", time.Now()); err != nil || !ok {
		t.Fatalf("delete read = %v, %v", ok, err)
	}
	if err := repo.ClearProblemMemoryCardSection(ctx, owner, "gone", "personal", time.Now()); err != nil {
		t.Fatal(err)
	}

	h := NewHandler(repo, coachingTestAuth{profile: &identitykit.Profile{ID: owner, PlanID: "free"}})
	mux := http.NewServeMux()
	h.Register(mux)
	for _, tc := range []struct{ target, rows string }{
		{"/api/notes", "notes"},
		{"/api/notes?paged=1", "notes"},
		{"/api/drafts", "drafts"},
		{"/api/drafts?paged=1", "drafts"},
		{"/api/reads", "reads"},
		{"/api/problem-memory-cards", ""},
		{"/api/assessments", ""},
	} {
		var rec *httptest.ResponseRecorder
		get := func() {
			rec = httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tc.target, nil))
		}
		get()
		n := trips.During(get)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s = %d %s", tc.target, rec.Code, rec.Body.String())
		}
		t.Logf("%s: %d round trip(s)", tc.target, n)
		if n != 1 {
			t.Errorf("%s made %d round trips, want 1", tc.target, n)
		}
		var body map[string]json.RawMessage
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if tc.rows != "" && (!strings.Contains(string(body[tc.rows]), `"kept"`) || strings.Contains(string(body[tc.rows]), `"gone"`)) {
			t.Errorf("%s rows = %s", tc.target, body[tc.rows])
		}
		if tombstones, ok := body["tombstones"]; ok && !strings.Contains(string(tombstones), `"gone"`) {
			t.Errorf("%s delete records = %s", tc.target, tombstones)
		} else if !ok && tc.target != "/api/assessments" {
			t.Errorf("%s carries no delete records", tc.target)
		}
	}
}

func TestRewardEvidenceTakesOneRoundTripAndARecomputeServesTheNextRead(t *testing.T) {
	pool, trips := countedLearningDB(t)
	ctx := context.Background()
	owner := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, owner, "pro")
	repo := TestRepository(database.NewDB(pool))
	h := NewHandler(repo, coachingTestAuth{profile: &identitykit.Profile{ID: owner, PlanID: "pro"}})
	mux := http.NewServeMux()
	h.Register(mux)
	hit := func(method, target string) int {
		t.Helper()
		return trips.During(func() {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(method, target, strings.NewReader("{}")))
			if rec.Code != http.StatusOK {
				t.Fatalf("%s %s = %d %s", method, target, rec.Code, rec.Body.String())
			}
		})
	}
	hit(http.MethodPost, "/api/learning/rewards/recompute")
	hit(http.MethodGet, "/api/learning/rewards")

	read := func() {
		if _, err := repo.RewardEvidence(ctx, owner, time.Now()); err != nil {
			t.Fatal(err)
		}
	}
	read()
	if n := trips.During(read); n != 1 {
		t.Errorf("reward evidence made %d round trips, want 1", n)
	}
	// Lock, evidence, rewards, unlock.
	if n := hit(http.MethodPost, "/api/learning/rewards/recompute"); n != 4 {
		t.Errorf("a recompute with nothing to award made %d round trips, want 4", n)
	}
	if n := hit(http.MethodGet, "/api/learning/rewards"); n != 1 {
		t.Errorf("the read after a recompute made %d round trips, want 1", n)
	}
}

// The day window is cut in Go after the learner's zone is known: activity and
// freezes at both edges must land where a read with the exact window puts them.
func TestRewardStreakMatchesTheStreakRouteInEveryZone(t *testing.T) {
	pool, _ := countedLearningDB(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	for _, zone := range []string{"", "UTC", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Asia/Kolkata"} {
		for _, hour := range []int{0, 9, 10, 11, 14, 23} {
			owner := profiletest.EngagementProfile(t, ctx, pool, false)
			billingtest.SeedAccountPlan(t, ctx, pool, owner, "free")
			now := time.Date(2026, 12, 20, hour, 30, 0, 0, time.UTC)
			if zone != "" {
				if err := repo.SaveActivityTimeZone(ctx, owner, zone); err != nil {
					t.Fatal(err)
				}
			}
			loc := zoneLocation(zone)
			for _, back := range []int{0, 1, 2, 4, 5, streakWindowDays - 1, streakWindowDays, streakWindowDays + 1, streakWindowDays + 2} {
				if err := repo.RecordActivityDay(ctx, owner, ActivityRecall, now.AddDate(0, 0, -back)); err != nil {
					t.Fatal(err)
				}
			}
			for _, back := range []int{3, streakWindowDays, streakWindowDays + 1, streakWindowDays + 2} {
				if _, err := pool.Exec(ctx, `insert into learn.learning_streak_freezes (profile_id, freeze_date, source) values ($1, $2::date, 'manual')`,
					owner, now.AddDate(0, 0, -back)); err != nil {
					t.Fatal(err)
				}
			}
			today := civilDay(now, loc)
			days, err := repo.ListActivityDays(ctx, owner, streakSince(today), loc)
			if err != nil {
				t.Fatal(err)
			}
			freezes, err := repo.ListStreakFreezes(ctx, owner, streakSince(today))
			if err != nil {
				t.Fatal(err)
			}
			current, best := streakFromDays(days, freezes, today)
			got, err := repo.RewardEvidence(ctx, owner, now)
			if err != nil {
				t.Fatal(err)
			}
			if got.StudyDayStreak != current || got.BestStudyDayStreak != best || current == 0 {
				t.Errorf("zone %q at %02d:30: streak %d/%d, the route rule says %d/%d", zone, hour, got.StudyDayStreak, got.BestStudyDayStreak, current, best)
			}
		}
	}
}
