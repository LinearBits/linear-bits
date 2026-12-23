//go:build integration

package learning

import (
	"context"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The (problem_id) grouping set yields language = null; the table stores the
// all-languages rollup as ”. Before the coalesce the first submission ever
// ingested made every scheduled refresh fail on the not-null constraint, and
// the watermark never advanced.
func TestProblemStatsRefreshWritesLanguageRollupAndCapsLearnerAttempts(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := t.Context()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	var watermark string
	if err := pool.QueryRow(ctx, `select watermark::text from public.problem_stats_refresh where singleton`).Scan(&watermark); err != nil {
		t.Fatal(err)
	}
	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('problem stats rollup test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	problemID := "problem-stats-rollup-" + ownerID
	if _, err := pool.Exec(ctx, `
insert into public.problem_progress
  (profile_id, problem_id, run_passed, run_passed_version, run_passed_at)
values ($1::uuid, $2, true, '1', now())`, ownerID, problemID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cctx := context.Background()
		pool.Exec(cctx, `delete from public.problem_stats where problem_id = $1`, problemID)                              //nolint:errcheck
		pool.Exec(cctx, `delete from public.profiles where id = $1::uuid`, ownerID)                                       //nolint:errcheck
		pool.Exec(cctx, `update public.problem_stats_refresh set watermark = $1::timestamptz where singleton`, watermark) //nolint:errcheck
	})

	for _, s := range []struct {
		lang, verdict string
		runtime       int
	}{{"go", "accepted", 12}, {"python", "wrong_answer", 40}} {
		if _, err := pool.Exec(ctx, `
insert into public.problem_submissions (id, profile_id, problem_id, language, verdict, runtime_ms)
values (gen_random_uuid(), $1::uuid, $2, $3, $4, $5)`, ownerID, problemID, s.lang, s.verdict, s.runtime); err != nil {
			t.Fatal(err)
		}
	}

	repo := TestRepository(database.NewDB(pool))
	want := map[string]int{"": 2, "go": 1, "python": 1}
	var got map[string]int
	// Another process on the same database may hold the advisory lock for one
	// pass; that pass folds these rows too, so a retry converges either way.
	for attempt := 0; attempt < 3; attempt++ {
		if _, err := repo.RefreshProblemStats(ctx); err != nil {
			t.Fatalf("refresh: %v", err)
		}
		rows, err := pool.Query(ctx, `select language, attempts from public.problem_stats where problem_id = $1`, problemID)
		if err != nil {
			t.Fatal(err)
		}
		got = map[string]int{}
		for rows.Next() {
			var lang string
			var attempts int
			if err := rows.Scan(&lang, &attempts); err != nil {
				t.Fatal(err)
			}
			got[lang] = attempts
		}
		if err := rows.Err(); err != nil {
			t.Fatal(err)
		}
		rows.Close()
		if len(got) == len(want) {
			break
		}
	}
	for lang, attempts := range want {
		if got[lang] != attempts {
			t.Fatalf("problem_stats[%q].attempts = %d, want %d (rows: %v)", lang, got[lang], attempts, got)
		}
	}

	if _, err := pool.Exec(ctx, `
insert into public.problem_submissions (id, profile_id, problem_id, language, verdict, runtime_ms)
select gen_random_uuid(), $1::uuid, $2, 'go', 'accepted', 12
from generate_series(1, 101)`, ownerID, problemID); err != nil {
		t.Fatal(err)
	}
	for attempt := 0; attempt < 3; attempt++ {
		if _, err := repo.RefreshProblemStats(ctx); err != nil {
			t.Fatalf("refresh after extra submissions: %v", err)
		}
		var attempts int
		if err := pool.QueryRow(ctx, `
select attempts from public.problem_stats where problem_id = $1 and language = ''`, problemID).Scan(&attempts); err != nil {
			t.Fatal(err)
		}
		if attempts == 100 {
			break
		}
	}
	for _, tc := range []struct {
		language                           string
		attempts, accepted, runtimeSamples int
	}{
		{language: "", attempts: 100, accepted: 99, runtimeSamples: 99},
		{language: "go", attempts: 99, accepted: 99, runtimeSamples: 99},
		{language: "python", attempts: 1, accepted: 0, runtimeSamples: 0},
	} {
		var attempts, accepted, runtimeSamples int
		if err := pool.QueryRow(ctx, `
select attempts, accepted, runtime_samples
from public.problem_stats where problem_id = $1 and language = $2`, problemID, tc.language).Scan(
			&attempts, &accepted, &runtimeSamples,
		); err != nil {
			t.Fatal(err)
		}
		if attempts != tc.attempts || accepted != tc.accepted || runtimeSamples != tc.runtimeSamples {
			t.Fatalf("problem_stats[%q] = (%d, %d, %d), want (%d, %d, %d)",
				tc.language, attempts, accepted, runtimeSamples, tc.attempts, tc.accepted, tc.runtimeSamples)
		}
	}
}
