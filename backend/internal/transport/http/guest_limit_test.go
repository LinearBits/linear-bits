package server

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
)

// Guest sign-in mints a profile row with no credential, so it gets a tighter
// budget than the general API allowance it used to share.
func TestGuestSignInHasItsOwnTighterRateLimit(t *testing.T) {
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

	budget := auth.PerReplicaLimit(guestSignInsPerMinute)
	for i := 0; i < budget; i++ {
		if code := post("/api/auth/guest"); code != http.StatusOK {
			t.Fatalf("guest request %d returned %d, want 200 within the budget", i, code)
		}
	}
	if code := post("/api/auth/guest"); code != http.StatusTooManyRequests {
		t.Fatalf("guest request past the budget returned %d, want 429", code)
	}
	// The tighter bucket must not spend the general API budget.
	if code := post("/api/profiles/me"); code != http.StatusOK {
		t.Fatalf("unrelated API request returned %d, want 200", code)
	}
}
