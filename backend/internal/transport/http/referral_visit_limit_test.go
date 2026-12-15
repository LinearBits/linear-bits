package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// Referral visits are public writes, so they get their own per-address bucket;
// exhausting it must not lock the visitor out of the rest of the API.
func TestReferralVisitHasItsOwnRateLimit(t *testing.T) {
	allowed := []string{"https://good.example"}
	mux := http.NewServeMux()
	mux.Handle("/api/", corsAPI(allowed, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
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

	for i := 0; i < referralVisitsPerMinute; i++ {
		if code := post("/api/referrals/visit"); code != http.StatusNoContent {
			t.Fatalf("visit %d returned %d, want 204 within the budget", i, code)
		}
	}
	if code := post("/api/referrals/visit"); code != http.StatusTooManyRequests {
		t.Fatalf("visit past the budget returned %d, want 429", code)
	}
	if code := post("/api/referrals/claim"); code != http.StatusNoContent {
		t.Fatalf("unrelated API request returned %d, want it on the general budget", code)
	}
}
