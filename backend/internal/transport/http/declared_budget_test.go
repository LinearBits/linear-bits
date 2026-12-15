package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/httproute"
)

// A subsystem declares the deadlines of its wildcard routes as path budgets
// (the embedded Jobs runtime does); the transport applies them without a list
// of that subsystem's URLs.
func TestDeclaredBudgetsSetTheRouteDeadline(t *testing.T) {
	policy := newRoutePolicy(nil,
		httproute.Budget{Method: http.MethodGet, Path: "/api/things/stream", Timeout: 70 * time.Second, Stream: true},
		httproute.Budget{Path: "/api/things/", Timeout: 45 * time.Second},
		httproute.Budget{Path: "/api/slow", Timeout: 10 * time.Minute},
	)
	deadline := func(method, path string) time.Duration {
		var got time.Duration
		h := policy.aiRouteTimeout(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
			d, ok := r.Context().Deadline()
			if !ok {
				t.Fatalf("%s %s: no deadline", method, path)
			}
			got = time.Until(d).Round(time.Second)
		}))
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequestWithContext(context.Background(), method, path, nil))
		return got
	}
	if got := deadline(http.MethodPost, "/api/things/42/tailor"); got != 45*time.Second {
		t.Errorf("subtree budget = %s, want 45s", got)
	}
	if got := deadline(http.MethodGet, "/api/things/stream"); got != 70*time.Second {
		t.Errorf("stream budget = %s, want 70s", got)
	}
	if got := deadline(http.MethodPost, "/api/thingsx"); got != defaultAPITimeout {
		t.Errorf("undeclared path = %s, want the %s default", got, defaultAPITimeout)
	}
	if got := deadline(http.MethodPost, "/api/slow"); got != maxDeclaredBudget {
		t.Errorf("an oversized budget = %s, want it clamped to %s", got, maxDeclaredBudget)
	}
	if maxDeclaredBudget >= ShutdownDrainTimeout {
		t.Fatalf("maxDeclaredBudget=%s must stay inside the %s shutdown drain", maxDeclaredBudget, ShutdownDrainTimeout)
	}
	if b, ok := policy.budget(httptest.NewRequest(http.MethodPost, "/api/things/stream", nil)); !ok || b.Stream {
		t.Errorf("POST to a stream path must not take the stream pool: %+v", b)
	}
}
