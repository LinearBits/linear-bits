package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// The unsubscribe page is rendered by this API and posts back to itself, so the
// browser sends the API's own host as Origin. That host is not in
// ALLOWED_ORIGINS (which lists the frontend), so the general allowlist would
// 403 the only button a reminder email links to.
func TestReminderUnsubscribePostSurvivesForeignOrigin(t *testing.T) {
	allowed := []string{"https://good.example"}
	mux := http.NewServeMux()
	mux.Handle("/api/", corsAPI(allowed, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}), 120, 30))
	ts := httptest.NewServer(mux)
	defer ts.Close()

	// Every emailed unsubscribe link renders the same self-posting form: the
	// review digest, the onboarding drip, and the optional product/progress mail.
	for _, path := range []string{
		"/api/learning-reminders/unsubscribe",
		"/api/learning-drip/unsubscribe",
		"/api/learning-email/unsubscribe",
	} {
		req, err := http.NewRequest(http.MethodPost, ts.URL+path, strings.NewReader("token=abc"))
		if err != nil {
			t.Fatalf("new request: %v", err)
		}
		// The form page lives on the API host, not on the allowlisted frontend.
		req.Header.Set("Origin", ts.URL)
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatalf("post %s: %v", path, err)
		}
		res.Body.Close()
		if res.StatusCode != http.StatusOK {
			t.Fatalf("unsubscribe post %s returned %d, want 200", path, res.StatusCode)
		}
	}
}

// A cross-site POST to any other unsafe route must still be rejected — the
// exemption above is for one token-bearing route, not a hole in the allowlist.
func TestForeignOriginStillRejectedOnOtherAPIWrites(t *testing.T) {
	allowed := []string{"https://good.example"}
	mux := http.NewServeMux()
	mux.Handle("/api/", corsAPI(allowed, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}), 120, 30))
	ts := httptest.NewServer(mux)
	defer ts.Close()

	req, err := http.NewRequest(http.MethodPost, ts.URL+"/api/progress/attempts", nil)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.Header.Set("Origin", "https://evil.example")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("post: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusForbidden {
		t.Fatalf("cross-site write returned %d, want 403", res.StatusCode)
	}
}

// The unsubscribe token is a secret in a URL, so the route spends the stricter
// token bucket rather than the general API allowance.
func TestReminderUnsubscribeUsesTokenRateLimit(t *testing.T) {
	allowed := []string{"https://good.example"}
	mux := http.NewServeMux()
	mux.Handle("/api/", corsAPI(allowed, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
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
		if code := get("/api/learning-reminders/unsubscribe?token=abc"); code != http.StatusOK {
			t.Fatalf("attempt %d returned %d, want 200 within the token budget", i, code)
		}
	}
	if code := get("/api/learning-reminders/unsubscribe?token=abc"); code != http.StatusTooManyRequests {
		t.Fatalf("6th attempt returned %d, want 429", code)
	}
	// The general API budget is untouched by a spent token bucket.
	if code := get("/api/learning-reminders/preferences"); code != http.StatusOK {
		t.Fatalf("preferences read returned %d, want 200", code)
	}
}
