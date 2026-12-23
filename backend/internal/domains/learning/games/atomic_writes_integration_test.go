//go:build integration

package games

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func gamesTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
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
	return pool
}

func gamesTestProfile(t *testing.T, pool *pgxpool.Pool, name string) string {
	t.Helper()
	var id string
	if err := pool.QueryRow(context.Background(), `
insert into public.profiles (display_name, is_anonymous) values ($1, false)
returning id::text`, name).Scan(&id); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, id)
	})
	return id
}

// A score write that fails must hand the attempt back: consuming it first and
// scoring second left the learner with neither the attempt nor a score.
//
// Integration test — skipped unless TEST_DATABASE_URL is set.
func TestScoreDailyAttemptRollsBackTheConsumptionWhenTheScoreFails(t *testing.T) {
	pool := gamesTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	owner := gamesTestProfile(t, pool, "Daily atomic owner")
	date := time.Now().UTC().Format("2006-01-02")
	if _, err := repo.GetOrCreateDailyChallenge(ctx, date); err != nil {
		t.Fatal(err)
	}
	nonce := "atomic-daily-" + time.Now().UTC().Format("150405.000000000")
	if err := repo.StartDailyAttempt(ctx, owner, date, nonce); err != nil {
		t.Fatal(err)
	}

	// Another profile cannot consume the owner's nonce.
	ghost := "00000000-0000-4000-8000-00000000dead"
	if res, err := repo.ScoreDailyAttempt(ctx, nonce, ghost, date, 50); err != nil || res.Scored {
		t.Fatalf("cross-profile score attempt = %+v, %v; want un-scored nil error", res, err)
	}
	// A missing challenge_date fails the score's foreign key after the owner's
	// attempt has been consumed inside the same transaction.
	if _, err := repo.ScoreDailyAttempt(ctx, nonce, owner, "2099-01-01", 50); err == nil {
		t.Fatal("score for a missing daily challenge succeeded")
	}
	attempt, err := repo.DailyAttemptByNonce(ctx, nonce)
	if err != nil || attempt == nil {
		t.Fatalf("attempt lookup: %v %v", attempt, err)
	}
	if attempt.Consumed {
		t.Fatal("a failed score write still consumed the attempt")
	}

	scored, err := repo.ScoreDailyAttempt(ctx, nonce, owner, date, 70)
	if err != nil || !scored.Scored || !scored.Counted {
		t.Fatalf("retry scored=%+v err=%v", scored, err)
	}
	var score int
	if err := pool.QueryRow(ctx, `
select score from public.daily_challenge_scores
where profile_id = $1::uuid and challenge_date = $2::date`, owner, date).Scan(&score); err != nil || score != 70 {
		t.Fatalf("recorded score = %d, err %v", score, err)
	}
	if again, err := repo.ScoreDailyAttempt(ctx, nonce, owner, date, 90); err != nil || again.Scored {
		t.Fatalf("second score of one attempt: scored=%+v err=%v", again, err)
	}

	// A replay on a fresh ticket is graded and consumed, but the first
	// scored play stays the leaderboard score.
	replay := nonce + "-replay"
	if err := repo.StartDailyAttempt(ctx, owner, date, replay); err != nil {
		t.Fatal(err)
	}
	practice, err := repo.ScoreDailyAttempt(ctx, replay, owner, date, 100)
	if err != nil || !practice.Scored || practice.Counted || practice.Standing != 70 {
		t.Fatalf("replay result = %+v err=%v, want practice standing at 70", practice, err)
	}
	if standing, ok, err := repo.DailyScore(ctx, owner, date); err != nil || !ok || standing != 70 {
		t.Fatalf("leaderboard score after replay = %d (ok=%v, err=%v), want 70", standing, ok, err)
	}
}

// Accepting writes both directions of the friendship together.
//
// Integration test — skipped unless TEST_DATABASE_URL is set.
func TestAcceptFriendWritesBothRowsTogether(t *testing.T) {
	pool := gamesTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	me := gamesTestProfile(t, pool, "Friend accept addressee")
	requester := gamesTestProfile(t, pool, "Friend accept requester")
	if err := repo.AddFriend(ctx, requester, me, "pending"); err != nil {
		t.Fatal(err)
	}

	ok, err := repo.AcceptFriend(ctx, me, requester)
	if err != nil || !ok {
		t.Fatalf("accept ok=%v err=%v", ok, err)
	}
	var accepted int
	if err := pool.QueryRow(ctx, `
select count(*) from public.friends
where status = 'accepted'
  and ((profile_id = $1::uuid and friend_profile_id = $2::uuid)
    or (profile_id = $2::uuid and friend_profile_id = $1::uuid))`, me, requester).Scan(&accepted); err != nil {
		t.Fatal(err)
	}
	if accepted != 2 {
		t.Fatalf("accepted rows = %d, want both directions", accepted)
	}
	if again, err := repo.AcceptFriend(ctx, me, requester); err != nil || again {
		t.Fatalf("re-accept ok=%v err=%v", again, err)
	}
}

// Resetting Dojo progress removes the caller's dojo:<game> rows and nothing
// else: not their problem progress, not another learner's Dojo rows.
//
// Integration test — skipped unless TEST_DATABASE_URL is set.
func TestResetDojoProgressDeletesOnlyTheOwnersDojoRows(t *testing.T) {
	pool := gamesTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	owner := gamesTestProfile(t, pool, "Dojo reset owner")
	other := gamesTestProfile(t, pool, "Dojo reset bystander")
	for _, row := range []struct{ profile, problem string }{
		{owner, "dojo:sweep-line"},
		{owner, "dojo:heap"},
		{owner, "two-sum"},
		{other, "dojo:sweep-line"},
	} {
		if _, err := pool.Exec(ctx, `
insert into public.problem_progress (profile_id, problem_id, attempts, correct)
values ($1::uuid, $2, 3, 3)`, row.profile, row.problem); err != nil {
			t.Fatal(err)
		}
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(),
			`delete from public.problem_progress where profile_id = any($1::uuid[])`, []string{owner, other})
	})

	cleared, err := repo.ResetDojoProgress(ctx, owner)
	if err != nil {
		t.Fatal(err)
	}
	if cleared != 2 {
		t.Fatalf("cleared = %d, want 2", cleared)
	}
	left := map[string][]string{}
	rows, err := pool.Query(ctx, `
select profile_id::text, problem_id from public.problem_progress
where profile_id = any($1::uuid[]) order by problem_id`, []string{owner, other})
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var profileID, problemID string
		if err := rows.Scan(&profileID, &problemID); err != nil {
			t.Fatal(err)
		}
		left[profileID] = append(left[profileID], problemID)
	}
	if got := left[owner]; len(got) != 1 || got[0] != "two-sum" {
		t.Fatalf("owner rows = %v, want [two-sum]", got)
	}
	if got := left[other]; len(got) != 1 || got[0] != "dojo:sweep-line" {
		t.Fatalf("bystander rows = %v, want [dojo:sweep-line]", got)
	}
}
