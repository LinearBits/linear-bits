package billing

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	stripewebhook "github.com/stripe/stripe-go/v82/webhook"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

type webhookClaimStore struct {
	noopBillingStore
	claimed        bool
	processed      bool
	completeErr    error
	completeCalls  int
	releaseCalls   int
	claimToken     string
	completeToken  string
	releaseToken   string
	cancelClaim    context.CancelFunc
	completeCtxErr error
	releaseCtxErr  error
	completeBy     time.Time
	releaseBy      time.Time
}

func (s *webhookClaimStore) TryRecordWebhookEvent(_ context.Context, _, _, claimToken string) (bool, error) {
	s.claimToken = claimToken
	if s.cancelClaim != nil {
		s.cancelClaim()
	}
	return s.claimed, nil
}

func (s *webhookClaimStore) WebhookEventProcessed(context.Context, string) (bool, error) {
	return s.processed, nil
}

func (s *webhookClaimStore) MarkWebhookEventProcessed(ctx context.Context, _, claimToken string) error {
	s.completeCalls++
	s.completeToken = claimToken
	s.completeCtxErr = ctx.Err()
	s.completeBy, _ = ctx.Deadline()
	return s.completeErr
}

func (s *webhookClaimStore) ReleaseWebhookEvent(ctx context.Context, _, claimToken string) error {
	s.releaseCalls++
	s.releaseToken = claimToken
	s.releaseCtxErr = ctx.Err()
	s.releaseBy, _ = ctx.Deadline()
	return nil
}

func signedWebhookRequest(t *testing.T, secret string) *http.Request {
	t.Helper()
	payload := []byte(`{"id":"evt_claim","object":"event","type":"test.unhandled","data":{"object":{}}}`)
	signed := stripewebhook.GenerateTestSignedPayload(&stripewebhook.UnsignedPayload{
		Payload: payload, Secret: secret, Timestamp: time.Now(),
	})
	req := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", bytes.NewReader(payload))
	req.Header.Set("Stripe-Signature", signed.Header)
	return req
}

func TestWebhookDoesNotAckUnfinishedDuplicate(t *testing.T) {
	store := &webhookClaimStore{claimed: false, processed: false}
	h := NewHandler(store, nil, config.Config{StripeWebhookSecret: "whsec_test"})
	rec := httptest.NewRecorder()

	h.handleWebhook(rec, signedWebhookRequest(t, "whsec_test"))

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s want retryable 503", rec.Code, rec.Body.String())
	}
}

func TestWebhookAcksCompletedDuplicate(t *testing.T) {
	store := &webhookClaimStore{claimed: false, processed: true}
	h := NewHandler(store, nil, config.Config{StripeWebhookSecret: "whsec_test"})
	rec := httptest.NewRecorder()

	h.handleWebhook(rec, signedWebhookRequest(t, "whsec_test"))

	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s want 200", rec.Code, rec.Body.String())
	}
}

func TestWebhookCommitsClaimAfterEffects(t *testing.T) {
	store := &webhookClaimStore{claimed: true}
	h := NewHandler(store, nil, config.Config{StripeWebhookSecret: "whsec_test"})
	rec := httptest.NewRecorder()

	h.handleWebhook(rec, signedWebhookRequest(t, "whsec_test"))

	if rec.Code != http.StatusOK || store.completeCalls != 1 {
		t.Fatalf("status=%d completeCalls=%d body=%s", rec.Code, store.completeCalls, rec.Body.String())
	}
	if store.claimToken == "" || store.completeToken != store.claimToken {
		t.Fatalf("claim token was not preserved through completion: claim=%q complete=%q", store.claimToken, store.completeToken)
	}
}

func TestWebhookCompletionFailureReleasesClaim(t *testing.T) {
	store := &webhookClaimStore{claimed: true, completeErr: errors.New("database unavailable")}
	h := NewHandler(store, nil, config.Config{StripeWebhookSecret: "whsec_test"})
	rec := httptest.NewRecorder()

	h.handleWebhook(rec, signedWebhookRequest(t, "whsec_test"))

	if rec.Code != http.StatusInternalServerError || store.releaseCalls != 1 {
		t.Fatalf("status=%d releaseCalls=%d body=%s", rec.Code, store.releaseCalls, rec.Body.String())
	}
	if store.claimToken == "" || store.releaseToken != store.claimToken {
		t.Fatalf("claim token was not preserved through release: claim=%q release=%q", store.claimToken, store.releaseToken)
	}
}

func TestWebhookClaimFinalizationSurvivesRequestCancellation(t *testing.T) {
	t.Run("completion", func(t *testing.T) {
		req := signedWebhookRequest(t, "whsec_test")
		ctx, cancel := context.WithCancel(req.Context())
		defer cancel()
		store := &webhookClaimStore{claimed: true, cancelClaim: cancel}
		h := NewHandler(store, nil, config.Config{StripeWebhookSecret: "whsec_test"})
		rec := httptest.NewRecorder()

		h.handleWebhook(rec, req.WithContext(ctx))

		if rec.Code != http.StatusOK || store.completeCalls != 1 {
			t.Fatalf("status=%d completeCalls=%d body=%s", rec.Code, store.completeCalls, rec.Body.String())
		}
		assertBoundedFinalizationContext(t, store.completeCtxErr, store.completeBy)
	})

	t.Run("release after completion failure", func(t *testing.T) {
		req := signedWebhookRequest(t, "whsec_test")
		ctx, cancel := context.WithCancel(req.Context())
		defer cancel()
		store := &webhookClaimStore{
			claimed:     true,
			completeErr: errors.New("database unavailable"),
			cancelClaim: cancel,
		}
		h := NewHandler(store, nil, config.Config{StripeWebhookSecret: "whsec_test"})
		rec := httptest.NewRecorder()

		h.handleWebhook(rec, req.WithContext(ctx))

		if rec.Code != http.StatusInternalServerError || store.releaseCalls != 1 {
			t.Fatalf("status=%d releaseCalls=%d body=%s", rec.Code, store.releaseCalls, rec.Body.String())
		}
		assertBoundedFinalizationContext(t, store.completeCtxErr, store.completeBy)
		assertBoundedFinalizationContext(t, store.releaseCtxErr, store.releaseBy)
	})
}

func TestWebhookApplyContextDetachesFromCanceledParent(t *testing.T) {
	parent, cancel := context.WithCancel(context.Background())
	cancel()
	ctx, stop := webhookApplyContext(parent, "customer.subscription.updated")
	defer stop()
	if ctx.Err() != nil {
		t.Fatalf("apply context inherited cancellation: %v", ctx.Err())
	}
	deadline, ok := ctx.Deadline()
	if !ok {
		t.Fatal("apply context must have a deadline")
	}
	remaining := time.Until(deadline)
	if remaining <= 0 || remaining > webhookApplyTimeout {
		t.Fatalf("apply deadline remaining=%s, want within (0, %s]", remaining, webhookApplyTimeout)
	}
	if webhookApplyTimeout < 2*stripeCallTimeout {
		t.Fatalf("webhookApplyTimeout=%s cannot cover two %s Stripe fetches", webhookApplyTimeout, stripeCallTimeout)
	}
}

// charge.refunded and charge.dispute.created make six to eight sequential
// Stripe calls; the two-call budget expired on every retry once Stripe slowed.
func TestWebhookApplyBudgetCoversRefundAndDisputeStripeCalls(t *testing.T) {
	for _, eventType := range []string{"charge.refunded", "charge.dispute.created"} {
		ctx, stop := webhookApplyContext(context.Background(), eventType)
		deadline, _ := ctx.Deadline()
		stop()
		if remaining := time.Until(deadline); remaining < 8*stripeCallTimeout {
			t.Fatalf("%s apply budget=%s, want room for eight %s Stripe calls", eventType, remaining, stripeCallTimeout)
		}
	}
}

func assertBoundedFinalizationContext(t *testing.T, contextErr error, deadline time.Time) {
	t.Helper()
	if contextErr != nil {
		t.Fatalf("finalization context inherited cancellation: %v", contextErr)
	}
	remaining := time.Until(deadline)
	if deadline.IsZero() || remaining <= 0 || remaining > detachedWriteTimeout {
		t.Fatalf("finalization deadline remaining=%s, want within (0, %s]", remaining, detachedWriteTimeout)
	}
}

func TestWebhookClaimTokensAreOpaqueAndUnique(t *testing.T) {
	one, err := newWebhookClaimToken()
	if err != nil {
		t.Fatal(err)
	}
	two, err := newWebhookClaimToken()
	if err != nil {
		t.Fatal(err)
	}
	if one == "" || two == "" || one == two {
		t.Fatalf("claim tokens must be non-empty and unique: %q %q", one, two)
	}
}

// failureRecordingClaimStore is a claim store that, like the Postgres
// repository, keeps a failed apply on record instead of deleting its claim.
type failureRecordingClaimStore struct {
	webhookClaimStore
	failCalls  int
	failToken  string
	failReason string
}

func (s *failureRecordingClaimStore) FailWebhookEvent(_ context.Context, _, claimToken, reason string) error {
	s.failCalls++
	s.failToken = claimToken
	s.failReason = reason
	return nil
}

func signedWebhookPayload(t *testing.T, secret string, payload []byte) *http.Request {
	t.Helper()
	signed := stripewebhook.GenerateTestSignedPayload(&stripewebhook.UnsignedPayload{
		Payload: payload, Secret: secret, Timestamp: time.Now(),
	})
	req := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", bytes.NewReader(payload))
	req.Header.Set("Stripe-Signature", signed.Header)
	return req
}

func TestWebhookApplyFailureIsRecordedNotErased(t *testing.T) {
	store := &failureRecordingClaimStore{webhookClaimStore: webhookClaimStore{claimed: true}}
	h := NewHandler(store, nil, config.Config{StripeWebhookSecret: "whsec_test"})
	rec := httptest.NewRecorder()
	payload := []byte(`{"id":"evt_orphan","object":"event","type":"checkout.session.completed",` +
		`"data":{"object":{"id":"cs_orphan","object":"checkout.session","mode":"subscription","payment_status":"paid"}}}`)

	h.handleWebhook(rec, signedWebhookPayload(t, "whsec_test", payload))

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status=%d body=%s want 500", rec.Code, rec.Body.String())
	}
	if store.failCalls != 1 || store.releaseCalls != 0 {
		t.Fatalf("failCalls=%d releaseCalls=%d: a failed apply must stay on record", store.failCalls, store.releaseCalls)
	}
	if store.failToken == "" || store.failToken != store.claimToken {
		t.Fatalf("failure must hand back this delivery's claim: claim=%q fail=%q", store.claimToken, store.failToken)
	}
	if !strings.Contains(store.failReason, "HTTP 500") || !strings.Contains(store.failReason, "missing profile_id") {
		t.Fatalf("failure reason must say why: %q", store.failReason)
	}
}

func TestWebhookCompletionFailureIsRecordedNotErased(t *testing.T) {
	store := &failureRecordingClaimStore{webhookClaimStore: webhookClaimStore{
		claimed: true, completeErr: errors.New("database unavailable"),
	}}
	h := NewHandler(store, nil, config.Config{StripeWebhookSecret: "whsec_test"})
	rec := httptest.NewRecorder()

	h.handleWebhook(rec, signedWebhookRequest(t, "whsec_test"))

	if rec.Code != http.StatusInternalServerError || store.failCalls != 1 || store.releaseCalls != 0 {
		t.Fatalf("status=%d failCalls=%d releaseCalls=%d", rec.Code, store.failCalls, store.releaseCalls)
	}
	if !strings.Contains(store.failReason, "database unavailable") {
		t.Fatalf("failure reason = %q", store.failReason)
	}
}
