package profile

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"golang.org/x/time/rate"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type lookupAuth struct{ caller *identitykit.Profile }

func (a lookupAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.caller, 0, ""
}

type lookupStore struct {
	integrationStore
	byIDs      []identitykit.Profile
	byIDsCalls int
	byIDCalls  int
}

func (s *lookupStore) ProfilesByIDs(context.Context, []string) ([]identitykit.Profile, error) {
	s.byIDsCalls++
	return s.byIDs, nil
}

func (s *lookupStore) ProfileByID(context.Context, string) (*identitykit.Profile, error) {
	s.byIDCalls++
	return nil, nil
}

func serveLookup(t *testing.T, h *Handler, target string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, target, nil))
	return rec
}

func TestGetProfilesRequiresSignedInCaller(t *testing.T) {
	ids := "11111111-1111-4111-8111-111111111111,22222222-2222-4222-8222-222222222222"

	for _, test := range []struct {
		name   string
		caller *identitykit.Profile
	}{
		{name: "anonymous session", caller: &identitykit.Profile{ID: "guest", IsAnonymous: true}},
		{name: "no session", caller: nil},
	} {
		t.Run(test.name, func(t *testing.T) {
			store := &lookupStore{}
			h := &Handler{repo: store, auth: lookupAuth{caller: test.caller}}
			rec := serveLookup(t, h, "/api/profiles?ids="+ids)
			if rec.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want 401: %s", rec.Code, rec.Body.String())
			}
			if store.byIDsCalls != 0 {
				t.Fatal("bulk lookup reached the store")
			}
		})
	}
}

func TestGetProfilesKeepsResponseShapeForSignedInCallers(t *testing.T) {
	store := &lookupStore{byIDs: []identitykit.Profile{{
		ID: "11111111-1111-4111-8111-111111111111", DisplayName: "Ada",
		AvatarSeed: "seed", XP: 12, Level: 2, Email: "ada@example.com", IsAdmin: true,
	}}}
	h := &Handler{repo: store, auth: lookupAuth{caller: &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}}}

	rec := serveLookup(t, h, "/api/profiles?ids=11111111-1111-4111-8111-111111111111")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	var out []PublicProfile
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if len(out) != 1 || out[0].DisplayName != "Ada" || out[0].XP != 12 {
		t.Fatalf("unexpected payload: %s", rec.Body.String())
	}
}

func TestGetProfileRejectsMalformedID(t *testing.T) {
	store := &lookupStore{}
	h := &Handler{repo: store, auth: lookupAuth{caller: &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111"}}}

	rec := serveLookup(t, h, "/api/profiles/not-a-uuid")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
	}
	if store.byIDCalls != 0 {
		t.Fatal("a malformed id reached the store")
	}
}

func TestProfileLookupsShareAPerIPRateLimit(t *testing.T) {
	store := &lookupStore{}
	h := NewHandler(store, lookupAuth{caller: &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}})
	// Tiny burst + slow refill so the test does not need dozens of requests.
	h.lookupLimit = &profileLookupLimiter{
		entries: make(map[string]*lookupLimiterEntry),
		limit:   rate.Every(time.Hour),
		burst:   2,
		window:  time.Hour,
	}

	id := "11111111-1111-4111-8111-111111111111"
	for i := 0; i < 2; i++ {
		rec := serveLookup(t, h, "/api/profiles/"+id)
		// Not found is fine — the limiter runs before the store miss.
		if rec.Code == http.StatusTooManyRequests {
			t.Fatalf("request %d was rate limited early: %s", i, rec.Body.String())
		}
	}
	rec := serveLookup(t, h, "/api/profiles?ids="+id)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("status = %d, want 429 after burst exhausted: %s", rec.Code, rec.Body.String())
	}
	if store.byIDsCalls != 0 {
		t.Fatal("bulk lookup reached the store after the shared bucket emptied")
	}
}

func TestGetProfilesRejectsMalformedID(t *testing.T) {
	store := &lookupStore{}
	h := &Handler{repo: store, auth: lookupAuth{caller: &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}}}

	rec := serveLookup(t, h, "/api/profiles?ids=11111111-1111-4111-8111-111111111111,abc")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400: %s", rec.Code, rec.Body.String())
	}
	if store.byIDsCalls != 0 {
		t.Fatal("a malformed id reached the store")
	}
}

func TestProfileLookupLimiterEvictsOldestEntryInsteadOfStarvingNewCallers(t *testing.T) {
	limiter := &profileLookupLimiter{
		entries: make(map[string]*lookupLimiterEntry),
		maxSize: 4,
		limit:   rate.Every(time.Hour),
		burst:   1,
		window:  time.Hour,
	}
	// Fill the table and drain each synthetic IP's single-request burst.
	for i := 0; i < 4; i++ {
		ip := "198.51.100." + string(rune('1'+i))
		if !limiter.allow(ip) {
			t.Fatalf("initial allow(%s) = false", ip)
		}
	}
	// Distinct newly arriving callers must each get their own fresh bucket via oldest-entry eviction
	// rather than sharing a single drained overflow bucket.
	for i := 0; i < 6; i++ {
		ip := "203.0.113." + string(rune('1'+i))
		if !limiter.allow(ip) {
			t.Fatalf("fresh caller %s was starved by table eviction/overflow", ip)
		}
	}
	if len(limiter.entries) > 4 {
		t.Fatalf("entries grew past maxSize: %d", len(limiter.entries))
	}
}

func BenchmarkProfileLookupLimiterAllowHit(b *testing.B) {
	limiter := newProfileLookupLimiter()
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		_ = limiter.allow("203.0.113.10")
	}
}

func BenchmarkProfileLookupLimiterAllowEviction(b *testing.B) {
	limiter := &profileLookupLimiter{
		entries: make(map[string]*lookupLimiterEntry, 256),
		maxSize: 256,
		limit:   rate.Every(time.Hour),
		burst:   1,
		window:  time.Hour,
	}
	ips := make([]string, 512)
	for i := range ips {
		ips[i] = "198.51.100." + strconv.Itoa(i%250) + "." + strconv.Itoa(i/250)
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		_ = limiter.allow(ips[i%len(ips)])
	}
}
