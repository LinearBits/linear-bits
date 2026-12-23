package profile

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type fakeTermsRecorder struct {
	calls []string
	err   error
}

func (f *fakeTermsRecorder) RecordTermsAcceptance(_ context.Context, profileID, surface string) (TermsAcceptance, error) {
	if f.err != nil {
		return TermsAcceptance{}, f.err
	}
	if !termsSurfaces[surface] {
		return TermsAcceptance{}, ErrInvalidTermsSurface
	}
	f.calls = append(f.calls, profileID+"|"+surface)
	return TermsAcceptance{Version: "2026-08-05", AcceptedAt: time.Date(2026, 10, 15, 9, 0, 0, 0, time.UTC), Surface: surface}, nil
}

func postTerms(t *testing.T, auth identitykit.Authenticator, recorder TermsRecorder, body string) *httptest.ResponseRecorder {
	t.Helper()
	var opts []HandlerOption
	if recorder != nil {
		opts = append(opts, WithTermsRecorder(recorder))
	}
	h := NewHandler(nil, auth, opts...)
	mux := http.NewServeMux()
	h.Register(mux)
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/profile/terms-acceptance", strings.NewReader(body)))
	return w
}

func TestTermsAcceptanceEndpointRecordsForTheSignedInMember(t *testing.T) {
	rec := &fakeTermsRecorder{}
	signedIn := profileUpdateAuth{profile: identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}}
	w := postTerms(t, signedIn, rec, `{"surface":"onboarding"}`)
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"version":"2026-08-05"`) {
		t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
	}
	if len(rec.calls) != 1 || rec.calls[0] != "11111111-1111-4111-8111-111111111111|onboarding" {
		t.Fatalf("recorded %v", rec.calls)
	}
	// An empty body means the profile surface.
	w = postTerms(t, signedIn, rec, ``)
	if w.Code != http.StatusOK || rec.calls[1] != "11111111-1111-4111-8111-111111111111|profile" {
		t.Fatalf("bare POST status=%d calls=%v", w.Code, rec.calls)
	}
	for _, surface := range []string{"billboard", "signup", "checkout"} {
		if w := postTerms(t, signedIn, rec, `{"surface":"`+surface+`"}`); w.Code != http.StatusBadRequest {
			t.Fatalf("surface %q status=%d, want 400", surface, w.Code)
		}
	}
	if w := postTerms(t, signedIn, rec, `{"accept":false}`); w.Code != http.StatusBadRequest {
		t.Fatalf("accept=false status=%d", w.Code)
	}
}

func TestTermsAcceptanceEndpointRefusesGuestsAndReportsStoreState(t *testing.T) {
	guest := profileUpdateAuth{profile: identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222", IsAnonymous: true}}
	if w := postTerms(t, guest, &fakeTermsRecorder{}, `{}`); w.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d", w.Code)
	}
	signedIn := profileUpdateAuth{profile: identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}}
	if w := postTerms(t, signedIn, nil, `{}`); w.Code != http.StatusServiceUnavailable {
		t.Fatalf("no recorder status=%d", w.Code)
	}
	if w := postTerms(t, signedIn, &fakeTermsRecorder{err: errors.New("db down")}, `{}`); w.Code != http.StatusInternalServerError {
		t.Fatalf("store failure status=%d", w.Code)
	}
}

func TestRecordTermsAcceptanceQueryStampsProfileAndHistoryTogether(t *testing.T) {
	for _, want := range []string{"insert into public.terms_acceptances", "update public.profiles", "legalTerms", "terms_version = ins.version"} {
		if !strings.Contains(recordTermsAcceptanceQuery, want) {
			t.Fatalf("query lacks %q", want)
		}
	}
	if (&Repository{}).db != nil {
		t.Fatal("unexpected")
	}
	if _, err := (&Repository{}).RecordTermsAcceptance(context.Background(), "p", "nope"); !errors.Is(err, ErrInvalidTermsSurface) {
		t.Fatalf("invalid surface err=%v", err)
	}
}

// The learner app re-prompts until profile.terms_version equals the version
// /api/config/site publishes, which comes from siteLayout.legalTerms (the block
// the Config workbench edits). Recording any other source loops the prompt.
func TestRecordedTermsVersionIsThePublishedOne(t *testing.T) {
	layout := strings.Index(currentTermsVersionSQL, "key = 'siteLayout'")
	legacy := strings.Index(currentTermsVersionSQL, "key = 'legalTerms'")
	if layout < 0 || !strings.Contains(currentTermsVersionSQL, "value->'legalTerms'->>'version'") {
		t.Fatalf("terms version ignores the published siteLayout.legalTerms: %s", currentTermsVersionSQL)
	}
	if legacy >= 0 && legacy < layout {
		t.Fatalf("the standalone legalTerms row must only be a fallback: %s", currentTermsVersionSQL)
	}
	if !strings.Contains(recordTermsAcceptanceQuery, currentTermsVersionSQL) {
		t.Fatal("recordTermsAcceptanceQuery does not record the published version")
	}
}
