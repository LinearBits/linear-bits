package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// The gift-invitation preview answers to a bearer token in the query string
// with no session, so it spends the stricter token bucket rather than the
// general read budget.
func TestCompPreviewUsesTokenRateLimit(t *testing.T) {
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
		if code := get("/api/comps/preview?token=guess"); code != http.StatusOK {
			t.Fatalf("attempt %d returned %d, want 200 within the token budget", i, code)
		}
	}
	if code := get("/api/comps/preview?token=guess"); code != http.StatusTooManyRequests {
		t.Fatalf("6th attempt returned %d, want 429", code)
	}
	if code := get("/api/learning-reminders/preferences"); code != http.StatusOK {
		t.Fatalf("general read returned %d after the token bucket was spent, want 200", code)
	}
}

// Redeeming a gift carries the invitation token in the body. It needs an
// account, but each guess still spends the token bucket, not the write budget.
func TestCompRedeemUsesTokenRateLimit(t *testing.T) {
	mux := http.NewServeMux()
	mux.Handle("/api/", corsAPI([]string{"https://good.example"}, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}), 120, 5))
	ts := httptest.NewServer(mux)
	defer ts.Close()

	post := func(path string) int {
		req, err := http.NewRequest(http.MethodPost, ts.URL+path, strings.NewReader(`{"token":"guess"}`))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Origin", "https://good.example")
		req.Header.Set("Content-Type", "application/json")
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatalf("post %s: %v", path, err)
		}
		defer res.Body.Close()
		return res.StatusCode
	}

	for i := 0; i < 5; i++ {
		if code := post("/api/comps/redeem"); code != http.StatusOK {
			t.Fatalf("attempt %d returned %d, want 200 within the token budget", i, code)
		}
	}
	if code := post("/api/comps/redeem"); code != http.StatusTooManyRequests {
		t.Fatalf("6th attempt returned %d, want 429", code)
	}
}
