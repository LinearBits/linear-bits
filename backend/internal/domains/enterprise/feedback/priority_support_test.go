package feedback

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type stubTierResolver struct {
	priority bool
	err      error
	asked    []string
}

func (s *stubTierResolver) HasPrioritySupport(_ context.Context, profileID string) (bool, error) {
	s.asked = append(s.asked, profileID)
	return s.priority, s.err
}

func submitFeedback(t *testing.T, actor *identitykit.Profile, tiers SupportTierResolver) *stubStore {
	t.Helper()
	store := &stubStore{}
	h := NewHandler(store, stubAuth{p: actor}, logNotifier{})
	if tiers != nil {
		h.SetSupportTierResolver(tiers)
	}
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/feedback",
		strings.NewReader(`{"kind":"bug","message":"the run button does nothing","app":"pad"}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("submit returned %d: %s", rec.Code, rec.Body.String())
	}
	return store
}

func TestPrioritySupportEscalatesAnEntitledReporter(t *testing.T) {
	tiers := &stubTierResolver{priority: true}
	store := submitFeedback(t, &identitykit.Profile{ID: "pro-1"}, tiers)

	if store.created.Priority != prioritySupportPriority {
		t.Fatalf("priority = %q, want %q for an entitled reporter",
			store.created.Priority, prioritySupportPriority)
	}
	// 'urgent' is triage's word for "this is on fire" — a plan must not buy it,
	// or the level stops meaning anything.
	if store.created.Priority == "urgent" {
		t.Fatal("priority support bought the urgent level")
	}
	if len(tiers.asked) != 1 || tiers.asked[0] != "pro-1" {
		t.Fatalf("resolver consulted with %+v", tiers.asked)
	}
}

func TestOrdinaryReporterKeepsTheDefaultPriority(t *testing.T) {
	store := submitFeedback(t, &identitykit.Profile{ID: "free-1"}, &stubTierResolver{priority: false})
	if store.created.Priority != "" {
		t.Fatalf("priority = %q, want the column default for a free reporter", store.created.Priority)
	}
}

func TestAnonymousReporterIsNeverEscalated(t *testing.T) {
	// No profile means nothing to resolve; the resolver must not be called with
	// an empty id, and the ticket keeps the default priority.
	tiers := &stubTierResolver{priority: true}
	store := submitFeedback(t, nil, tiers)

	if len(tiers.asked) != 0 {
		t.Fatalf("resolver consulted for an anonymous reporter: %+v", tiers.asked)
	}
	if store.created.Priority != "" {
		t.Fatalf("anonymous submission was escalated to %q", store.created.Priority)
	}
}

func TestPriorityLookupFailureStillAcceptsTheReport(t *testing.T) {
	// Failing closed here would mean an entitlement outage rejects bug reports.
	// Filing a subscriber at normal priority is the far smaller harm.
	tiers := &stubTierResolver{priority: true, err: errors.New("entitlement engine down")}
	store := submitFeedback(t, &identitykit.Profile{ID: "pro-1"}, tiers)

	if store.created.Priority != "" {
		t.Fatalf("priority = %q, want the default when the lookup failed", store.created.Priority)
	}
}

func TestPriorityIsNotTakenFromTheRequestBody(t *testing.T) {
	// SubmitInput has no priority field, so a client naming one must be ignored
	// rather than silently accepted through the embedded struct.
	store := &stubStore{}
	h := NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "free-1"}}, logNotifier{})
	h.SetSupportTierResolver(&stubTierResolver{priority: false})
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/feedback",
		strings.NewReader(`{"kind":"bug","message":"escalate me please","app":"pad","priority":"urgent"}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusCreated {
		t.Fatalf("submit returned %d", rec.Code)
	}
	if store.created.Priority != "" {
		t.Fatalf("client-supplied priority %q was honoured", store.created.Priority)
	}
}

func TestNoResolverLeavesPriorityAlone(t *testing.T) {
	store := submitFeedback(t, &identitykit.Profile{ID: "pro-1"}, nil)
	if store.created.Priority != "" {
		t.Fatalf("priority = %q with no resolver wired", store.created.Priority)
	}
}
