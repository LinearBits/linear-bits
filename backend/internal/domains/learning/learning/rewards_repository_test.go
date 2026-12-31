package learning

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestRewardAwardsLockProfileBeforeLedgerAndSurviveConcurrentRecompute(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	observerPool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(observerPool.Close)
	if err := database.Migrate(ctx, observerPool); err != nil {
		t.Fatal(err)
	}

	probeConfig, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	probeConfig.MaxConns = 1
	probePool, err := pgxpool.NewWithConfig(ctx, probeConfig)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(probePool.Close)

	var ownerID string
	if err := observerPool.QueryRow(ctx, `
insert into identity.users (display_name, is_anonymous)
values ('Reward concurrency test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = observerPool.Exec(context.Background(), `delete from learn.learner_profiles where user_id = $1`, ownerID)
		_, _ = observerPool.Exec(context.Background(), `delete from identity.users where id = $1`, ownerID)
	})

	probeRepository := TestRepository(database.NewDB(probePool))
	assertProfileFirst := func(
		label string,
		award func(context.Context) error,
	) {
		t.Helper()
		var backendPID int
		if err := probePool.QueryRow(ctx, `select pg_backend_pid()`).Scan(&backendPID); err != nil {
			t.Fatal(err)
		}
		control, err := observerPool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := control.Exec(ctx, `select 1 from identity.users where id = $1 for update`, ownerID); err != nil {
			_ = control.Rollback(context.Background())
			t.Fatal(err)
		}

		result := make(chan error, 1)
		go func() { result <- award(ctx) }()
		var premature error
		profileTableLocked := false
		ledgerWriteLocked := false
		completed := false
		blocked := false
		deadline := time.Now().Add(5 * time.Second)
		for time.Now().Before(deadline) {
			select {
			case premature = <-result:
				completed = true
				deadline = time.Time{}
			default:
				var waitingOnLock bool
				// One snapshot of the lock table: every reference to pg_locks reads it
				// afresh, so three separate subqueries could see the profile lock
				// before it was taken and the wait after, and report a wrong order.
				err := control.QueryRow(ctx, `
with held as materialized (
  select relation, mode, granted from pg_locks where pid = $1
)
select exists(
         select 1 from held
         where relation = 'identity.users'::regclass
           and mode = 'RowShareLock' and granted
       ),
       exists(
         select 1 from held
         where relation = 'learn.learning_xp_events'::regclass
           and mode = 'RowExclusiveLock' and granted
       ),
       exists(select 1 from held where not granted)`, backendPID).Scan(
					&profileTableLocked, &ledgerWriteLocked, &waitingOnLock,
				)
				if err != nil {
					_ = control.Rollback(context.Background())
					t.Fatal(err)
				}
				if waitingOnLock {
					blocked = true
					deadline = time.Time{}
				} else {
					time.Sleep(10 * time.Millisecond)
				}
			}
		}
		if err := control.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		if !completed {
			select {
			case err := <-result:
				premature = err
			case <-ctx.Done():
				t.Fatal(ctx.Err())
			}
		}
		if premature != nil {
			t.Fatalf("%s award failed: %v", label, premature)
		}
		if !blocked {
			t.Fatalf("%s award did not wait on the held profile row", label)
		}
		if !profileTableLocked || ledgerWriteLocked {
			t.Fatalf(
				"%s lock order was profile-table=%t ledger-write=%t; want true, false",
				label, profileTableLocked, ledgerWriteLocked,
			)
		}
	}

	probeDay := time.Now().UTC().AddDate(0, 0, -2)
	assertProfileFirst("single", func(ctx context.Context) error {
		_, err := probeRepository.AwardXP(ctx, ownerID, probeDay, "lock-order-single", 1)
		return err
	})
	batchDay := probeDay.AddDate(0, 0, -1)
	assertProfileFirst("batch", func(ctx context.Context) error {
		_, err := probeRepository.AwardDayXP(
			ctx, ownerID, batchDay, map[string]int{"lock-order-batch": 1},
		)
		return err
	})
	if _, err := observerPool.Exec(
		ctx, `delete from learn.learning_xp_events where profile_id = $1`, ownerID,
	); err != nil {
		t.Fatal(err)
	}
	if _, err := observerPool.Exec(ctx, `update learn.learner_profiles set xp = 0 where user_id = $1`, ownerID); err != nil {
		t.Fatal(err)
	}

	concurrentConfig, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	concurrentConfig.MaxConns = 16
	concurrentPool, err := pgxpool.NewWithConfig(ctx, concurrentConfig)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(concurrentPool.Close)
	concurrentRepository := TestRepository(database.NewDB(concurrentPool))
	day := time.Now().UTC().AddDate(0, 0, -7)
	allSources := map[string]int{
		"problem_solved":    20,
		"daily_challenge":   25,
		"review_session":    10,
		"lesson_read":       5,
		"checkpoint_passed": 15,
	}
	start := make(chan struct{})
	type outcome struct {
		awarded int
		err     error
	}
	results := make(chan outcome, 24)
	for index := range 24 {
		go func() {
			<-start
			if index%3 == 0 {
				awarded, err := concurrentRepository.AwardXP(
					ctx, ownerID, day, "problem_solved", allSources["problem_solved"],
				)
				results <- outcome{awarded: awarded, err: err}
				return
			}
			sources := allSources
			if index%3 == 1 {
				sources = map[string]int{"problem_solved": allSources["problem_solved"]}
			}
			awarded, err := concurrentRepository.AwardDayXP(ctx, ownerID, day, sources)
			results <- outcome{awarded: awarded, err: err}
		}()
	}
	close(start)

	totalAwarded := 0
	for range 24 {
		result := <-results
		if result.err != nil {
			t.Fatalf("concurrent reward award failed: %v", result.err)
		}
		totalAwarded += result.awarded
	}
	if totalAwarded != 75 {
		t.Fatalf("concurrent callers reported %d XP awarded, want 75", totalAwarded)
	}
	var profileXP, ledgerRows, ledgerXP int
	if err := observerPool.QueryRow(ctx, `
select p.xp,
       count(e.*)::int,
       coalesce(sum(e.amount), 0)::int
from learn.learner_profiles p
left join learn.learning_xp_events e
  on e.profile_id = p.user_id and e.earned_on = $2
where p.user_id = $1
group by p.xp`, ownerID, pgDate(utcDay(day))).Scan(&profileXP, &ledgerRows, &ledgerXP); err != nil {
		t.Fatal(err)
	}
	if profileXP != 75 || ledgerRows != 5 || ledgerXP != 75 {
		t.Fatalf("profile XP=%d ledger rows=%d ledger XP=%d; want 75, 5, 75", profileXP, ledgerRows, ledgerXP)
	}
}

// rewardEvidenceTestOwner migrates TEST_DATABASE_URL and returns a repository
// and a fresh signed-in profile that is deleted after the test.
func rewardEvidenceTestOwner(t *testing.T) (*Repository, *pgxpool.Pool, string) {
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
	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, is_anonymous)
values ('Reward evidence test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1`, ownerID)
	})
	return TestRepository(database.NewDB(pool)), pool, ownerID
}

// A timed mock is graded from run passes the learner may have made before it
// started, so its result earns none of the checkpoint rewards: no
// checkpoint_passed XP, no study day and no Night Owl.
func TestRewardEvidenceIgnoresTimedMockResults(t *testing.T) {
	repo, pool, ownerID := rewardEvidenceTestOwner(t)
	ctx := context.Background()
	now := time.Now().UTC()
	if _, err := pool.Exec(ctx, `
insert into learn.assessment_results (profile_id, checkpoint_id, best_pct, attempts, passed_at, updated_at)
values ($1::uuid, 'mock:' || gen_random_uuid()::text, 100, 1, $2, $2)`,
		ownerID, utcDay(now).Add(time.Hour)); err != nil {
		t.Fatal(err)
	}

	evidence, err := repo.RewardEvidence(ctx, ownerID, now)
	if err != nil {
		t.Fatal(err)
	}
	if len(evidence.TodaySources) != 0 || evidence.StudyDayStreak != 0 || evidence.LateNightUTC {
		t.Fatalf("a mock result earned rewards: today=%v study-day streak=%d night owl=%t",
			evidence.TodaySources, evidence.StudyDayStreak, evidence.LateNightUTC)
	}
}

// problem_progress.run_passed_at is a latch a re-pass moves forward. A learner
// who passed on each of the last three days and re-passed today kept only
// today, so the study-day streak fell from 4 to 1. The streak now reads the
// server's activity days, which every verified run records, so the earlier
// days stay.
func TestRewardEvidenceStudyDaysSurviveARepass(t *testing.T) {
	repo, pool, ownerID := rewardEvidenceTestOwner(t)
	ctx := context.Background()
	now := time.Now().UTC()
	if _, err := pool.Exec(ctx, `
insert into learn.problem_progress
  (profile_id, problem_id, run_passed, run_passed_version, run_passed_at)
values ($1::uuid, 'two-sum', true, '1', $2)`,
		ownerID, now); err != nil {
		t.Fatal(err)
	}
	for daysAgo := range 4 {
		if err := repo.RecordActivityDay(ctx, ownerID, ActivityRun, now.AddDate(0, 0, -daysAgo)); err != nil {
			t.Fatal(err)
		}
	}

	evidence, err := repo.RewardEvidence(ctx, ownerID, now)
	if err != nil {
		t.Fatal(err)
	}
	if evidence.StudyDayStreak != 4 || evidence.BestStudyDayStreak != 4 {
		t.Fatalf("study-day streak=%d best=%d, want 4 and 4",
			evidence.StudyDayStreak, evidence.BestStudyDayStreak)
	}
}

func TestMasteredTopicsExcludesAssistedRunsAndRewardCountersQueryDedupsScheduler(t *testing.T) {
	topics := []RewardTopicProblemsMeta{{
		Items: []RewardTopicProblemMeta{{ItemID: "two-sum", ProblemKey: "two-sum", ContentVersion: "v1"}},
	}}
	if got := masteredTopics([]runEvidence{{problemID: "two-sum", version: "v1", passed: true, assisted: true}}, topics); got != 0 {
		t.Fatalf("assisted run mastered topic: got %d, want 0", got)
	}
	if got := masteredTopics([]runEvidence{{problemID: "two-sum", version: "v1", passed: true, assisted: false}}, topics); got != 1 {
		t.Fatalf("unassisted run should master topic: got %d, want 1", got)
	}
	if strings.Contains(rewardCountersQuery, "limit 2000") {
		t.Fatal("rewardCountersQuery must not truncate trusted_attempts with limit 2000")
	}
	if !strings.Contains(rewardCountersQuery, "select distinct a.problem_id, (a.created_at at time zone 'utc')::date\n          from trusted_attempts a\n          where not a.detail ? 'fsrsGrade'") {
		t.Fatal("rewardCountersQuery must deduplicate scheduler rows per (problem_id, utc_date)")
	}
}
