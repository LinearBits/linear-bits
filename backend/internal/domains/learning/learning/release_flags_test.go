package learning

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestReleaseFlagsStopDirectAPIsBeforeDomainWork(t *testing.T) {
	tests := []struct {
		name   string
		key    featureflags.Key
		method string
		path   string
		body   string
	}{
		{"AI coach", featureflags.AICoach, http.MethodPost, "/api/learning/ai", `{}`},
		{"scenes", featureflags.Scenes, http.MethodGet, "/api/learn/scenes", ``},
		{"memory rooms", featureflags.MemoryRooms, http.MethodGet, "/api/learn/memory-rooms/two-sum-sorted", ``},
		{"run challenge", featureflags.RunAttestation, http.MethodPost, "/api/learning/run-challenges", `{}`},
		{"run verify", featureflags.RunAttestation, http.MethodPost, "/api/learning/verify-run-v2", `{}`},
		{"run token", featureflags.CodeRunner, http.MethodPost, "/api/learning/run-token", `{}`},
		{"token spend", featureflags.TokenUnlocks, http.MethodPost, "/api/learning/tokens/spend", `{}`},
		{"dojo token unlock", featureflags.TokenUnlocks, http.MethodPost, "/api/learning/recall-dojo/two-sum/unlock", `{}`},
		{"coaching assignment", featureflags.Coaching, http.MethodPost, "/api/educator/assignments", `{}`},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(nil, nil)
			h.SetFeatureGate(featureflags.StaticGate{tc.key: false})
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body)))
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			if rec.Header().Get("Retry-After") == "" {
				t.Fatal("disabled response omitted Retry-After")
			}
			if tc.key == featureflags.Scenes {
				// A refusal is never cached: replaying it from the browser for a
				// minute kept the book closed after the flag came back on.
				if rec.Header().Get("Cache-Control") != "no-store" || rec.Header().Get("Vary") != "Cookie" {
					t.Fatalf("scene refusal cache headers=%v", rec.Header())
				}
			}
		})
	}
}

func TestMemorizationReleaseFlagSitsAboveAdminEntitlementBypass(t *testing.T) {
	h := NewHandler(nil, gradeTestAuth{profile: &identitykit.Profile{ID: "admin", IsAdmin: true}})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Memorization: false})
	rec := httptest.NewRecorder()
	h.handleGetDueReviews(rec, httptest.NewRequest(http.MethodGet, "/api/reviews/due", nil))
	if rec.Code != http.StatusServiceUnavailable || rec.Header().Get("Retry-After") == "" {
		t.Fatalf("admin escaped release flag: status=%d headers=%v body=%s",
			rec.Code, rec.Header(), rec.Body.String())
	}
}

func TestMemorizationReleaseFlagStopsContinuityWritesAndReads(t *testing.T) {
	h := NewHandler(nil, gradeTestAuth{profile: &identitykit.Profile{ID: "learner"}})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Memorization: false})
	mux := http.NewServeMux()
	h.Register(mux)
	for _, tc := range []struct {
		method string
		path   string
	}{
		{http.MethodGet, "/api/reviews/due"},
		{http.MethodPost, "/api/reviews/grade"},
		{http.MethodGet, "/api/learning/fsrs-params"},
	} {
		t.Run(tc.method+" "+tc.path, func(t *testing.T) {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, strings.NewReader(`{}`)))
			if rec.Code != http.StatusServiceUnavailable || rec.Header().Get("Retry-After") == "" {
				t.Fatalf("status=%d headers=%v body=%s", rec.Code, rec.Header(), rec.Body.String())
			}
		})
	}
}

// The run-attestation handlers used to guard their release check with
// `h.flags != nil`, which inverted `featureflags.Enabled`'s contract: a handler
// whose gate was never injected skipped the check entirely instead of falling
// back to the catalog default. Those endpoints latch durable run evidence, and
// `run_attestation` is the one flag that is capability-backed, fail-closed and
// default-off — so it was the kill switch most able to silently stop applying.
func TestRunAttestationFailsClosedWithNoGateInjected(t *testing.T) {
	for _, path := range []string{
		"/api/learning/run-challenges",
		"/api/learning/verify-run-v2",
	} {
		t.Run(path, func(t *testing.T) {
			// Authenticated so the assertion cannot be satisfied by a 401 that says
			// nothing about the gate.
			h := NewHandler(&memoryRunChallengeStore{},
				gradeTestAuth{profile: entitledLearner("11111111-1111-4111-8111-111111111111")})
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path, strings.NewReader(`{}`)))
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("no gate injected but the endpoint answered status=%d body=%s",
					rec.Code, rec.Body.String())
			}
			// `Retry-After` is set only by requireReleaseFeature. Without this the
			// assertion also passes on the "run verification not configured" 503,
			// which would leave the release check itself unproven.
			if rec.Header().Get("Retry-After") == "" {
				t.Fatalf("the 503 was not the release refusal: body=%s", rec.Body.String())
			}
		})
	}
}

// releaseFlagRoute is one row of a drain policy: the request, the gate it runs
// under, and whether that gate must refuse it.
type releaseFlagRoute struct {
	method, path string
	gate         featureflags.StaticGate
	closed       bool
}

// isLearningReleaseRefusal is the whole refusal, not the status alone: the
// run routes have their own unrelated 503s ("run verification not
// configured", "entitlement service unavailable", "submissions unavailable").
func isLearningReleaseRefusal(rec *httptest.ResponseRecorder) bool {
	return rec.Code == http.StatusServiceUnavailable &&
		rec.Header().Get("Retry-After") == "60" &&
		strings.Contains(rec.Body.String(), "feature temporarily unavailable")
}

func assertReleaseDrain(t *testing.T, routes []releaseFlagRoute) {
	t.Helper()
	for _, route := range routes {
		t.Run(route.method+" "+route.path, func(t *testing.T) {
			h := NewHandler(nil, gradeTestAuth{profile: entitledLearner("11111111-1111-4111-8111-111111111111")})
			h.SetFeatureGate(route.gate)
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(route.method, route.path, strings.NewReader(`{}`)))
			if got := isLearningReleaseRefusal(rec); got != route.closed {
				t.Fatalf("gate=%v closed=%v but refusal=%v: status=%d retry-after=%q body=%s",
					route.gate, route.closed, got, rec.Code, rec.Header().Get("Retry-After"), rec.Body.String())
			}
		})
	}
}

// `code_runner` drains: nothing new executes, every record of a run that
// already happened stays reachable. run-challenges is default-off on
// `run_attestation`, so those rows hold that flag on to prove it is
// `code_runner` doing the refusing.
func TestCodeRunnerDrainsRunsAndKeepsRecords(t *testing.T) {
	off := featureflags.StaticGate{featureflags.CodeRunner: false, featureflags.RunAttestation: true}
	on := featureflags.StaticGate{featureflags.CodeRunner: true, featureflags.RunAttestation: true}
	assertReleaseDrain(t, []releaseFlagRoute{
		{http.MethodPost, "/api/learning/run-token", off, true},
		{http.MethodPost, "/api/learning/run-challenges", off, true},
		{http.MethodGet, "/api/learning/run-quota", off, false},
		{http.MethodPost, "/api/learning/verify-run-v2", off, false},
		{http.MethodPost, "/api/learning/submissions", off, false},
		{http.MethodGet, "/api/learning/submissions", off, false},
		{http.MethodGet, "/api/learning/submissions/x", off, false},
		// Control: the switch is not a permanent refusal.
		{http.MethodPost, "/api/learning/run-token", on, false},
		{http.MethodPost, "/api/learning/run-challenges", on, false},
	})
}

// `token_unlocks` freezes spending, not holdings: both wallet-debit unlock
// doors close, the balance read and the meter-only premium authorize stay up.
func TestTokenUnlocksFreezesSpendingNotHoldings(t *testing.T) {
	off := featureflags.StaticGate{featureflags.TokenUnlocks: false}
	on := featureflags.StaticGate{featureflags.TokenUnlocks: true}
	assertReleaseDrain(t, []releaseFlagRoute{
		{http.MethodPost, "/api/learning/tokens/spend", off, true},
		{http.MethodPost, "/api/learning/recall-dojo/two-sum/unlock", off, true},
		{http.MethodGet, "/api/learning/tokens", off, false},
		{http.MethodPost, "/api/learning/premium-operations/printable-packs/authorize", off, false},
		{http.MethodPost, "/api/learning/premium-operations/timed-assessments/grade", off, false},
		{http.MethodPost, "/api/learning/tokens/spend", on, false},
		{http.MethodPost, "/api/learning/recall-dojo/two-sum/unlock", on, false},
	})
}
