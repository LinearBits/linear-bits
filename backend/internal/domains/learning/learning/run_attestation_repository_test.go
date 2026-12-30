//go:build integration

package learning

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"os"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestRunChallengeRepositoryAtomicConsumeAndConcurrency(t *testing.T) {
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
values ('runner challenge atomic test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := eraseLearningTestAccount(context.Background(), pool, ownerID); err != nil {
			t.Errorf("erase learning test account: %v", err)
		}
	})
	for _, label := range []string{"streak-keep", "post-consume"} {
		d := sha256.Sum256([]byte(label))
		_, _ = pool.Exec(ctx, `delete from learn.learning_run_challenges where nonce_hash = $1`, d[:])
	}
	for i := range maxPendingChallenges {
		d := sha256.Sum256([]byte(fmt.Sprintf("pending-%d", i)))
		_, _ = pool.Exec(ctx, `delete from learn.learning_run_challenges where nonce_hash = $1`, d[:])
	}

	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC().Truncate(time.Millisecond)
	makeChallenge := func(label, problem string) runChallengeRecord {
		digest := sha256.Sum256([]byte(label))
		return runChallengeRecord{
			NonceHash: digest[:], ProfileID: ownerID, ProblemID: problem,
			ContentVersion: "content-v3", PolicyVersion: runPolicyV2, Language: "go",
			IssuedAt: now, ExpiresAt: now.Add(runChallengeTTL),
		}
	}
	for i := range maxPendingChallenges {
		if _, err := repo.CreateRunChallenge(ctx, makeChallenge(fmt.Sprintf("pending-%d", i), fmt.Sprintf("problem-%d", i)), maxPendingChallenges); err != nil {
			t.Fatalf("create pending %d: %v", i, err)
		}
	}
	if _, err := repo.CreateRunChallenge(ctx, makeChallenge("over-capacity", "over-capacity"), maxPendingChallenges); !errors.Is(err, ErrRunChallengeCapacity) {
		t.Fatalf("capacity error=%v", err)
	}
	// A retry of a stored nonce, even at capacity, is answered with the stored
	// row's times, never the retry's own; the nonce for another problem is refused.
	retry := makeChallenge("pending-0", "problem-0")
	retry.IssuedAt, retry.ExpiresAt = now.Add(7*time.Second), now.Add(7*time.Second+runChallengeTTL)
	if got, err := repo.CreateRunChallenge(ctx, retry, maxPendingChallenges); err != nil ||
		!got.IssuedAt.Equal(now) || !got.ExpiresAt.Equal(now.Add(runChallengeTTL)) {
		t.Fatalf("retry got issued=%s expires=%s err=%v, want the stored times", got.IssuedAt, got.ExpiresAt, err)
	}
	if _, err := repo.CreateRunChallenge(ctx, makeChallenge("pending-0", "problem-other"), maxPendingChallenges); !errors.Is(err, ErrRunChallengeMismatch) {
		t.Fatalf("nonce reused for another problem err=%v, want ErrRunChallengeMismatch", err)
	}

	challenge := makeChallenge("pending-0", "problem-0")
	tokenHash := sha256.Sum256([]byte("accepted-result"))
	sourceHash := sha256.Sum256([]byte("package main"))
	accepted := acceptedRunResult{
		NonceHash: challenge.NonceHash, ProfileID: ownerID, ProblemID: challenge.ProblemID,
		ContentVersion: challenge.ContentVersion, PolicyVersion: challenge.PolicyVersion,
		Language: challenge.Language, ResultJTI: "result-shared",
		ResultTokenHash: tokenHash[:], SourceHash: sourceHash[:],
		ResultIssuedAt: now.Add(time.Second), ResultExpiresAt: now.Add(time.Minute),
		ConsumedAt: now.Add(2 * time.Second),
	}
	var first atomic.Int32
	var replay atomic.Int32
	var failed atomic.Int32
	var wg sync.WaitGroup
	for range 20 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			replayed, err := repo.ConsumeRunChallenge(ctx, accepted)
			if err != nil {
				failed.Add(1)
				return
			}
			if replayed {
				replay.Add(1)
			} else {
				first.Add(1)
			}
		}()
	}
	wg.Wait()
	if first.Load() != 1 || replay.Load() != 19 || failed.Load() != 0 {
		t.Fatalf("first=%d replay=%d failed=%d", first.Load(), replay.Load(), failed.Load())
	}
	var runPassed bool
	var version string
	if err := pool.QueryRow(ctx, `
select run_passed, run_passed_version
from learn.problem_progress
where profile_id = $1 and problem_id = $2`, ownerID, challenge.ProblemID).Scan(&runPassed, &version); err != nil {
		t.Fatal(err)
	}
	if !runPassed || version != challenge.ContentVersion {
		t.Fatalf("run evidence passed=%v version=%q", runPassed, version)
	}

	// A verified pass must not reset the learner's running streak.
	streakChallenge := makeChallenge("streak-keep", "problem-streak")
	if _, err := repo.CreateRunChallenge(ctx, streakChallenge, maxPendingChallenges); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.problem_progress
  (profile_id, problem_id, attempts, correct, streak, best_streak, last_attempt_at, updated_at)
values ($1, $2, 6, 5, 5, 5, $3, now())`, ownerID, streakChallenge.ProblemID, now.Add(-time.Hour)); err != nil {
		t.Fatal(err)
	}
	streakToken := sha256.Sum256([]byte("streak-result"))
	streakResult := accepted
	streakResult.NonceHash = streakChallenge.NonceHash
	streakResult.ProblemID = streakChallenge.ProblemID
	streakResult.ResultJTI = "result-streak"
	streakResult.ResultTokenHash = streakToken[:]
	if _, err := repo.ConsumeRunChallenge(ctx, streakResult); err != nil {
		t.Fatal(err)
	}
	var streak, bestStreak int
	if err := pool.QueryRow(ctx, `
select streak, best_streak from learn.problem_progress
where profile_id = $1 and problem_id = $2`, ownerID, streakChallenge.ProblemID).Scan(&streak, &bestStreak); err != nil {
		t.Fatal(err)
	}
	if streak != 5 || bestStreak != 5 {
		t.Fatalf("verified pass left streak=%d best=%d, want 5/5", streak, bestStreak)
	}
	conflicting := accepted
	conflicting.ResultJTI = "different-result"
	otherToken := sha256.Sum256([]byte("different-result"))
	conflicting.ResultTokenHash = otherToken[:]
	if _, err := repo.ConsumeRunChallenge(ctx, conflicting); !errors.Is(err, ErrRunChallengeConsumed) {
		t.Fatalf("conflicting replay error=%v", err)
	}

	// A result-jti collision is a judge bug or cross-challenge replay. The unique
	// constraint must roll back the progress latch in the same transaction.
	second := makeChallenge("post-consume", "problem-atomic-rollback")
	if _, err := repo.CreateRunChallenge(ctx, second, maxPendingChallenges); err != nil {
		t.Fatal(err)
	}
	bad := accepted
	bad.NonceHash = second.NonceHash
	bad.ProblemID = second.ProblemID
	bad.ResultTokenHash = otherToken[:]
	if _, err := repo.ConsumeRunChallenge(ctx, bad); err == nil {
		t.Fatal("duplicate result jti was accepted")
	}
	var progressCount int
	if err := pool.QueryRow(ctx, `
select count(*) from learn.problem_progress
where profile_id = $1 and problem_id = $2`, ownerID, second.ProblemID).Scan(&progressCount); err != nil {
		t.Fatal(err)
	}
	if progressCount != 0 {
		t.Fatal("failed challenge consumption committed progress")
	}
	var consumed bool
	if err := pool.QueryRow(ctx, `
select consumed_at is not null from learn.learning_run_challenges
where nonce_hash = $1`, second.NonceHash).Scan(&consumed); err != nil {
		t.Fatal(err)
	}
	if consumed {
		t.Fatal("failed challenge consumption committed nonce")
	}
}
