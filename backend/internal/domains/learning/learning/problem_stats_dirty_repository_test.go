//go:build integration

package learning

import (
	"context"
	"os"
	"reflect"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestProblemStatsConsumesCommittedChangesOnce(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := t.Context()
	repo := TestRepository(database.NewDB(pool))
	owner := memoryRoomTestOwner(t, pool, "Problem stats committed changes")
	keys := []string{"stats-live-" + owner, "stats-late-" + owner}
	var watermark string
	if err := pool.QueryRow(ctx, "select watermark::text from public.problem_stats_refresh where singleton").Scan(&watermark); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "delete from public.problem_stats where problem_id=any($1)", keys)
		_, _ = pool.Exec(context.Background(), "update public.problem_stats_refresh set watermark=$1::timestamptz where singleton", watermark)
	})
	run := func() {
		t.Helper()
		if _, err := repo.RefreshProblemStats(ctx); err != nil {
			t.Fatal(err)
		}
	}
	for _, id := range keys {
		if _, err := pool.Exec(ctx, `insert into public.problem_progress(profile_id,problem_id,run_passed,run_passed_version,run_passed_at) values($1,$2,true,'1',now())`, owner, id); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := pool.Exec(ctx, `insert into public.problem_submissions(id,profile_id,problem_id,language,verdict) values(gen_random_uuid(),$1,$2,'go','accepted')`, owner, keys[0]); err != nil {
		t.Fatal(err)
	}
	run()
	var before, after string
	getStamp := func(target *string) {
		t.Helper()
		if err := pool.QueryRow(ctx, "select computed_at::text from public.problem_stats where problem_id=$1 and language='go'", keys[0]).Scan(target); err != nil {
			t.Fatal(err)
		}
	}
	getStamp(&before)
	run()
	getStamp(&after)
	if before != after {
		t.Errorf("idle pass rewrote an unchanged problem from %s to %s", before, after)
	}
	if _, err := pool.Exec(ctx, `insert into public.problem_submissions(id,profile_id,problem_id,language,verdict,ingested_at)
	values(gen_random_uuid(),$1,$2,'go','wrong_answer',now()-interval '1 day')`, owner, keys[1]); err != nil {
		t.Fatal(err)
	}
	run()
	var attempts int
	if err := pool.QueryRow(ctx, `select coalesce((select attempts from public.problem_stats where problem_id=$1 and language='go'),0)`, keys[1]).Scan(&attempts); err != nil || attempts != 1 {
		t.Errorf("late commit missing after refresh: attempts=%d err=%v", attempts, err)
	}
	if _, err := pool.Exec(ctx, `update public.problem_submissions set verdict='accepted' where problem_id=$1`, keys[1]); err != nil {
		t.Fatal(err)
	}
	run()
	var accepted int
	if err := pool.QueryRow(ctx, `select coalesce((select accepted from public.problem_stats where problem_id=$1 and language='go'),0)`, keys[1]).Scan(&accepted); err != nil || accepted != 1 {
		t.Errorf("corrected grade absent from rollup: accepted=%d err=%v", accepted, err)
	}
}

func TestProblemStatsRefreshTracksPassAndErasure(t *testing.T) {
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
	var watermark, ownerID string
	if err := pool.QueryRow(ctx, `select watermark::text from public.problem_stats_refresh where singleton`).Scan(&watermark); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('problem stats dirty test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	problemID := "problem-stats-dirty-" + ownerID
	t.Cleanup(func() {
		cctx := context.Background()
		pool.Exec(cctx, `delete from public.profiles where id = $1::uuid`, ownerID)                                       //nolint:errcheck
		pool.Exec(cctx, `delete from public.problem_stats where problem_id = $1`, problemID)                              //nolint:errcheck
		pool.Exec(cctx, `delete from public.problem_stats_dirty where problem_id = $1`, problemID)                        //nolint:errcheck
		pool.Exec(cctx, `update public.problem_stats_refresh set watermark = $1::timestamptz where singleton`, watermark) //nolint:errcheck
	})
	for _, item := range []struct {
		language, verdict string
	}{
		{"go", "accepted"},
		{"python", "wrong_answer"},
	} {
		if _, err := pool.Exec(ctx, `
insert into public.problem_submissions (id, profile_id, problem_id, language, verdict)
values (gen_random_uuid(), $1::uuid, $2, $3, $4)`, ownerID, problemID, item.language, item.verdict); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := pool.Exec(ctx, `
insert into public.problem_progress (profile_id, problem_id)
values ($1::uuid, $2)`, ownerID, problemID); err != nil {
		t.Fatal(err)
	}

	repo := TestRepository(database.NewDB(pool))
	assertStats := func(want map[string][2]int) {
		t.Helper()
		for attempt := 0; attempt < 3; attempt++ {
			if _, err := repo.RefreshProblemStats(ctx); err != nil {
				t.Fatal(err)
			}
			rows, err := pool.Query(ctx, `
select language, attempts, accepted from public.problem_stats where problem_id = $1`, problemID)
			if err != nil {
				t.Fatal(err)
			}
			got := map[string][2]int{}
			for rows.Next() {
				var language string
				var attempts, accepted int
				if err := rows.Scan(&language, &attempts, &accepted); err != nil {
					rows.Close()
					t.Fatal(err)
				}
				got[language] = [2]int{attempts, accepted}
			}
			if err := rows.Err(); err != nil {
				rows.Close()
				t.Fatal(err)
			}
			rows.Close()
			if reflect.DeepEqual(got, want) {
				return
			}
			if attempt == 2 {
				t.Fatalf("stats = %v, want %v", got, want)
			}
		}
	}

	assertStats(map[string][2]int{"": {0, 0}, "go": {0, 0}, "python": {0, 0}})
	if _, err := pool.Exec(ctx, `
update public.problem_progress
set run_passed = true, run_passed_version = '1', run_passed_at = now()
where profile_id = $1::uuid and problem_id = $2`, ownerID, problemID); err != nil {
		t.Fatal(err)
	}
	assertStats(map[string][2]int{"": {2, 1}, "go": {1, 1}, "python": {1, 0}})

	if _, err := pool.Exec(ctx, `
delete from public.problem_submissions
where profile_id = $1::uuid and problem_id = $2 and language = 'go'`, ownerID, problemID); err != nil {
		t.Fatal(err)
	}
	assertStats(map[string][2]int{"": {1, 0}, "python": {1, 0}})

	if _, err := pool.Exec(ctx, `delete from public.profiles where id = $1::uuid`, ownerID); err != nil {
		t.Fatal(err)
	}
	assertStats(map[string][2]int{})
}
