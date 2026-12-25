//go:build integration

package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing/billingtest"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/profiletest"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// A Free run costs the ceiling, the allowance and the debit one round trip
// each. The activity day is written, but never waited for.
func TestMintingARunTokenTakesThreeRoundTripsPostgres(t *testing.T) {
	pool, trips := countedLearningDB(t)
	ctx := context.Background()
	owner := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, owner, "free")
	db := database.NewDB(pool)
	repo := TestRepository(db)
	h := NewHandler(repo, coachingTestAuth{profile: &identitykit.Profile{ID: owner, PlanID: "free"}})
	h.applyEntitlementEngine(TestEngine(db))
	h.ConfigureRunnerSessionSecret(runTokenSecret)
	h.ConfigureRunCeiling(NewRunMintStore(db), 500, 5000)
	h.activityDays = repo
	mux := http.NewServeMux()
	h.Register(mux)
	n := 0
	mint := func() {
		n++
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/run-token",
			strings.NewReader(fmt.Sprintf(`{"action":"run","nonce":"%032x"}`, n))))
		var reply struct {
			Quota struct{ Remaining int } `json:"quota"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &reply); err != nil || rec.Code != http.StatusOK {
			t.Fatalf("mint %d = %d %s", n, rec.Code, rec.Body.String())
		}
	}
	for range 2 {
		mint()
		h.WaitNotifications()
	}
	h.activityDays = nil
	if got := trips.During(mint); got != 3 {
		t.Errorf("a mint made %d round trips before its answer, want 3", got)
	}
	var days, mints, everyone int
	if err := pool.QueryRow(ctx, `
select (select count from learn.learning_activity_days where profile_id = $1::uuid and kind = 'run'),
       (select count from learn.run_token_mints where profile_id = $1::uuid),
       (select count from learn.run_token_mint_days where day = $2::date)`,
		owner, time.Now().UTC()).Scan(&days, &mints, &everyone); err != nil {
		t.Fatal(err)
	}
	if days != 2 || mints != 3 || everyone < 3 {
		t.Fatalf("activity=%d mints=%d day total=%d, want 2, 3 and at least 3", days, mints, everyone)
	}
}

func TestRefusedMintLeavesBothCountsAlonePostgres(t *testing.T) {
	pool, _ := countedLearningDB(t)
	ctx := context.Background()
	store := NewRunMintStore(database.NewDB(pool))
	day := time.Date(2198, 1, 1, 0, 0, 0, 0, time.UTC)
	cleanDay := func() {
		_, _ = pool.Exec(context.Background(), `delete from learn.run_token_mint_days where day = $1`, day)
		_, _ = pool.Exec(context.Background(), `delete from learn.run_token_mints where day = $1`, day)
	}
	cleanDay()
	t.Cleanup(cleanDay)
	one := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, one, "free")
	two := profiletest.EngagementProfile(t, ctx, pool, false)
	billingtest.SeedAccountPlan(t, ctx, pool, two, "free")
	want := func(step, owner string, perUser, global int, want RunMintVerdict) {
		t.Helper()
		got, err := store.RecordRunMint(ctx, owner, day, perUser, global)
		if err != nil || got != want {
			t.Fatalf("%s: %+v err=%v, want %+v", step, got, err, want)
		}
	}
	want("first", one, 2, 3, RunMintVerdict{Allowed: true})
	want("second", one, 2, 3, RunMintVerdict{Allowed: true, UserCount: 1, GlobalCount: 1})
	want("over the account's line", one, 2, 3, RunMintVerdict{Scope: "user", UserCount: 2, GlobalCount: 2})
	want("another account", two, 2, 3, RunMintVerdict{Allowed: true, GlobalCount: 2})
	want("over everyone's line", two, 2, 3, RunMintVerdict{Scope: "global", UserCount: 1, GlobalCount: 3})
	want("no lines", two, 0, 0, RunMintVerdict{Allowed: true, UserCount: 1, GlobalCount: 3})
	if err := store.ReleaseRunMint(ctx, one, day); err != nil {
		t.Fatal(err)
	}
	want("after a release", one, 2, 5, RunMintVerdict{Allowed: true, UserCount: 1, GlobalCount: 3})
}
