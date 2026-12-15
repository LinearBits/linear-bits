package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// A match result is self-reported and a win awards XP, so on the general API
// allowance one signed-in session could post 120 wins a minute. Each session gets
// a budget no person can play past, counted per session so classmates behind one
// NAT neither share it nor spend each other's.
func TestMatchSubmissionsAreBudgetedPerSession(t *testing.T) {
	allowed := []string{"https://good.example"}
	mux := http.NewServeMux()
	mux.Handle("/api/", corsAPI(allowed, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}), 120, 30))
	ts := httptest.NewServer(mux)
	defer ts.Close()

	post := func(path, session string) int {
		req, err := http.NewRequest(http.MethodPost, ts.URL+path, nil)
		if err != nil {
			t.Fatalf("new request: %v", err)
		}
		req.Header.Set("Origin", allowed[0])
		req.AddCookie(&http.Cookie{Name: "linear_pad_session", Value: session})
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatalf("post %s: %v", path, err)
		}
		defer res.Body.Close()
		return res.StatusCode
	}

	for i := 0; i < matchSubmitsPerMinute; i++ {
		if code := post("/api/matches", "session-a"); code != http.StatusOK {
			t.Fatalf("submit %d returned %d, want 200 within the budget", i, code)
		}
	}
	if code := post("/api/matches", "session-a"); code != http.StatusTooManyRequests {
		t.Fatalf("submit past the budget returned %d, want 429", code)
	}
	// Another session on the same address keeps its own budget.
	if code := post("/api/matches", "session-b"); code != http.StatusOK {
		t.Fatalf("a second session returned %d, want 200", code)
	}
	// And the tighter bucket must not spend the general API budget.
	if code := post("/api/progress/attempts", "session-a"); code != http.StatusOK {
		t.Fatalf("unrelated API request returned %d, want 200", code)
	}
}
