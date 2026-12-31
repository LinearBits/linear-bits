package outboxpg

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

type memWebhookStore struct {
	mu       sync.Mutex
	records  []WebhookDeliveryRecord
	acked    map[string]bool
	released map[string]string
}

func (m *memWebhookStore) EnsureTargetDeliveries(context.Context, string, time.Duration) error {
	return nil
}

func (m *memWebhookStore) LeaseTarget(_ context.Context, target string, _ int, _ time.Duration, _ int) ([]WebhookDeliveryRecord, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []WebhookDeliveryRecord
	for _, r := range m.records {
		if r.Target == target && !m.acked[target] {
			out = append(out, r)
		}
	}
	return out, nil
}

func (m *memWebhookStore) AckTarget(_ context.Context, outboxID int64, target string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.acked == nil {
		m.acked = map[string]bool{}
	}
	m.acked[target] = true
	return nil
}

func (m *memWebhookStore) ReleaseTarget(_ context.Context, _ int64, target string, _ time.Duration, reason string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.released == nil {
		m.released = map[string]string{}
	}
	m.released[target] = reason
	return nil
}

func TestWebhookDispatcherSignsAndRetriesPerTarget(t *testing.T) {
	const secret = "test-webhook-secret-0123456789abcdef"
	signer, err := serviceauth.NewSigner(secret, "linear-core", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	verifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-erp", map[string][]string{
		"linear-core": {"platform"},
	})
	if err != nil {
		t.Fatal(err)
	}

	var gotTopic, gotID string
	okSrv := httptest.NewServer(serviceauth.Middleware(verifier, func(w http.ResponseWriter, r *http.Request, err error) {
		http.Error(w, err.Error(), http.StatusUnauthorized)
	})(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotID = r.Header.Get("X-Event-ID")
		gotTopic = r.Header.Get("X-Event-Topic")
		w.WriteHeader(http.StatusNoContent)
	})))
	defer okSrv.Close()

	failSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "downstream busy", http.StatusServiceUnavailable)
	}))
	defer failSrv.Close()

	store := &memWebhookStore{
		records: []WebhookDeliveryRecord{
			{OutboxID: 42, Target: "erp", Topic: "account.created", ProfileID: "p-1", Payload: json.RawMessage(`{"method":"oauth"}`), OccurredAt: time.Now().UTC(), Attempts: 1},
			{OutboxID: 42, Target: "jobs", Topic: "account.created", ProfileID: "p-1", Payload: json.RawMessage(`{"method":"oauth"}`), OccurredAt: time.Now().UTC(), Attempts: 1},
		},
	}

	d := NewWebhookDispatcher(store, signer, []WebhookTarget{
		{Name: "erp", BaseURL: okSrv.URL, Audience: "linear-erp"},
		{Name: "jobs", BaseURL: failSrv.URL, Audience: "linear-jobs"},
	}, WebhookOptions{HTTPClient: okSrv.Client()})

	n, err := d.RunOnce(t.Context())
	if err != nil {
		t.Fatalf("RunOnce error = %v", err)
	}
	if n != 2 {
		t.Fatalf("dispatched count = %d, want 2", n)
	}
	if !store.acked["erp"] {
		t.Fatal("expected erp target to be acked")
	}
	if store.acked["jobs"] || store.released["jobs"] == "" {
		t.Fatalf("expected jobs target to be released for retry, got acked=%v released=%q", store.acked["jobs"], store.released["jobs"])
	}
	if gotID != "42" || gotTopic != "account.created" {
		t.Fatalf("unexpected headers id=%q topic=%q", gotID, gotTopic)
	}
}
