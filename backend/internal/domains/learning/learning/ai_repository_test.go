//go:build integration

package learning

import (
	"context"
	"errors"
	"math"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestNormalizedLearningAILimitPreservesZeroAndBoundsInt4(t *testing.T) {
	for _, test := range []struct {
		name  string
		input int
		want  int
	}{
		{name: "zero entitlement", input: 0, want: 0},
		{name: "negative is denied", input: -1, want: 0},
		{name: "ordinary", input: 20, want: 20},
		{name: "int4 ceiling", input: math.MaxInt, want: math.MaxInt32},
	} {
		t.Run(test.name, func(t *testing.T) {
			if got := normalizedLearningAILimit(test.input); got != test.want {
				t.Fatalf("normalizedLearningAILimit(%d) = %d, want %d", test.input, got, test.want)
			}
		})
	}
}

func TestLearningAIQuotaAndHintProgressPersistAcrossRepositories(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('Learning AI safety test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID)
	}()

	at := time.Now().UTC()
	first := TestRepository(database.NewDB(pool))
	remaining, allowed, err := first.ReserveLearningAIRequest(ctx, LearningAIAuditRecord{
		RequestID: "request-1", OwnerID: ownerID, Mode: "socratic_hint",
		ItemID: "two-sum", HintLevel: 1, PolicyVersion: LearningAIPolicyVersion,
		CitationIDs: []string{"two-sum"}, RequestedAt: at,
	}, 1)
	if err != nil || !allowed || remaining != 0 {
		t.Fatalf("first reservation remaining=%d allowed=%v err=%v", remaining, allowed, err)
	}

	second := TestRepository(database.NewDB(pool))
	remaining, err = second.RemainingLearningAIQuota(ctx, ownerID, at, 1)
	if err != nil || remaining != 0 {
		t.Fatalf("persisted remaining=%d err=%v", remaining, err)
	}
	_, _, err = second.ReserveLearningAIRequest(ctx, LearningAIAuditRecord{
		RequestID: "request-1", OwnerID: ownerID, Mode: "socratic_hint",
		ItemID: "two-sum", HintLevel: 1, PolicyVersion: LearningAIPolicyVersion,
		CitationIDs: []string{"two-sum"}, RequestedAt: at,
	}, 1)
	if !errors.Is(err, ErrLearningAIRequestDuplicate) {
		t.Fatalf("duplicate persisted request error = %v", err)
	}
	remaining, allowed, err = second.ReserveLearningAIRequest(ctx, LearningAIAuditRecord{
		RequestID: "request-2", OwnerID: ownerID, Mode: "quiz_me",
		ItemID: "two-sum", PolicyVersion: LearningAIPolicyVersion,
		CitationIDs: []string{"two-sum"}, RequestedAt: at,
	}, 1)
	if err != nil || allowed || remaining != 0 {
		t.Fatalf("second reservation remaining=%d allowed=%v err=%v", remaining, allowed, err)
	}
	remaining, allowed, err = second.ReserveLearningAIRequest(ctx, LearningAIAuditRecord{
		RequestID: "zero-limit", OwnerID: ownerID, Mode: "quiz_me",
		ItemID: "two-sum", PolicyVersion: LearningAIPolicyVersion,
		CitationIDs: []string{"two-sum"}, RequestedAt: at,
	}, 0)
	if err != nil || allowed || remaining != 0 {
		t.Fatalf("zero-limit reservation remaining=%d allowed=%v err=%v", remaining, allowed, err)
	}

	guarded := LearningAIAuditRecord{
		RequestID: "metered-hint-1", OwnerID: ownerID, Mode: "socratic_hint",
		ItemID: "binary-search", HintLevel: 1, PolicyVersion: LearningAIPolicyVersion,
		CitationIDs: []string{"binary-search"}, RequestedAt: at,
	}
	if err := second.GuardLearningAIRequest(ctx, guarded); err != nil {
		t.Fatalf("guard accepted next hint: %v", err)
	}
	if err := second.GuardLearningAIRequest(ctx, guarded); !errors.Is(err, ErrLearningAIRequestDuplicate) {
		t.Fatalf("guard duplicate error = %v", err)
	}
	guarded.RequestID = "metered-hint-skipped"
	guarded.HintLevel = 3
	if err := second.GuardLearningAIRequest(ctx, guarded); !errors.Is(err, ErrLearningAIHintProgression) {
		t.Fatalf("guard skipped-hint error = %v", err)
	}
	var used int
	if err := pool.QueryRow(ctx, `
select request_count from public.learning_ai_daily_usage
where profile_id = $1 and usage_day = $2::date`, ownerID, at).Scan(&used); err != nil {
		t.Fatal(err)
	}
	if used != 1 {
		t.Fatalf("guard or zero quota changed daily usage to %d, want 1", used)
	}

	metered := LearningAIAuditRecord{
		RequestID: "metered-atomic", OwnerID: ownerID, Mode: "socratic_hint",
		ItemID: "merge-sort", HintLevel: 1, PolicyVersion: LearningAIPolicyVersion,
		CitationIDs: []string{"merge-sort"}, RequestedAt: at,
	}
	spendErr := errors.New("meter unavailable")
	if _, _, err := second.ReserveLearningAIMeteredRequest(ctx, metered, nil, func(context.Context) (int, bool, error) {
		return 0, false, spendErr
	}); !errors.Is(err, spendErr) {
		t.Fatalf("meter error = %v", err)
	}
	var auditCount, hintCount int
	if err := pool.QueryRow(ctx, `select count(*) from public.learning_ai_audit where profile_id = $1 and request_id = $2`, ownerID, metered.RequestID).Scan(&auditCount); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select count(*) from public.learning_ai_hint_progress where profile_id = $1 and item_id = $2`, ownerID, metered.ItemID).Scan(&hintCount); err != nil {
		t.Fatal(err)
	}
	if auditCount != 0 || hintCount != 0 {
		t.Fatalf("failed spend persisted audit=%d hint=%d", auditCount, hintCount)
	}
	if remaining, allowed, err := second.ReserveLearningAIMeteredRequest(ctx, metered, nil, func(context.Context) (int, bool, error) {
		return 4, true, nil
	}); err != nil || !allowed || remaining != 4 {
		t.Fatalf("meter retry remaining=%d allowed=%v err=%v", remaining, allowed, err)
	}
	var consumed bool
	if err := pool.QueryRow(ctx, `select quota_consumed from public.learning_ai_audit where profile_id = $1 and request_id = $2`, ownerID, metered.RequestID).Scan(&consumed); err != nil {
		t.Fatal(err)
	}
	if !consumed {
		t.Fatal("successful metered request was not marked consumed")
	}
	completedAt := at.Add(time.Second)
	completedMetered := metered
	completedMetered.Provider = "stub"
	completedMetered.Fallback = false
	completedMetered.CompletedAt = &completedAt
	if err := second.FinalizeLearningAISuccess(ctx, completedMetered); err != nil {
		t.Fatalf("finalize metered success: %v", err)
	}
	var provider string
	var highestHint int
	if err := pool.QueryRow(ctx, `
select provider from public.learning_ai_audit
where profile_id = $1 and request_id = $2`, ownerID, metered.RequestID).Scan(&provider); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
select highest_hint_level from public.learning_ai_hint_progress
where profile_id = $1 and item_id = $2`, ownerID, metered.ItemID).Scan(&highestHint); err != nil {
		t.Fatal(err)
	}
	if provider != "stub" || highestHint != 1 {
		t.Fatalf("finalized provider=%q highestHint=%d", provider, highestHint)
	}
	refundCalled := false
	if err := second.ReleaseLearningAIMeteredRequest(ctx, completedMetered, func(context.Context) error {
		refundCalled = true
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	if refundCalled {
		t.Fatal("completed metered request was refunded")
	}
	spendCalled := false
	if _, _, err := second.ReserveLearningAIMeteredRequest(ctx, metered, nil, func(context.Context) (int, bool, error) {
		spendCalled = true
		return 0, true, nil
	}); !errors.Is(err, ErrLearningAIRequestDuplicate) || spendCalled {
		t.Fatalf("duplicate err=%v spendCalled=%v", err, spendCalled)
	}

	denied := metered
	denied.RequestID = "metered-denied"
	denied.ItemID = "heap-sort"
	if _, allowed, err := second.ReserveLearningAIMeteredRequest(ctx, denied, nil, func(context.Context) (int, bool, error) {
		return 0, false, nil
	}); err != nil || allowed {
		t.Fatalf("denial allowed=%v err=%v", allowed, err)
	}
	if err := pool.QueryRow(ctx, `select count(*) from public.learning_ai_hint_progress where profile_id = $1 and item_id = $2`, ownerID, denied.ItemID).Scan(&hintCount); err != nil {
		t.Fatal(err)
	}
	if hintCount != 0 {
		t.Fatalf("denied spend advanced %d hint rows", hintCount)
	}
	deniedFallback := denied
	deniedFallback.Provider = "deterministic"
	deniedFallback.Fallback = true
	deniedFallback.FallbackReason = "quota_exceeded"
	deniedFallback.CompletedAt = &completedAt
	if err := second.RecordLearningAIAudit(ctx, deniedFallback); err != nil {
		t.Fatalf("record persisted quota fallback: %v", err)
	}
	if _, allowed, err := second.ReserveLearningAIMeteredRequest(ctx, denied, nil, func(context.Context) (int, bool, error) {
		return 2, true, nil
	}); err != nil || !allowed {
		t.Fatalf("denied same-id retry allowed=%v err=%v", allowed, err)
	}

	// A finish that fails after the meter charged must refund the unit.
	lost := metered
	lost.RequestID = "metered-lost-finish"
	lost.ItemID = "bucket-sort"
	lostRefunds := 0
	if _, _, err := second.ReserveLearningAIMeteredRequest(ctx, lost, func(context.Context) error {
		lostRefunds++
		return nil
	}, func(context.Context) (int, bool, error) {
		if _, err := pool.Exec(ctx, `delete from public.learning_ai_audit where profile_id = $1 and request_id = $2`,
			ownerID, lost.RequestID); err != nil {
			t.Fatal(err)
		}
		return 3, true, nil
	}); !errors.Is(err, ErrLearningAIRequestDuplicate) || lostRefunds != 1 {
		t.Fatalf("lost finish err=%v refunds=%d, want duplicate and one refund", err, lostRefunds)
	}

	// A fallback reusing an in-flight request id must not take over the
	// charged reservation; the original request still finalizes.
	inflight := metered
	inflight.RequestID = "metered-inflight"
	inflight.ItemID = "radix-sort"
	if _, allowed, err := second.ReserveLearningAIMeteredRequest(ctx, inflight, nil, func(context.Context) (int, bool, error) {
		return 3, true, nil
	}); err != nil || !allowed {
		t.Fatalf("inflight reserve allowed=%v err=%v", allowed, err)
	}
	optedOut := inflight
	optedOut.Provider = "deterministic"
	optedOut.Fallback = true
	optedOut.FallbackReason = "not_opted_in"
	optedOut.CompletedAt = &completedAt
	if err := second.RecordLearningAIAudit(ctx, optedOut); err != nil {
		t.Fatal(err)
	}
	inflightDone := inflight
	inflightDone.Provider = "stub"
	inflightDone.Fallback = false
	inflightDone.CompletedAt = &completedAt
	if err := second.FinalizeLearningAISuccess(ctx, inflightDone); err != nil {
		t.Fatalf("fallback overwrote the in-flight reservation: %v", err)
	}

	rollback := LearningAIAuditRecord{
		RequestID: "atomic-rollback", OwnerID: ownerID, Mode: "socratic_hint",
		ItemID: "quick-sort", HintLevel: 1, PolicyVersion: LearningAIPolicyVersion,
		CitationIDs: []string{"quick-sort"}, RequestedAt: at,
	}
	if err := second.GuardLearningAIRequest(ctx, rollback); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
update public.learning_ai_audit
set provider = 'already-complete', fallback = false, fallback_reason = null,
    completed_at = $3
where profile_id = $1 and request_id = $2`, ownerID, rollback.RequestID, completedAt); err != nil {
		t.Fatal(err)
	}
	rollback.Provider = "stub"
	rollback.Fallback = false
	rollback.CompletedAt = &completedAt
	if err := second.FinalizeLearningAISuccess(ctx, rollback); !errors.Is(err, ErrLearningAIRequestDuplicate) {
		t.Fatalf("conflicting finalization error = %v", err)
	}
	if err := pool.QueryRow(ctx, `
select count(*) from public.learning_ai_hint_progress
where profile_id = $1 and item_id = $2`, ownerID, rollback.ItemID).Scan(&hintCount); err != nil {
		t.Fatal(err)
	}
	if hintCount != 0 {
		t.Fatalf("conflicting audit advanced %d hint rows", hintCount)
	}
	if err := second.ReleaseLearningAIReservation(ctx, rollback); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
select count(*) from public.learning_ai_audit
where profile_id = $1 and request_id = $2`, ownerID, rollback.RequestID).Scan(&auditCount); err != nil {
		t.Fatal(err)
	}
	if auditCount != 1 {
		t.Fatalf("completed conflicting audit count=%d, want 1", auditCount)
	}
	if _, err := pool.Exec(ctx, `
delete from public.learning_ai_audit
where profile_id = $1 and request_id = $2`, ownerID, rollback.RequestID); err != nil {
		t.Fatal(err)
	}

	retryable := rollback
	retryable.RequestID = "atomic-retryable"
	retryable.ItemID = "radix-sort"
	if err := second.GuardLearningAIRequest(ctx, retryable); err != nil {
		t.Fatal(err)
	}
	retryable.Provider = strings.Repeat("p", 101)
	if err := second.FinalizeLearningAISuccess(ctx, retryable); err == nil {
		t.Fatal("expected provider constraint failure")
	}
	if err := second.ReleaseLearningAIReservation(ctx, retryable); err != nil {
		t.Fatal(err)
	}
	retryable.Provider = "stub"
	if err := second.GuardLearningAIRequest(ctx, retryable); err != nil {
		t.Fatalf("guard retry after failed finalization: %v", err)
	}
	if err := second.ReleaseLearningAIReservation(ctx, retryable); err != nil {
		t.Fatal(err)
	}

	_, _, err = second.ReserveLearningAIRequest(ctx, LearningAIAuditRecord{
		RequestID: "request-3", OwnerID: ownerID, Mode: "socratic_hint",
		ItemID: "two-sum", HintLevel: 3, PolicyVersion: LearningAIPolicyVersion,
		CitationIDs: []string{"two-sum"}, RequestedAt: at,
	}, 1)
	if !errors.Is(err, ErrLearningAIHintProgression) {
		t.Fatalf("skipped persisted hint error = %v", err)
	}
}
