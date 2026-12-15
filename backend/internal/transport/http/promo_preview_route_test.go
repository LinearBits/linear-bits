package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// The promo-code preview is public and every call names a candidate code, so
// it spends the token bucket: walking the code space has to be expensive.
func TestPromoCodePreviewUsesTokenRateLimit(t *testing.T) {
	mux := http.NewServeMux()
	mux.Handle("/api/", corsAPI([]string{"https://good.example"}, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}), 120, 5))
	ts := httptest.NewServer(mux)
	defer ts.Close()

	get := func(path string) int {
		res, err := http.Get(ts.URL + path)
		if err != nil {
			t.Fatalf("get %s: %v", path, err)
		}
		defer res.Body.Close()
		return res.StatusCode
	}

	for i := 0; i < 5; i++ {
		if code := get("/api/billing/promo-codes/GUESS1?plan_id=pro"); code != http.StatusOK {
			t.Fatalf("attempt %d returned %d, want 200 within the token budget", i, code)
		}
	}
	if code := get("/api/billing/promo-codes/GUESS2"); code != http.StatusTooManyRequests {
		t.Fatalf("6th attempt returned %d, want 429", code)
	}
	if code := get("/api/billing/catalog"); code != http.StatusOK {
		t.Fatalf("general read returned %d after the token bucket was spent, want 200", code)
	}
}
