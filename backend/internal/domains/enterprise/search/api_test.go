package search

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/extcontract"
)

type stubAuth struct {
	profile *identitykit.Profile
	code    int
	msg     string
}

func (s stubAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return s.profile, s.code, s.msg
}

type stubStore struct {
	hits []Hit
	err  error
	saw  struct {
		owner string
		q     string
		limit int
	}
}

func (s *stubStore) Search(_ context.Context, ownerID, query string, limit int) ([]Hit, error) {
	s.saw.owner = ownerID
	s.saw.q = query
	s.saw.limit = limit
	return s.hits, s.err
}

func TestRegister(t *testing.T) {
	mux := http.NewServeMux()
	h := &Handler{}
	h.Register(mux)
}

// linear_job.* is owned by linear-pad-jobs and gets dropped from this database
// after the Jobs cutover, so querying it here would turn every signed-in search
// into a 500.
func TestSearchSQLDoesNotQueryJobsSchema(t *testing.T) {
	sqlText, ok := buildSearchSQL("")
	if !ok {
		t.Fatal("buildSearchSQL returned no query for empty scope")
	}
	if strings.Contains(sqlText, "linear_job.") {
		t.Fatal("searchSQL references linear_job.*, which this service no longer owns")
	}
}

func TestHandleSearchRequiresSignIn(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{
		profile: &identitykit.Profile{ID: "guest", IsAnonymous: true},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/search?q=comcast", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestHandleSearchRejectsUnwiredAuthAndBlankProfileID(t *testing.T) {
	for name, h := range map[string]*Handler{
		"nil auth": NewHandler(&stubStore{}, nil),
		"blank id": NewHandler(&stubStore{}, stubAuth{profile: &identitykit.Profile{ID: "  "}}),
	} {
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/search?q=comcast", nil))
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("%s: status = %d, want 401", name, rec.Code)
		}
	}
}

func TestHandleSearchShortQuery(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{
		profile: &identitykit.Profile{ID: "user-1", IsAnonymous: false},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/search?q=a", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	var body struct {
		Hits []Hit `json:"hits"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if len(body.Hits) != 0 {
		t.Fatalf("hits = %v, want empty", body.Hits)
	}
	if store.saw.q != "" {
		t.Fatalf("store should not be called for short query")
	}
}

func TestHandleSearchOwnerScoped(t *testing.T) {
	store := &stubStore{
		hits: []Hit{{Kind: "plan", ID: "p1", Title: "Comcast prep", Score: 0.8}},
	}
	h := NewHandler(store, stubAuth{
		profile: &identitykit.Profile{ID: "user-42", IsAnonymous: false},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/search?q=comcast&limit=5", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if store.saw.owner != "user-42" || store.saw.q != "comcast" || store.saw.limit != 5 {
		t.Fatalf("store saw %+v", store.saw)
	}
	var body struct {
		Hits []Hit `json:"hits"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if len(body.Hits) != 1 || body.Hits[0].ID != "p1" {
		t.Fatalf("hits = %+v", body.Hits)
	}
}

func TestHandleSearchJobsScopeIncludesInterviewSessions(t *testing.T) {
	store := &stubStore{hits: []Hit{
		{Kind: "interview", Category: "jobs", ID: "i1", Title: "Comcast loop", Score: 0.9},
		{Kind: "plan", Category: "learn", ID: "p1", Title: "Comcast prep", Score: 0.8},
	}}
	h := NewHandler(store, stubAuth{profile: &identitykit.Profile{ID: "user-42"}})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/search?q=comcast&scope=jobs", nil))
	var body struct {
		Hits []Hit `json:"hits"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if len(body.Hits) != 1 || body.Hits[0].ID != "i1" {
		t.Fatalf("scope=jobs hits = %+v, want the interview session only", body.Hits)
	}
}

// Postgres text parameters reject NUL and invalid UTF-8 outright, so a query
// carrying either used to reach the store and come back as a 500 that any
// signed-in caller could produce at will.
func TestHandleSearchRejectsQueriesPostgresCannotStore(t *testing.T) {
	for name, rawQuery := range map[string]string{
		"nul":                  "q=ab%00cd",
		"nul after trim":       "q=%20ab%00",
		"invalid utf-8":        "q=ab%FFcd",
		"lone continuation":    "q=%80%80%80",
		"truncated multi-byte": "q=ab%C3",
	} {
		t.Run(name, func(t *testing.T) {
			store := &stubStore{}
			h := NewHandler(store, stubAuth{profile: &identitykit.Profile{ID: "user-1"}})
			mux := http.NewServeMux()
			h.Register(mux)

			req := httptest.NewRequest(http.MethodGet, "/api/search", nil)
			req.URL.RawQuery = rawQuery
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400 (body=%s)", rec.Code, rec.Body.String())
			}
			if store.saw.owner != "" {
				t.Fatalf("an unstorable query reached the store: %q", store.saw.q)
			}
		})
	}
}

// A query is a few words. An unbounded one is forwarded to websearch_to_tsquery
// and re-tokenised into trigrams for every candidate row.
func TestHandleSearchCapsTheQueryOnARuneBoundary(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{profile: &identitykit.Profile{ID: "user-1"}})
	mux := http.NewServeMux()
	h.Register(mux)

	// Two-byte runes behind a one-byte prefix: a byte cap would land mid-rune.
	long := "a" + strings.Repeat("é", 450_000)
	req := httptest.NewRequest(http.MethodGet, "/api/search", nil)
	req.URL.RawQuery = url.Values{"q": {long}}.Encode()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if !utf8.ValidString(store.saw.q) {
		t.Fatalf("capped query is not valid UTF-8: %q", store.saw.q[len(store.saw.q)-4:])
	}
	if got := utf8.RuneCountInString(store.saw.q); got != maxQueryRunes {
		t.Fatalf("query forwarded with %d runes, want the %d-rune cap", got, maxQueryRunes)
	}
	if !strings.HasPrefix(store.saw.q, "aéé") {
		t.Fatalf("the cap kept the wrong end of the query: %.20q", store.saw.q)
	}
}

func TestHandleSearchLeavesOrdinaryQueriesAlone(t *testing.T) {
	store := &stubStore{}
	h := NewHandler(store, stubAuth{profile: &identitykit.Profile{ID: "user-1"}})
	mux := http.NewServeMux()
	h.Register(mux)

	for _, q := range []string{"comcast prep", "  trim me  ", "naïve café 猫", strings.Repeat("x", maxQueryRunes)} {
		req := httptest.NewRequest(http.MethodGet, "/api/search", nil)
		req.URL.RawQuery = url.Values{"q": {q}}.Encode()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK || store.saw.q != strings.TrimSpace(q) {
			t.Fatalf("q=%q -> status %d, store saw %q", q, rec.Code, store.saw.q)
		}
	}
}

type fakeModuleSearcher struct{}

func (fakeModuleSearcher) Name() string { return "study-journal" }

func (fakeModuleSearcher) Search(_ context.Context, profileID, query string, _ int) ([]extcontract.SearchHit, error) {
	return []extcontract.SearchHit{
		{
			Kind:     "journal_entry",
			ID:       "two-sum",
			Title:    "Journal: two-sum (" + profileID + ")",
			Subtitle: query,
			URL:      "/ext/study-journal?item=two-sum",
			Score:    0.9,
		},
	}, nil
}

func TestHandleSearchIncludesDynamicModuleSearchers(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{profile: &identitykit.Profile{ID: "user-1"}})
	h.AddModuleSearcher(fakeModuleSearcher{})
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/search?q=hash", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Hits []Hit `json:"hits"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if len(body.Hits) != 1 || body.Hits[0].Category != "study-journal" || body.Hits[0].ID != "two-sum" {
		t.Fatalf("hits = %+v", body.Hits)
	}
}

func TestFilterHitsStrictModeIsolation(t *testing.T) {
	hits := []Hit{
		{Kind: "erp_order", ID: "o1", Title: "Order 101"},
		{Kind: "erp_document", ID: "d1", Title: "Docs handbook"},
		{Kind: "erp_ticket", ID: "t1", Title: "ERP ticket"},
		{Kind: "job_application", ID: "j1", Title: "Acme Engineer"},
		{Kind: "resume", ID: "r1", Title: "Principal CV"},
		{Kind: "plan", ID: "p1", Title: "DP Sprint"},
		{Kind: "canvas", ID: "c1", Title: "Pairing board"},
		{Kind: "journal_entry", Category: "study-journal", ID: "sj1", Title: "Two sum note"},
	}

	assertKinds := func(scope string, want ...string) {
		t.Helper()
		got := filterHits(hits, scope)
		if len(got) != len(want) {
			t.Fatalf("scope=%q got %d hits (%+v), want %v", scope, len(got), got, want)
		}
		for i, k := range want {
			if got[i].Kind != k {
				t.Fatalf("scope=%q hit[%d].Kind = %q, want %q", scope, i, got[i].Kind, k)
			}
		}
	}

	assertKinds("erp", "erp_order", "erp_document", "erp_ticket")
	assertKinds("jobs", "job_application", "resume")
	assertKinds("learn", "plan", "canvas", "journal_entry")
}
