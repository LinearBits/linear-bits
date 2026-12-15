package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// Crash beacons are unauthenticated and fire from a page that is already
// misbehaving, so they get their own tight bucket rather than the general API
// allowance — and spending it must not lock the visitor out of the app.
func TestClientErrorBeaconHasItsOwnTighterRateLimit(t *testing.T) {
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

	for i := 0; i < 20; i++ {
		if code := post("/api/client-errors"); code != http.StatusOK {
			t.Fatalf("beacon %d returned %d, want 200 within the budget", i, code)
		}
	}
	if code := post("/api/client-errors"); code != http.StatusTooManyRequests {
		t.Fatalf("21st beacon returned %d, want 429", code)
	}
	if code := post("/api/progress/attempts"); code != http.StatusOK {
		t.Fatalf("unrelated API request returned %d, want 200", code)
	}
}
