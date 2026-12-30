package billing

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82/form"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// cancelIntentFake is portalCustomerStore plus the two optional seams.
type cancelIntentFake struct {
	portalCustomerStore
	subscriptionID string
	status         string
	planID         string
	interval       string
	discountTaken  bool
	intents        []string
	checkouts      []string
}

func (s *cancelIntentFake) GetByProfileID(context.Context, string) (*BillingState, error) {
	planID := s.planID
	if planID == "" {
		planID = "pro"
	}
	status := s.status
	if status == "" && s.subscriptionID != "" {
		status = "active"
	}
	return &BillingState{
		PlanID:               planID,
		SubscriptionStatus:   status,
		StripeCustomerID:     "cus_1",
		StripeSubscriptionID: s.subscriptionID,
	}, nil
}

func (s *cancelIntentFake) BillingInterval(context.Context, string) (string, error) {
	return s.interval, nil
}

func (s *cancelIntentFake) SaveOfferDiscountTaken(context.Context, string) (bool, error) {
	return s.discountTaken, nil
}

func (s *cancelIntentFake) RecordCancelIntent(_ context.Context, profileID, subscriptionID, planID, reason, note, offer string) error {
	s.intents = append(s.intents, strings.Join([]string{profileID, subscriptionID, planID, reason, note, offer}, "|"))
	return nil
}

func (s *cancelIntentFake) RecordCheckoutStart(_ context.Context, profileID, planID, interval, priceBook string) error {
	s.checkouts = append(s.checkouts, strings.Join([]string{profileID, planID, interval, priceBook}, "|"))
	return nil
}

func cancelIntentMux(store Store, p *identitykit.Profile, coupon string) http.Handler {
	h := NewHandler(store, addonTestAuth{p: p}, config.Config{StripeSecretKey: "sk_test"})
	WithSaveOfferCoupon(coupon)(h)
	mux := http.NewServeMux()
	h.registerCancelIntentRoutes(mux)
	return mux
}

func postCancelIntent(mux http.Handler, body string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/billing/cancel-intent", strings.NewReader(body)))
	return rec
}

func TestCancelIntentRecordsTheReasonBeforeThePortal(t *testing.T) {
	store := &cancelIntentFake{subscriptionID: "sub_1", interval: "month"}
	mux := cancelIntentMux(store, &identitykit.Profile{ID: "p1"}, "")

	rec := postCancelIntent(mux, `{"reason":"Too_Expensive","note":"  moving on  ","offer":"switch_yearly"}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"recorded":true`) ||
		!strings.Contains(rec.Body.String(), `"offer_applied":false`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.intents) != 1 || store.intents[0] != "p1|sub_1|pro|too_expensive|moving on|switch_yearly" {
		t.Fatalf("intents = %v", store.intents)
	}
}

func TestCancelIntentRecordsTheCurrentPlanAndRejectsYearlyToYearly(t *testing.T) {
	store := &cancelIntentFake{subscriptionID: "sub_1", planID: "starter", interval: "year"}
	mux := cancelIntentMux(store, &identitykit.Profile{ID: "p1"}, "")
	if rec := postCancelIntent(mux, `{"reason":"other","offer":"switch_yearly"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("yearly offer status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.intents) != 0 {
		t.Fatalf("unavailable yearly offer recorded: %v", store.intents)
	}
	if rec := postCancelIntent(mux, `{"reason":"other"}`); rec.Code != http.StatusOK {
		t.Fatalf("plain cancellation status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.intents) != 1 || store.intents[0] != "p1|sub_1|starter|other||" {
		t.Fatalf("plan on cancellation intent = %v", store.intents)
	}
}

func TestCancelIntentRefusesGuestsUnknownReasonsAndLongNotes(t *testing.T) {
	store := &cancelIntentFake{subscriptionID: "sub_1"}
	if rec := postCancelIntent(cancelIntentMux(store, nil, ""), `{"reason":"other"}`); rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d", rec.Code)
	}
	mux := cancelIntentMux(store, &identitykit.Profile{ID: "p1"}, "")
	for name, body := range map[string]string{
		"free text reason":                   `{"reason":"my email is a@b.c"}`,
		"unknown offer":                      `{"reason":"other","offer":"free_forever"}`,
		"discount with no coupon configured": `{"reason":"other","offer":"discount"}`,
		"long note":                          `{"reason":"other","note":"` + strings.Repeat("x", 501) + `"}`,
	} {
		if rec := postCancelIntent(mux, body); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: status=%d body=%s", name, rec.Code, rec.Body.String())
		}
	}
	if len(store.intents) != 0 {
		t.Fatalf("a refused intent was recorded: %v", store.intents)
	}
}

func TestCancelIntentNoteLimitCountsCharactersNotBytes(t *testing.T) {
	store := &cancelIntentFake{subscriptionID: "sub_1"}
	mux := cancelIntentMux(store, &identitykit.Profile{ID: "p1"}, "")
	arabic := strings.Repeat("ش", 400) // 400 characters, 800 bytes

	if rec := postCancelIntent(mux, `{"reason":"other","note":"`+arabic+`"}`); rec.Code != http.StatusOK {
		t.Fatalf("a 400-character note was refused: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.intents) != 1 || !strings.HasSuffix(store.intents[0], "|other|"+arabic+"|") {
		t.Fatalf("note not recorded intact: %v", store.intents)
	}
	if rec := postCancelIntent(mux, `{"reason":"other","note":"`+strings.Repeat("ش", 501)+`"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("a 501-character note status=%d, want 400", rec.Code)
	}
}

func TestCancelIntentNeedsALiveSubscription(t *testing.T) {
	store := &cancelIntentFake{}
	mux := cancelIntentMux(store, &identitykit.Profile{ID: "p1"}, "")
	if rec := postCancelIntent(mux, `{"reason":"not_using"}`); rec.Code != http.StatusConflict {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestCancelIntentIsUnavailableWithoutTheStoreSeam(t *testing.T) {
	mux := cancelIntentMux(portalCustomerStore{customerID: "cus_1"}, &identitykit.Profile{ID: "p1"}, "")
	if rec := postCancelIntent(mux, `{"reason":"not_using"}`); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestCancelOffersListOnlyWhatIsConfigured(t *testing.T) {
	p := &identitykit.Profile{ID: "p1"}
	get := func(mux http.Handler) string {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/cancel-offers", nil))
		return rec.Body.String()
	}
	without := get(cancelIntentMux(&cancelIntentFake{subscriptionID: "sub_1", interval: "month"}, p, ""))
	if strings.Contains(without, "discount") || !strings.Contains(without, "switch_yearly") {
		t.Fatalf("offers without a coupon = %s", without)
	}
	with := get(cancelIntentMux(&cancelIntentFake{subscriptionID: "sub_1", interval: "month"}, p, "SAVE50"))
	if !strings.Contains(with, "discount") {
		t.Fatalf("offers with a coupon = %s", with)
	}
	yearly := get(cancelIntentMux(&cancelIntentFake{subscriptionID: "sub_1", interval: "year"}, p, "SAVE50"))
	if strings.Contains(yearly, "switch_yearly") || !strings.Contains(yearly, "discount") {
		t.Fatalf("yearly subscriber offers = %s", yearly)
	}
	unknown := get(cancelIntentMux(&cancelIntentFake{subscriptionID: "sub_1"}, p, ""))
	if strings.Contains(unknown, "switch_yearly") {
		t.Fatalf("unknown interval offers = %s", unknown)
	}
	free := get(cancelIntentMux(&cancelIntentFake{}, p, "SAVE50"))
	if strings.Contains(free, "switch_yearly") || strings.Contains(free, "discount") {
		t.Fatalf("account without a subscription offers = %s", free)
	}
}

// The discount is once per account: offered again each cycle, a member could
// cancel, take it, and repeat it on every renewal.
func TestCancelOffersWithholdADiscountAlreadyTaken(t *testing.T) {
	p := &identitykit.Profile{ID: "p1"}
	store := &cancelIntentFake{subscriptionID: "sub_1", interval: "month", discountTaken: true}
	mux := cancelIntentMux(store, p, "SAVE50")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/cancel-offers", nil))
	if body := rec.Body.String(); strings.Contains(body, "discount") || !strings.Contains(body, "switch_yearly") {
		t.Fatalf("offers after the discount was taken = %s", body)
	}
	again := postCancelIntent(mux, `{"reason":"too_expensive","offer":"discount"}`)
	if again.Code != http.StatusBadRequest || !strings.Contains(again.Body.String(), "offer unavailable") {
		t.Fatalf("second discount = %d %s", again.Code, again.Body.String())
	}
	if len(store.intents) != 0 {
		t.Fatalf("a refused offer recorded %v", store.intents)
	}
}

func TestSaveOfferStripeRequestKeepsThePlanAndAppliesTheCoupon(t *testing.T) {
	values := &form.Values{}
	form.AppendTo(values, saveOfferSubscriptionParams("SAVE50"))
	if got := values.Get("cancel_at_period_end"); len(got) != 1 || got[0] != "false" {
		t.Fatalf("cancel_at_period_end = %v, want false", got)
	}
	if got := values.Get("discounts[0][coupon]"); len(got) != 1 || got[0] != "SAVE50" {
		t.Fatalf("discount coupon = %v, want SAVE50", got)
	}
}

func TestRecordCheckoutStartIsBestEffortAndSkippedWithoutTheSeam(t *testing.T) {
	store := &cancelIntentFake{}
	h := NewHandler(store, nil, config.Config{})
	h.recordCheckoutStart(context.Background(), &identitykit.Profile{ID: "p1"}, "Pro", "month", "standard")
	if len(store.checkouts) != 1 || store.checkouts[0] != "p1|Pro|month|standard" {
		t.Fatalf("checkouts = %v", store.checkouts)
	}
	plain := NewHandler(portalCustomerStore{}, nil, config.Config{})
	plain.recordCheckoutStart(context.Background(), &identitykit.Profile{ID: "p1"}, "pro", "month", "standard")
}

type cancelIntentCancellationSpy struct {
	cancelIntentFake
	cancelCalls []string
}

func (s *cancelIntentCancellationSpy) SaveSubscriptionCancellation(_ context.Context, profileID, subscriptionID string, atPeriodEnd bool, _ *time.Time) error {
	s.cancelCalls = append(s.cancelCalls, fmt.Sprintf("%s|%s|%v", profileID, subscriptionID, atPeriodEnd))
	return nil
}

type cancelIntentAuthSpy struct {
	p          *identitykit.Profile
	profileIDs []string
}

func (a *cancelIntentAuthSpy) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if a.p == nil {
		return nil, http.StatusUnauthorized, "unauthorized"
	}
	return a.p, 0, ""
}

func (a *cancelIntentAuthSpy) InvalidateAuthCache(profileID string) {
	a.profileIDs = append(a.profileIDs, profileID)
}

func TestCancelIntentSaveOfferClearsLocalCancellationAndInvalidatesAuthCache(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"sub_1","object":"subscription","status":"active","cancel_at_period_end":false}`))
	}))

	store := &cancelIntentCancellationSpy{cancelIntentFake: cancelIntentFake{subscriptionID: "sub_1", interval: "month"}}
	auth := &cancelIntentAuthSpy{p: &identitykit.Profile{ID: "p1"}}
	h := NewHandler(store, auth, config.Config{StripeSecretKey: "sk_test"})
	WithSaveOfferCoupon("SAVE50")(h)

	mux := http.NewServeMux()
	h.registerCancelIntentRoutes(mux)
	rec := postCancelIntent(mux, `{"reason":"too_expensive","offer":"discount"}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"offer_applied":true`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.cancelCalls) != 1 || store.cancelCalls[0] != "p1|sub_1|false" {
		t.Fatalf("SaveSubscriptionCancellation calls = %v, want [p1|sub_1|false]", store.cancelCalls)
	}
	if len(auth.profileIDs) != 1 || auth.profileIDs[0] != "p1" {
		t.Fatalf("invalidated profile IDs = %v, want [p1]", auth.profileIDs)
	}
}

type concurrentSaveOfferFake struct {
	cancelIntentCancellationSpy
	mu              sync.Mutex
	onBeforePersist func(context.Context)
}

func (s *concurrentSaveOfferFake) SaveOfferDiscountTaken(context.Context, string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.discountTaken, nil
}

func (s *concurrentSaveOfferFake) SaveSubscriptionCancellation(ctx context.Context, profileID, subscriptionID string, atPeriodEnd bool, periodEnd *time.Time) error {
	if s.onBeforePersist != nil {
		s.onBeforePersist(ctx)
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.cancelIntentCancellationSpy.SaveSubscriptionCancellation(ctx, profileID, subscriptionID, atPeriodEnd, periodEnd)
}

func (s *concurrentSaveOfferFake) RecordCancelIntent(ctx context.Context, profileID, subscriptionID, planID, reason, note, offer string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if offer == saveOfferDiscount {
		s.discountTaken = true
	}
	return s.cancelIntentCancellationSpy.RecordCancelIntent(ctx, profileID, subscriptionID, planID, reason, note, offer)
}

func TestCancelIntentDiscountHonorsFreezeSerializesConcurrentClaimsAndPersistsAfterCancel(t *testing.T) {
	var stripeCalls atomic.Int32
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		stripeCalls.Add(1)
		time.Sleep(15 * time.Millisecond)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"sub_1","object":"subscription","status":"active","cancel_at_period_end":false}`))
	}))

	type cancelCtxKey struct{}
	var canceledWinner atomic.Bool
	store := &concurrentSaveOfferFake{
		cancelIntentCancellationSpy: cancelIntentCancellationSpy{
			cancelIntentFake: cancelIntentFake{subscriptionID: "sub_1", interval: "month"},
		},
		onBeforePersist: func(ctx context.Context) {
			if cancel, ok := ctx.Value(cancelCtxKey{}).(context.CancelFunc); ok {
				cancel()
				canceledWinner.Store(true)
			}
		},
	}
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "p1"}}, config.Config{StripeSecretKey: "sk_test"})
	WithSaveOfferCoupon("SAVE50")(h)
	WithFeatureGate(featureflags.StaticGate{featureflags.Billing: false})(h)
	mux := http.NewServeMux()
	h.registerCancelIntentRoutes(mux)

	frozen := postCancelIntent(mux, `{"reason":"too_expensive","offer":"discount"}`)
	if frozen.Code != http.StatusServiceUnavailable || stripeCalls.Load() != 0 {
		t.Fatalf("frozen discount status=%d stripeCalls=%d body=%s", frozen.Code, stripeCalls.Load(), frozen.Body.String())
	}
	// Plain cancellation intent remains open during a billing freeze.
	if plain := postCancelIntent(mux, `{"reason":"too_expensive"}`); plain.Code != http.StatusOK {
		t.Fatalf("frozen plain cancellation status=%d body=%s", plain.Code, plain.Body.String())
	}

	WithFeatureGate(featureflags.StaticGate{featureflags.Billing: true})(h)

	var wg sync.WaitGroup
	codes := make([]int, 2)
	for i := range 2 {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			reqCtx, cancel := context.WithCancel(context.Background())
			defer cancel()
			reqCtx = context.WithValue(reqCtx, cancelCtxKey{}, cancel)
			req := httptest.NewRequest(http.MethodPost, "/api/billing/cancel-intent", strings.NewReader(`{"reason":"too_expensive","offer":"discount"}`)).WithContext(reqCtx)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			codes[idx] = rec.Code
		}(i)
	}
	wg.Wait()

	if stripeCalls.Load() != 1 {
		t.Fatalf("concurrent discount applied Stripe coupon %d times, want 1 (codes=%v)", stripeCalls.Load(), codes)
	}
	if !canceledWinner.Load() {
		t.Fatal("winning request context was not canceled before persistence")
	}
	store.mu.Lock()
	taken := store.discountTaken
	store.mu.Unlock()
	if !taken {
		t.Fatalf("discountTaken was not persisted on detached context (codes=%v)", codes)
	}
}

func TestSaveOfferProfileLockIsSharedByHandlerCopiesAndReleased(t *testing.T) {
	h := NewHandler(noopBillingStore{}, nil, checkoutEnabledConfig())
	// Per-transaction code paths copy the Handler (`locked := *h`); the copy
	// must serialize against the original instead of carrying its own mutex.
	copied := *h
	if copied.saveOfferLocks != h.saveOfferLocks {
		t.Fatal("Handler copies must share one save-offer lock set")
	}

	unlock := h.lockSaveOfferProfile("p1")
	acquired := make(chan struct{})
	go func() {
		release := copied.lockSaveOfferProfile("p1")
		close(acquired)
		release()
	}()
	select {
	case <-acquired:
		t.Fatal("a Handler copy acquired a profile lock the original still holds")
	case <-time.After(50 * time.Millisecond):
	}
	unlock()
	unlock() // idempotent
	select {
	case <-acquired:
	case <-time.After(time.Second):
		t.Fatal("the copy never acquired the released profile lock")
	}

	// Locks are dropped once nobody holds or waits on them.
	deadline := time.Now().Add(time.Second)
	for h.saveOfferLocks.size() != 0 {
		if time.Now().After(deadline) {
			t.Fatalf("save-offer lock set kept %d idle entries", h.saveOfferLocks.size())
		}
		time.Sleep(5 * time.Millisecond)
	}
}

type atomicClaimStoreFake struct {
	cancelIntentCancellationSpy
	mu       sync.Mutex
	claimed  bool
	released bool
	claims   int
}

func (s *atomicClaimStoreFake) SaveOfferDiscountTaken(context.Context, string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.claimed, nil
}

func (s *atomicClaimStoreFake) ClaimSaveOfferDiscount(_ context.Context, _, _, _, _, _ string) (int64, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.claimed {
		return 0, true, nil
	}
	s.claimed = true
	s.claims++
	return int64(s.claims), false, nil
}

func (s *atomicClaimStoreFake) ReleaseSaveOfferDiscountClaim(_ context.Context, _ int64, _ string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.claimed = false
	s.released = true
	return nil
}

func TestCancelIntentAtomicClaimSetsIdempotencyKeyAndReleasesOnStripeError(t *testing.T) {
	var failStripe atomic.Bool
	failStripe.Store(true)
	var seenKey atomic.Value
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seenKey.Store(r.Header.Get("Idempotency-Key"))
		w.Header().Set("Content-Type", "application/json")
		if failStripe.Load() {
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"error":{"message":"stripe down"}}`))
			return
		}
		_, _ = w.Write([]byte(`{"id":"sub_1","object":"subscription","status":"active","cancel_at_period_end":false}`))
	}))

	store := &atomicClaimStoreFake{
		cancelIntentCancellationSpy: cancelIntentCancellationSpy{
			cancelIntentFake: cancelIntentFake{subscriptionID: "sub_1", interval: "month"},
		},
	}
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "p1"}}, config.Config{StripeSecretKey: "sk_test"})
	WithSaveOfferCoupon("SAVE50")(h)
	mux := http.NewServeMux()
	h.registerCancelIntentRoutes(mux)

	first := postCancelIntent(mux, `{"reason":"too_expensive","offer":"discount"}`)
	if first.Code != http.StatusBadGateway || !store.released || store.claimed {
		t.Fatalf("stripe failure: code=%d released=%v claimed=%v", first.Code, store.released, store.claimed)
	}
	if got := seenKey.Load(); got != "save-offer:p1:sub_1" {
		t.Fatalf("Idempotency-Key = %v, want save-offer:p1:sub_1", got)
	}

	failStripe.Store(false)
	second := postCancelIntent(mux, `{"reason":"too_expensive","offer":"discount"}`)
	if second.Code != http.StatusOK || !store.claimed {
		t.Fatalf("retry after release: code=%d claimed=%v body=%s", second.Code, store.claimed, second.Body.String())
	}

	third := postCancelIntent(mux, `{"reason":"too_expensive","offer":"discount"}`)
	if third.Code != http.StatusBadRequest {
		t.Fatalf("repeat claim: code=%d want 400 body=%s", third.Code, third.Body.String())
	}
}
