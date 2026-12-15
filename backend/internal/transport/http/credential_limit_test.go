package server

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
)

// Signup answers differently for an address that already has an account — it
// cannot do otherwise while signup logs you straight in — so the defence against
// enumeration (and against password spraying on login) is that attempts are
// expensive. Both endpoints get a tighter bucket than the general API budget.
func TestSignupAndLoginShareATighterCredentialRateLimit(t *testing.T) {
	allowed := []string{"https://good.example"}
	mux := http.NewServeMux()
	mux.Handle("/api/", corsAPI(allowed, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}), 120, 30))
	ts := httptest.NewServer(mux)
	defer ts.Close()

	post := func(path string) int {
		req, err := http.NewRequest(http.MethodPost, ts.URL+path, nil)
		if err != nil {
			t.Fatalf("new request: %v", err)
		}
		req.Header.Set("Origin", allowed[0])
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatalf("post %s: %v", path, err)
		}
		defer res.Body.Close()
		return res.StatusCode
	}

	budget := auth.PerReplicaLimit(credentialRequestsPerMinute)
	for i := 0; i < budget; i++ {
		if code := post("/api/auth/signup"); code != http.StatusOK {
			t.Fatalf("signup request %d returned %d, want 200 within the budget", i, code)
		}
	}
	if code := post("/api/auth/signup"); code != http.StatusTooManyRequests {
		t.Fatalf("signup past the budget returned %d, want 429", code)
	}
	if code := post("/api/auth/login"); code != http.StatusTooManyRequests {
		t.Fatalf("login past the budget returned %d, want 429", code)
	}

	// Exhausting credential attempts must not lock the user out of the app.
	if code := post("/api/profiles/me"); code != http.StatusOK {
		t.Fatalf("unrelated API request returned %d, want 200", code)
	}
	// Guest sign-in keeps its own separate allowance.
	if code := post("/api/auth/guest"); code != http.StatusOK {
		t.Fatalf("guest sign-in returned %d, want 200 from its own bucket", code)
	}
}
