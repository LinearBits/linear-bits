package reminders

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

type fakeDripOptOut struct {
	calls  []string
	known  string
	failed bool
}

func (f *fakeDripOptOut) OptOutByToken(_ context.Context, token string) (bool, error) {
	f.calls = append(f.calls, token)
	if f.failed {
		return false, context.DeadlineExceeded
	}
	return token == f.known, nil
}

func dripMux(store DripOptOutStore) *http.ServeMux {
	mux := http.NewServeMux()
	NewDripUnsubscribeHandler(store).Register(mux)
	return mux
}

func TestDripUnsubscribeGetOnlyConfirms(t *testing.T) {
	store := &fakeDripOptOut{known: "tok"}
	rec := httptest.NewRecorder()
	dripMux(store).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, DripUnsubscribePath+"?token=tok", nil))
	if rec.Code != http.StatusOK || len(store.calls) != 0 {
		t.Fatalf("GET status=%d calls=%v; a prefetch must not unsubscribe", rec.Code, store.calls)
	}
	body := rec.Body.String()
	if !strings.Contains(body, `action="`+DripUnsubscribePath+`"`) || !strings.Contains(body, "Stop getting-started emails") {
		t.Fatalf("confirmation page lacks the drip form: %s", body)
	}
	if strings.Contains(body, "review reminder") {
		t.Fatalf("drip page speaks about review reminders: %s", body)
	}
}

func TestDripUnsubscribePostOptsOutAndAnswersTheSameForAnyToken(t *testing.T) {
	store := &fakeDripOptOut{known: "tok"}
	mux := dripMux(store)
	post := func(token string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, DripUnsubscribePath, strings.NewReader(url.Values{"token": {token}}.Encode()))
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}
	good, unknown := post("tok"), post("nope")
	if good.Code != http.StatusOK || unknown.Code != http.StatusOK || good.Body.String() != unknown.Body.String() {
		t.Fatalf("a known and an unknown token must look alike: %d vs %d", good.Code, unknown.Code)
	}
	if got := strings.Join(store.calls, ","); got != "tok,nope" {
		t.Fatalf("calls = %s", got)
	}
}

func TestDripUnsubscribeRefusesWhatIsNotAConsentedPost(t *testing.T) {
	store := &fakeDripOptOut{known: "tok"}
	mux := dripMux(store)
	// A scanner POSTing the emailed URL without the RFC 8058 marker must not mutate.
	req := httptest.NewRequest(http.MethodPost, DripUnsubscribePath+"?token=tok", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest || len(store.calls) != 0 {
		t.Fatalf("status=%d calls=%v", rec.Code, store.calls)
	}
	// One-click carries the marker.
	req = httptest.NewRequest(http.MethodPost, DripUnsubscribePath+"?token=tok", strings.NewReader("List-Unsubscribe=One-Click"))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || len(store.calls) != 1 {
		t.Fatalf("one-click status=%d calls=%v", rec.Code, store.calls)
	}
	// A storage failure is reported as one, never as success.
	store.failed = true
	req = httptest.NewRequest(http.MethodPost, DripUnsubscribePath, strings.NewReader(url.Values{"token": {"tok"}}.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("failure status = %d", rec.Code)
	}
}

// No stored token holds a NUL or invalid UTF-8; sent to Postgres either failed
// the lookup (22021) and this public route answered 500. It never reaches the
// store now.
func TestDripUnsubscribeRefusesAMalformedToken(t *testing.T) {
	store := &fakeDripOptOut{known: "tok"}
	mux := dripMux(store)
	for _, token := range []string{"tok\x00", "tok\xff", strings.Repeat("t", maxUnsubscribeTokenBytes+1)} {
		req := httptest.NewRequest(http.MethodPost, DripUnsubscribePath, strings.NewReader(url.Values{"token": {token}}.Encode()))
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("token len %d: status=%d, want 400", len(token), rec.Code)
		}
	}
	if len(store.calls) != 0 {
		t.Fatalf("a malformed token reached the store: %q", store.calls)
	}
}
