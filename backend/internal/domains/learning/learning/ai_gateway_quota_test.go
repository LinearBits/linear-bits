package learning

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"
)

type cancelingLearningAIProvider struct {
	cancel context.CancelFunc
	text   string
}

func (p *cancelingLearningAIProvider) Generate(
	context.Context,
	LearningAIProviderRequest,
) (LearningAIProviderResult, error) {
	p.cancel()
	return LearningAIProviderResult{Text: p.text, Provider: "canceling-stub"}, nil
}

type finalizeContextSafetyStore struct {
	releaseCalls int
	commitCalls  int
	recordCalls  int
	commitErr    error
	recordErr    error
	reserved     bool
}

func (*finalizeContextSafetyStore) RemainingLearningAIQuota(
	ctx context.Context,
	_ string,
	_ time.Time,
	_ int,
) (int, error) {
	return 7, ctx.Err()
}

func (s *finalizeContextSafetyStore) ReserveLearningAIRequest(
	ctx context.Context,
	_ LearningAIAuditRecord,
	_ int,
) (int, bool, error) {
	if s.reserved {
		return 0, false, ErrLearningAIRequestDuplicate
	}
	s.reserved = true
	return 6, true, ctx.Err()
}

func (s *finalizeContextSafetyStore) RecordLearningAIAudit(
	ctx context.Context,
	_ LearningAIAuditRecord,
) error {
	s.recordCalls++
	if s.recordErr != nil {
		return s.recordErr
	}
	return ctx.Err()
}

func (s *finalizeContextSafetyStore) ReleaseLearningAIReservation(
	ctx context.Context,
	_ LearningAIAuditRecord,
) error {
	s.releaseCalls++
	s.reserved = false
	return ctx.Err()
}

func (s *finalizeContextSafetyStore) CommitLearningAIHints(
	ctx context.Context,
	_ LearningAIAuditRecord,
) error {
	s.commitCalls++
	if s.commitErr != nil {
		return s.commitErr
	}
	return ctx.Err()
}

type atomicFinalizeSafetyStore struct {
	*finalizeContextSafetyStore
	finalizeCalls int
	finalizeErr   error
}

func (s *atomicFinalizeSafetyStore) FinalizeLearningAISuccess(
	ctx context.Context,
	record LearningAIAuditRecord,
) error {
	s.finalizeCalls++
	if s.finalizeErr != nil {
		return s.finalizeErr
	}
	s.recordCalls++
	if record.Mode == "socratic_hint" {
		s.commitCalls++
	}
	return ctx.Err()
}

func quotaTestRequest(ownerID, requestID string) LearningAIRequest {
	return LearningAIRequest{
		RequestID: requestID,
		OwnerID:   ownerID,
		OptIn:     true,
		Mode:      "quiz_me",
		ItemID:    "two-sum",
		Grounding: []LearningAICitation{{ID: "lesson-1", Title: "Two Sum"}},
	}
}

func TestLearningAIFinalizationSurvivesRequestCancellation(t *testing.T) {
	tests := []struct {
		name         string
		text         string
		wantFallback bool
		wantReleases int
		wantCommits  int
	}{
		{
			name: "provider success", text: "Trace the smallest example first.",
			wantCommits: 1,
		},
		{
			name: "withheld response", text: "Here is the full solution:\n```go\nfunc solve() {}\n```",
			wantFallback: true, wantReleases: 1,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			ctx, cancel := context.WithCancel(context.Background())
			store := &finalizeContextSafetyStore{}
			gateway := NewSafeLearningAIGateway(
				&cancelingLearningAIProvider{cancel: cancel, text: tc.text}, 20,
			)
			gateway.SetSafetyStore(store)
			request := quotaTestRequest("owner-finalize", "request-finalize")
			request.Mode = "socratic_hint"
			request.HintLevel = 1

			response, err := gateway.Generate(ctx, request)
			if err != nil {
				t.Fatal(err)
			}
			if response.Fallback != tc.wantFallback || store.releaseCalls != tc.wantReleases ||
				store.commitCalls != tc.wantCommits || store.recordCalls != 1 {
				t.Fatalf("response=%+v release=%d commit=%d record=%d",
					response, store.releaseCalls, store.commitCalls, store.recordCalls)
			}
		})
	}
}

func TestLearningAIAtomicFinalizeFailureReleasesReservationForRetry(t *testing.T) {
	base := &finalizeContextSafetyStore{}
	store := &atomicFinalizeSafetyStore{
		finalizeContextSafetyStore: base,
		finalizeErr:                errors.New("finalize unavailable"),
	}
	gateway := NewSafeLearningAIGateway(&learningAIProviderStub{text: "What is the first pointer?"}, 1)
	gateway.SetSafetyStore(store)
	req := quotaTestRequest("owner-atomic", "hint-atomic-1")
	req.Mode = "socratic_hint"
	req.HintLevel = 1

	if _, err := gateway.Generate(context.Background(), req); err == nil {
		t.Fatal("expected atomic finalize failure")
	}
	if store.releaseCalls != 1 || store.commitCalls != 0 || store.recordCalls != 0 || store.reserved {
		t.Fatalf("release=%d commit=%d record=%d reserved=%v",
			store.releaseCalls, store.commitCalls, store.recordCalls, store.reserved)
	}

	store.finalizeErr = nil
	response, err := gateway.Generate(context.Background(), req)
	if err != nil || response.Fallback {
		t.Fatalf("retry after atomic finalize failure = %+v, %v", response, err)
	}
	if store.finalizeCalls != 2 || store.commitCalls != 1 || store.recordCalls != 1 {
		t.Fatalf("finalize=%d commit=%d record=%d",
			store.finalizeCalls, store.commitCalls, store.recordCalls)
	}
}

func TestLearningAIInMemoryQuotaUsesTheCurrentOwnersLimit(t *testing.T) {
	gateway := NewSafeLearningAIGateway(&learningAIProviderStub{}, 20)
	limits := map[string]int{"owner-a": 1, "owner-b": 3}
	gateway.SetLimitResolver(func(_ context.Context, req LearningAIRequest) (int, error) {
		return limits[req.OwnerID], nil
	})

	if response, err := gateway.Generate(context.Background(), quotaTestRequest("owner-a", "a-1")); err != nil || response.QuotaRemaining != 0 {
		t.Fatalf("owner-a first request = %+v, %v", response, err)
	}
	if response, err := gateway.Generate(context.Background(), quotaTestRequest("owner-b", "b-1")); err != nil || response.QuotaRemaining != 2 {
		t.Fatalf("owner-b first request = %+v, %v", response, err)
	}

	optedOut := quotaTestRequest("owner-a", "a-opt-out")
	optedOut.OptIn = false
	response, err := gateway.Generate(context.Background(), optedOut)
	if err != nil {
		t.Fatal(err)
	}
	if response.QuotaRemaining != 0 {
		t.Fatalf("owner-a quota inherited owner-b's limit: %+v", response)
	}
}

func TestLearningAIInMemoryQuotaHonorsZeroAndResolverErrors(t *testing.T) {
	provider := &learningAIProviderStub{}
	gateway := NewSafeLearningAIGateway(provider, 20)
	gateway.SetLimitResolver(func(context.Context, LearningAIRequest) (int, error) { return 0, nil })

	response, err := gateway.Generate(context.Background(), quotaTestRequest("owner-0", "request-1"))
	if err != nil {
		t.Fatal(err)
	}
	if !response.Fallback || response.FallbackReason != "quota_exceeded" || provider.calls != 0 {
		t.Fatalf("zero quota reached provider: response=%+v calls=%d", response, provider.calls)
	}

	gateway = NewSafeLearningAIGateway(provider, 20)
	gateway.SetLimitResolver(func(context.Context, LearningAIRequest) (int, error) {
		return 0, ErrAIQuotaUnavailable
	})
	request := quotaTestRequest("owner-error", "request-2")
	request.OptIn = false
	if _, err := gateway.Generate(context.Background(), request); !errors.Is(err, ErrAIQuotaUnavailable) {
		t.Fatalf("resolver error was hidden by the default limit: %v", err)
	}
}

func TestLearningAIFallbackReadsMeterBalance(t *testing.T) {
	gateway := NewSafeLearningAIGateway(&learningAIProviderStub{}, 20)
	gateway.SetLimitResolver(func(context.Context, LearningAIRequest) (int, error) { return 20, nil })
	gateway.SetMeterRemaining(func(context.Context, LearningAIRequest) (int, error) { return 7, nil })

	request := quotaTestRequest("owner-metered", "request-1")
	request.OptIn = false
	response, err := gateway.Generate(context.Background(), request)
	if err != nil {
		t.Fatal(err)
	}
	if response.QuotaRemaining != 7 {
		t.Fatalf("fallback reported configured limit instead of meter balance: %+v", response)
	}
}

func TestClearingEntitlementEngineClearsGatewayHooks(t *testing.T) {
	handler := NewHandler(nil, nil)
	handler.aiGateway.SetLimitResolver(func(context.Context, LearningAIRequest) (int, error) { return 1, nil })
	handler.aiGateway.SetMeterSpender(func(context.Context, string, string, int) (int, bool, error) {
		return 0, false, nil
	})
	handler.aiGateway.SetMeterRefunder(func(context.Context, string, string) error { return nil })
	handler.aiGateway.SetMeterRemaining(func(context.Context, LearningAIRequest) (int, error) { return 0, nil })

	handler.SetEntitlementEngine(nil)
	if handler.aiGateway.limitResolver != nil ||
		handler.aiGateway.meterSpender != nil ||
		handler.aiGateway.meterRefunder != nil ||
		handler.aiGateway.meterRemaining != nil {
		t.Fatal("clearing the entitlement engine left stale gateway hooks")
	}
}

func TestLearningAIUnlimitedStillEnforcesRequestAndHintGuards(t *testing.T) {
	provider := &learningAIProviderStub{}
	gateway := NewSafeLearningAIGateway(provider, 20)
	gateway.SetLimitResolver(func(context.Context, LearningAIRequest) (int, error) { return -1, nil })

	skipped := quotaTestRequest("owner-u", "hint-skipped")
	skipped.Mode = "socratic_hint"
	skipped.HintLevel = 2
	if _, err := gateway.Generate(context.Background(), skipped); !errors.Is(err, ErrLearningAIHintProgression) {
		t.Fatalf("unlimited account skipped hint progression: %v", err)
	}

	first := skipped
	first.HintLevel = 1
	if response, err := gateway.Generate(context.Background(), first); err != nil || response.Fallback {
		t.Fatalf("first unlimited hint = %+v, %v", response, err)
	}
	if _, err := gateway.Generate(context.Background(), first); !errors.Is(err, ErrLearningAIRequestDuplicate) {
		t.Fatalf("unlimited duplicate request was accepted: %v", err)
	}
}

func TestLearningAIMeteredFailuresDoNotBurnRequestOrHintState(t *testing.T) {
	provider := &learningAIProviderStub{}
	gateway := NewSafeLearningAIGateway(provider, 20)
	gateway.SetLimitResolver(func(context.Context, LearningAIRequest) (int, error) { return 1, nil })

	calls := 0
	gateway.SetMeterSpender(func(context.Context, string, string, int) (int, bool, error) {
		calls++
		switch calls {
		case 1:
			return 1, false, ErrAIQuotaUnavailable
		case 2:
			return 0, false, nil
		default:
			return 0, true, nil
		}
	})
	gateway.SetMeterRefunder(func(context.Context, string, string) error { return nil })

	request := quotaTestRequest("owner-metered", "hint-1")
	request.Mode = "socratic_hint"
	request.HintLevel = 1
	if _, err := gateway.Generate(context.Background(), request); !errors.Is(err, ErrAIQuotaUnavailable) {
		t.Fatalf("meter error = %v, want quota unavailable", err)
	}
	response, err := gateway.Generate(context.Background(), request)
	if err != nil || !response.Fallback || response.FallbackReason != "quota_exceeded" {
		t.Fatalf("denied retry = %+v, %v", response, err)
	}
	response, err = gateway.Generate(context.Background(), request)
	if err != nil || response.Fallback {
		t.Fatalf("same-id retry after replenishment = %+v, %v", response, err)
	}
	if _, err := gateway.Generate(context.Background(), request); !errors.Is(err, ErrLearningAIRequestDuplicate) {
		t.Fatalf("successful request was not latched: %v", err)
	}
	if calls != 3 {
		t.Fatalf("meter called %d times, want 3", calls)
	}
}

func TestLearningAIMeteredFallbackDoesNotSerializeExternalSpends(t *testing.T) {
	gateway := NewSafeLearningAIGateway(nil, 20)
	entered := make(chan string, 2)
	release := make(chan struct{})
	spend := func(_ context.Context, req LearningAIRequest) (int, bool, error) {
		entered <- req.OwnerID
		<-release
		return 19, true, nil
	}

	errs := make(chan error, 2)
	var wg sync.WaitGroup
	for _, ownerID := range []string{"owner-a", "owner-b"} {
		wg.Add(1)
		go func(ownerID string) {
			defer wg.Done()
			request := quotaTestRequest(ownerID, "request-1")
			_, _, err := gateway.reserveMeteredInMemory(context.Background(), request, func(ctx context.Context) (int, bool, error) {
				return spend(ctx, request)
			})
			errs <- err
		}(ownerID)
	}

	for i := 0; i < 2; i++ {
		select {
		case <-entered:
		case <-time.After(time.Second):
			close(release)
			wg.Wait()
			t.Fatal("independent meter spend was blocked by the in-memory state lock")
		}
	}
	close(release)
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
}

func TestLearningAIHintCommitFailureReleasesReservation(t *testing.T) {
	store := &finalizeContextSafetyStore{commitErr: errors.New("hint store full")}
	gateway := NewSafeLearningAIGateway(&learningAIProviderStub{text: "What is the first pointer?"}, 1)
	gateway.SetSafetyStore(store)
	req := quotaTestRequest("owner-commit", "hint-commit-1")
	req.Mode = "socratic_hint"
	req.HintLevel = 1

	if _, err := gateway.Generate(context.Background(), req); err == nil {
		t.Fatal("expected hint commit failure")
	}
	if store.releaseCalls != 1 {
		t.Fatalf("releaseCalls=%d, want 1 after commit failure", store.releaseCalls)
	}

	store.commitErr = nil
	response, err := gateway.Generate(context.Background(), req)
	if err != nil || response.Fallback {
		t.Fatalf("retry after released commit = %+v, %v", response, err)
	}
}

func TestLearningAIAuditFailureReleasesReservationBeforeHintCommit(t *testing.T) {
	store := &finalizeContextSafetyStore{recordErr: errors.New("audit unavailable")}
	gateway := NewSafeLearningAIGateway(&learningAIProviderStub{text: "What is the first pointer?"}, 1)
	gateway.SetSafetyStore(store)
	req := quotaTestRequest("owner-audit", "hint-audit-1")
	req.Mode = "socratic_hint"
	req.HintLevel = 1

	if _, err := gateway.Generate(context.Background(), req); err == nil {
		t.Fatal("expected audit failure")
	}
	if store.releaseCalls != 1 || store.commitCalls != 0 || store.reserved {
		t.Fatalf("release=%d commit=%d reserved=%v",
			store.releaseCalls, store.commitCalls, store.reserved)
	}

	store.recordErr = nil
	response, err := gateway.Generate(context.Background(), req)
	if err != nil || response.Fallback {
		t.Fatalf("retry after released audit = %+v, %v", response, err)
	}
}

func TestLearningAIProviderFailureRefundsQuotaAndClearsRequest(t *testing.T) {
	provider := &learningAIProviderStub{text: "Here is the full solution:\n```go\nfunc solve() {}\n```"}
	gateway := NewSafeLearningAIGateway(provider, 1)
	req := quotaTestRequest("owner-refund", "leak-1")
	req.Mode = "socratic_hint"
	req.HintLevel = 1

	response, err := gateway.Generate(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	if !response.Fallback || response.FallbackReason != "solution_leakage" {
		t.Fatalf("leakage response = %+v", response)
	}
	if response.QuotaRemaining != 1 {
		t.Fatalf("quota was not refunded: remaining=%d", response.QuotaRemaining)
	}

	// Same request id must be reusable after a withheld response.
	provider.text = "Trace the smallest example first."
	retry, err := gateway.Generate(context.Background(), req)
	if err != nil || retry.Fallback {
		t.Fatalf("retry after leakage = %+v, %v", retry, err)
	}
	if retry.QuotaRemaining != 0 {
		t.Fatalf("successful retry remaining=%d", retry.QuotaRemaining)
	}
}

func TestLearningAIDeniedReserveDoesNotLatchRequestID(t *testing.T) {
	gateway := NewSafeLearningAIGateway(&learningAIProviderStub{}, 20)
	gateway.SetLimitResolver(func(context.Context, LearningAIRequest) (int, error) { return 0, nil })
	req := quotaTestRequest("owner-denied", "denied-1")
	remaining, ok, err := gateway.reserve(context.Background(), req, nil)
	if err != nil || ok || remaining != 0 {
		t.Fatalf("denied reserve remaining=%d ok=%v err=%v", remaining, ok, err)
	}
	gateway.SetLimitResolver(func(context.Context, LearningAIRequest) (int, error) { return 1, nil })
	remaining, ok, err = gateway.reserve(context.Background(), req, nil)
	if err != nil || !ok || remaining != 0 {
		t.Fatalf("retry after denied reserve remaining=%d ok=%v err=%v", remaining, ok, err)
	}
}

func TestLearningAIConcurrentOwnerLimitsRemainIsolated(t *testing.T) {
	gateway := NewSafeLearningAIGateway(nil, 20)
	gateway.SetLimitResolver(func(_ context.Context, req LearningAIRequest) (int, error) {
		if req.OwnerID == "small" {
			return 2, nil
		}
		return 40, nil
	})

	var wg sync.WaitGroup
	allowed := map[string]int{}
	var mu sync.Mutex
	for i := 0; i < 40; i++ {
		for _, ownerID := range []string{"small", "large"} {
			wg.Add(1)
			go func(ownerID string, i int) {
				defer wg.Done()
				_, ok, err := gateway.reserve(
					context.Background(),
					quotaTestRequest(ownerID, fmt.Sprintf("%s-%d", ownerID, i)),
					nil,
				)
				if err != nil {
					t.Errorf("reserve %s-%d: %v", ownerID, i, err)
					return
				}
				if ok {
					mu.Lock()
					allowed[ownerID]++
					mu.Unlock()
				}
			}(ownerID, i)
		}
	}
	wg.Wait()
	if allowed["small"] != 2 || allowed["large"] != 40 {
		t.Fatalf("cross-owner quota leak: %+v", allowed)
	}
}

func TestLearningAIInMemoryFallbackStateIsBounded(t *testing.T) {
	day := time.Date(2026, 8, 30, 12, 0, 0, 0, time.UTC)
	gateway := NewSafeLearningAIGateway(nil, 20)
	gateway.now = func() time.Time { return day }
	gateway.requestDay = day.Format("2006-01-02")
	for i := 0; i < maxInMemoryAIStateEntries; i++ {
		gateway.requests[fmt.Sprintf("owner-%d\x00request-%d", i, i)] = true
	}

	request := quotaTestRequest("new-owner", "new-request")
	if _, _, err := gateway.reserveInMemory(request, 20); !errors.Is(err, ErrLearningAIStateCapacity) {
		t.Fatalf("request capacity error = %v", err)
	}
	if len(gateway.requests) != maxInMemoryAIStateEntries || len(gateway.usage) != 0 {
		t.Fatalf("capacity failure mutated state: requests=%d usage=%d",
			len(gateway.requests), len(gateway.usage))
	}

	gateway.requests = map[string]bool{}
	for i := 0; i < maxInMemoryAIStateEntries; i++ {
		gateway.hints[fmt.Sprintf("owner-%d\x00item-%d", i, i)] = 1
	}
	hint := quotaTestRequest("new-owner", "hint-request")
	hint.Mode = "socratic_hint"
	hint.HintLevel = 1
	if _, _, err := gateway.reserveInMemory(hint, 20); !errors.Is(err, ErrLearningAIStateCapacity) {
		t.Fatalf("hint capacity error = %v", err)
	}
	if len(gateway.hints) != maxInMemoryAIStateEntries {
		t.Fatalf("hint state grew past cap: %d", len(gateway.hints))
	}
}

func TestLearningAIInMemoryHintStateRollsOverDaily(t *testing.T) {
	now := time.Date(2026, 8, 30, 12, 0, 0, 0, time.UTC)
	gateway := NewSafeLearningAIGateway(nil, 20)
	gateway.now = func() time.Time { return now }
	gateway.requestDay = now.Format("2006-01-02")
	gateway.hints["owner\x00item"] = 3

	now = now.Add(24 * time.Hour)
	if remaining := gateway.remainingQuotaInMemory("owner", 20); remaining != 20 {
		t.Fatalf("remaining quota after rollover = %d", remaining)
	}
	if len(gateway.hints) != 0 {
		t.Fatalf("hint state survived day rollover: %d", len(gateway.hints))
	}
}

func TestLearningAIQuotaFailsClosedWithoutStoreInProduction(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	gateway := NewSafeLearningAIGateway(&learningAIProviderStub{text: "What is the first pointer?"}, 20)
	req := quotaTestRequest("owner", "req-1")
	remaining, err := gateway.remainingQuota(context.Background(), req)
	if err != nil || remaining != 0 {
		t.Fatalf("remaining=%d err=%v want 0", remaining, err)
	}
	got, ok, err := gateway.reserve(context.Background(), req, nil)
	if err != nil || ok || got != 0 {
		t.Fatalf("reserve remaining=%d ok=%v err=%v", got, ok, err)
	}
}

func TestLearningAIAdmissionRulesMatchInMemory(t *testing.T) {
	for _, mode := range []string{"guard", "meter", "local"} {
		t.Run(mode, func(t *testing.T) {
			g := NewSafeLearningAIGateway(nil, 20)
			g.now = func() time.Time { return time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC) }
			accept := func(req LearningAIRequest) error {
				switch mode {
				case "guard":
					return g.guardInMemory(req)
				case "meter":
					_, _, err := g.reserveMeteredInMemory(t.Context(), req, func(context.Context) (int, bool, error) { return 1, true, nil })
					return err
				default:
					_, _, err := g.reserveInMemory(req, 20)
					return err
				}
			}
			req := quotaTestRequest("test", "first")
			req.Mode = "socratic_hint"
			req.HintLevel = 2
			if err := accept(req); !errors.Is(err, ErrLearningAIHintProgression) {
				t.Fatalf("hint skip=%v", err)
			}
			req.HintLevel = 1
			if err := accept(req); err != nil {
				t.Fatalf("first hint=%v", err)
			}
			if err := accept(req); !errors.Is(err, ErrLearningAIRequestDuplicate) {
				t.Fatalf("duplicate=%v", err)
			}
			req.RequestID = "another"
			for i := 1; i < maxInMemoryAIStateEntries; i++ {
				g.requests[fmt.Sprint(i)] = true
			}
			if err := accept(req); !errors.Is(err, ErrLearningAIStateCapacity) {
				t.Fatalf("capacity=%v", err)
			}
		})
	}
}

func TestLearningAIFailedDebitCannotRollBackNewDay(t *testing.T) {
	now := time.Date(2026, 12, 31, 23, 59, 59, 0, time.UTC)
	g := NewSafeLearningAIGateway(nil, 20)
	g.now = func() time.Time { return now }
	req := quotaTestRequest("test", "same-id")
	req.Mode = "socratic_hint"
	req.HintLevel = 1
	denied := errors.New("debit failed")
	_, _, err := g.reserveMeteredInMemory(t.Context(), req, func(context.Context) (int, bool, error) {
		now = now.Add(time.Second)
		if err := g.guardInMemory(req); err != nil {
			t.Fatal(err)
		}
		return 0, false, denied
	})
	if !errors.Is(err, denied) {
		t.Fatalf("debit=%v", err)
	}
	if err := g.guardInMemory(req); !errors.Is(err, ErrLearningAIRequestDuplicate) {
		t.Fatalf("new day duplicate=%v", err)
	}
	if len(g.hints) != 1 {
		t.Fatalf("new day hint slots=%d", len(g.hints))
	}
}
