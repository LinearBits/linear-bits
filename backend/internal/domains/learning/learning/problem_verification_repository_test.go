package learning

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestProblemVerificationRepositoryKeepsReviewerAndAudits(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Problem verification reviewer")
	repo := TestRepository(database.NewDB(pool))
	itemID := fmt.Sprintf("problem-verification-%d", time.Now().UnixNano())
	audit := memoryRoomOverrideTestAudit(actorID, "reviewer@linearbits.com")
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.problem_verifications where item_id = $1`, itemID)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where resource = 'problem_verifications' and record_id = $1`, itemID)
	})
	yes, no := true, false

	fresh, err := repo.ProblemVerification(ctx, itemID)
	if err != nil || fresh.Verified || fresh.Version != 0 {
		t.Fatalf("unreviewed record=%+v err=%v", fresh, err)
	}
	if _, err := repo.SaveProblemVerification(ctx, itemID, problemVerificationRequest{Verified: &yes, ExpectedVersion: 1}, audit); !errors.Is(err, errProblemVerificationConflict) {
		t.Fatalf("first write with a guessed version: err=%v", err)
	}

	verified, err := repo.SaveProblemVerification(ctx, itemID, problemVerificationRequest{
		Verified: &yes, Note: "statement and tests checked", ExpectedVersion: 0,
	}, audit)
	if err != nil {
		t.Fatal(err)
	}
	if !verified.Verified || verified.Version != 1 || verified.VerifiedAt == nil ||
		verified.VerifiedBy == nil || *verified.VerifiedBy != "reviewer@linearbits.com" {
		t.Fatalf("verified record=%+v", verified)
	}
	mirror, err := repo.ListVerifiedProblems(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if !containsVerifiedProblem(mirror, itemID) {
		t.Fatalf("public mirror misses %s", itemID)
	}

	if _, err := repo.SaveProblemVerification(ctx, itemID, problemVerificationRequest{Verified: &no, ExpectedVersion: 0}, audit); !errors.Is(err, errProblemVerificationConflict) {
		t.Fatalf("stale unverify: err=%v", err)
	}
	cleared, err := repo.SaveProblemVerification(ctx, itemID, problemVerificationRequest{
		Verified: &no, Note: "tests disagree with the statement", ExpectedVersion: 1,
	}, audit)
	if err != nil {
		t.Fatal(err)
	}
	// The last review stays on record after the mark comes off.
	if cleared.Verified || cleared.Version != 2 || cleared.VerifiedAt == nil || *cleared.VerifiedAt != *verified.VerifiedAt ||
		cleared.VerifiedBy == nil || *cleared.VerifiedBy != "reviewer@linearbits.com" {
		t.Fatalf("cleared record=%+v, verified=%+v", cleared, verified)
	}
	mirror, err = repo.ListVerifiedProblems(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if containsVerifiedProblem(mirror, itemID) {
		t.Fatalf("public mirror still lists %s after unverify", itemID)
	}

	var verifies, unverifies int
	if err := pool.QueryRow(ctx, `
select count(*) filter (where action = 'verify'), count(*) filter (where action = 'unverify')
from platform.audit_logs
where resource = 'problem_verifications' and record_id = $1`, itemID).Scan(&verifies, &unverifies); err != nil {
		t.Fatal(err)
	}
	if verifies != 1 || unverifies != 1 {
		t.Fatalf("audit verify=%d unverify=%d", verifies, unverifies)
	}
	// Erasure scrubs the actor columns, so the snapshots must not carry the address too.
	var leaked int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where resource = 'problem_verifications' and record_id = $1
  and (before_json::text like '%reviewer@linearbits.com%' or after_json::text like '%reviewer@linearbits.com%')`,
		itemID).Scan(&leaked); err != nil {
		t.Fatal(err)
	}
	if leaked != 0 {
		t.Fatalf("%d audit snapshot(s) still carry the reviewer's address", leaked)
	}
}

func containsVerifiedProblem(rows []publicProblemVerification, itemID string) bool {
	for _, row := range rows {
		if row.ItemID == itemID {
			return true
		}
	}
	return false
}
