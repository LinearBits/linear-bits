package content

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type blockingCatalogStore struct {
	*stubStore
	calls   atomic.Int32
	started chan struct{}
	release chan struct{}
}

func (s *blockingCatalogStore) ContentCatalog(ctx context.Context) ([]ContentCourse, error) {
	s.calls.Add(1)
	select {
	case s.started <- struct{}{}:
	default:
	}
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-s.release:
		return s.courses, nil
	}
}

func testCatalog(id string) []ContentCourse {
	return []ContentCourse{{
		ID: id, Title: id, Group: "test", Family: "test", Topics: []ContentTopic{},
	}}
}

func serveCatalog(t *testing.T, h *Handler, ifNoneMatch string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil)
	if ifNoneMatch != "" {
		req.Header.Set("If-None-Match", ifNoneMatch)
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestCatalogETagTracksRepresentationAcrossCacheLifetimes(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)

	first := serveCatalog(t, NewHandler(&stubStore{courses: testCatalog("first")}, stubAuth{}), "")
	firstETag := first.Header().Get("ETag")
	if first.Code != http.StatusOK || firstETag == "" {
		t.Fatalf("first catalog = status %d etag %q", first.Code, firstETag)
	}
	if got := first.Header().Get("Cache-Control"); got != "public, max-age=300" {
		t.Fatalf("Cache-Control = %q", got)
	}
	if !strings.Contains(first.Header().Get("Vary"), "Cookie") {
		t.Fatalf("Vary = %q, want Cookie", first.Header().Get("Vary"))
	}

	// A process restart begins with an empty in-memory snapshot and the same
	// generation number. A generation-only validator would incorrectly return
	// 304 here even though the database representation changed while offline.
	catalogSnapshotCache.Store(nil)
	secondHandler := NewHandler(&stubStore{courses: testCatalog("second")}, stubAuth{})
	second := serveCatalog(t, secondHandler, firstETag)
	secondETag := second.Header().Get("ETag")
	if second.Code != http.StatusOK || secondETag == "" || secondETag == firstETag {
		t.Fatalf(
			"changed catalog = status %d etag %q, previous %q",
			second.Code,
			secondETag,
			firstETag,
		)
	}
	if !strings.Contains(second.Body.String(), `"id":"second"`) {
		t.Fatalf("changed catalog body = %s", second.Body.String())
	}

	unchanged := serveCatalog(t, secondHandler, "W/"+secondETag)
	if unchanged.Code != http.StatusNotModified || unchanged.Body.Len() != 0 {
		t.Fatalf("unchanged catalog = status %d body %q", unchanged.Code, unchanged.Body.String())
	}
}

func TestCatalogResponseReusesSerializedPayload(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	h := NewHandler(&stubStore{courses: testCatalog("cached")}, stubAuth{})

	first, err := h.catalogResponseView(t.Context(), nil, false)
	if err != nil {
		t.Fatal(err)
	}
	second, err := h.catalogResponseView(t.Context(), nil, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(first.payload) == 0 || &first.payload[0] != &second.payload[0] {
		t.Fatal("serialized catalog payload was rebuilt instead of reused")
	}
	if first.etag == "" || first.etag != second.etag {
		t.Fatalf("etag was not reused: %q then %q", first.etag, second.etag)
	}
}

func TestCatalogResponseRefreshSurvivesInitiatorCancellation(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	store := &blockingCatalogStore{
		stubStore: &stubStore{courses: testCatalog("shared")},
		started:   make(chan struct{}, 1),
		release:   make(chan struct{}),
	}
	h := NewHandler(store, stubAuth{})
	initiatorCtx, cancelInitiator := context.WithCancel(context.Background())
	initiatorDone := make(chan error, 1)
	go func() {
		_, err := h.catalogResponseView(initiatorCtx, nil, false)
		initiatorDone <- err
	}()

	select {
	case <-store.started:
	case <-time.After(time.Second):
		t.Fatal("catalog response build did not start")
	}
	followerDone := make(chan error, 1)
	go func() {
		_, err := h.catalogResponseView(context.Background(), nil, false)
		followerDone <- err
	}()
	cancelInitiator()
	select {
	case err := <-initiatorDone:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("initiator error = %v, want context canceled", err)
		}
	case <-time.After(time.Second):
		t.Fatal("canceled initiator remained attached to the response build")
	}

	close(store.release)
	select {
	case err := <-followerDone:
		if err != nil {
			t.Fatalf("follower inherited initiator cancellation: %v", err)
		}
	case <-time.After(time.Second):
		t.Fatal("follower did not receive the shared response")
	}
	if calls := store.calls.Load(); calls != 1 {
		t.Fatalf("catalog scans = %d, want 1", calls)
	}
}

// A signed-in catalog is revalidated on every read: a browser that kept it for
// a minute showed every Pro card locked right after checkout or a token unlock.
// Its validator hashes the viewer's own payload, so a 304 never stands in for a
// different representation.
func TestSignedInCatalogIsPrivateAndRevalidatedEveryRead(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)

	h := NewHandler(
		&stubStore{courses: testCatalog("signed-in")},
		stubAuth{profile: &identitykit.Profile{ID: "profile-1"}},
	)
	rec := serveCatalog(t, h, `"catalog-from-anonymous-session"`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "private, no-cache" {
		t.Fatalf("Cache-Control = %q", got)
	}
	etag := rec.Header().Get("ETag")
	if etag == "" {
		t.Fatal("signed-in catalog must carry a payload validator")
	}
	if !strings.Contains(rec.Header().Get("Vary"), "Cookie") {
		t.Fatalf("Vary = %q, want Cookie", rec.Header().Get("Vary"))
	}
	if again := serveCatalog(t, h, etag); again.Code != http.StatusNotModified || again.Body.Len() != 0 {
		t.Fatalf("unchanged signed-in catalog = status %d body %q", again.Code, again.Body.String())
	}
}

func TestETagMatchesWildcardAndWeakValidators(t *testing.T) {
	const etag = `"catalog-abc"`
	for _, header := range []string{`*`, etag, `W/"catalog-abc"`, `"other", W/"catalog-abc"`} {
		if !etagMatches(header, etag) {
			t.Fatalf("etagMatches(%q, %q) = false", header, etag)
		}
	}
	if etagMatches(`"catalog-ab"`, etag) {
		t.Fatal("partial validator matched")
	}
}

func catalogItemsFrom(t *testing.T, rec *httptest.ResponseRecorder) map[string]ContentItem {
	t.Helper()
	var courses []ContentCourse
	if err := json.Unmarshal(rec.Body.Bytes(), &courses); err != nil {
		t.Fatalf("decode catalog: %v", err)
	}
	return catalogItemsByID(courses)
}

// The curated free set makes the HTTP cache load-bearing in a way the positional
// rule never did. Before, the gate reached guests only, so a signed-in free
// account saw the same fully-open catalog as everyone else. Now guest and free
// paint DIFFERENT catalogs — a guest may practise only the taste problem, a free
// account the whole curated list — and the guest representation is the one
// served `public` with an ETag. If the two shared a cache key, a shared cache
// could hand a guest the free-account paint and quietly unlock practice.
//
// Three things keep them apart, and this pins all three: `Vary: Cookie` (auth is
// cookie-only — see auth.Handler.ProfileFromRequest), the signed-in branch being
// `private`, and every ETag being a hash of the painted payload rather than a
// catalog generation number.
func TestCuratedFreeSetKeepsGuestAndFreeCatalogsOffOneCacheKey(t *testing.T) {
	guest := serveCatalog(t, freeSetHandler(t, curatedSet(), freeSetGuest), "")
	if guest.Code != http.StatusOK {
		t.Fatalf("guest status = %d body = %s", guest.Code, guest.Body.String())
	}
	free := serveCatalog(t, freeSetHandler(t, curatedSet(), freeSetFree), "")
	if free.Code != http.StatusOK {
		t.Fatalf("free status = %d body = %s", free.Code, free.Body.String())
	}

	// The premise. p1 is curated (rank 1) but outside the one-problem taste
	// window, so it is exactly the item whose lock differs by audience. If this
	// ever stops differing the rest of the test is vacuous.
	guestItems, freeItems := catalogItemsFrom(t, guest), catalogItemsFrom(t, free)
	if !guestItems["p1"].Locked {
		t.Fatal("guest must not practise p1: it is curated but past the taste window")
	}
	if freeItems["p1"].Locked {
		t.Fatal("a signed-in free account must practise the whole curated list, including p1")
	}
	if guest.Body.String() == free.Body.String() {
		t.Fatal("guest and free catalogs are byte-identical; the cache test proves nothing")
	}

	// Only the guest paint is shareable, and it carries a validator.
	if got := guest.Header().Get("Cache-Control"); got != "public, max-age=300" {
		t.Fatalf("guest Cache-Control = %q", got)
	}
	guestETag := guest.Header().Get("ETag")
	if guestETag == "" {
		t.Fatal("guest catalog must carry an ETag")
	}
	// The free paint must never enter a shared cache, and its validator hashes
	// its own bytes, so it can never confirm the guest paint (or the reverse).
	if got := free.Header().Get("Cache-Control"); got != "private, no-cache" {
		t.Fatalf("signed-in free Cache-Control = %q, want private", got)
	}
	if got := free.Header().Get("ETag"); got == "" || got == guestETag {
		t.Fatalf("signed-in free ETag = %q, guest %q", got, guestETag)
	}
	for name, rec := range map[string]*httptest.ResponseRecorder{"guest": guest, "free": free} {
		if !strings.Contains(rec.Header().Get("Vary"), "Cookie") {
			t.Fatalf("%s Vary = %q, want Cookie", name, rec.Header().Get("Vary"))
		}
	}

	// A browser that cached the guest catalog and then signed in replays the
	// guest validator. It must be answered with the free paint at 200, never a
	// 304 that would leave the guest body on screen for a paying-eligible user.
	replay := serveCatalog(t, freeSetHandler(t, curatedSet(), freeSetFree), guestETag)
	if replay.Code != http.StatusOK {
		t.Fatalf("guest validator replayed while signed in = %d, want 200", replay.Code)
	}
	if catalogItemsFrom(t, replay)["p1"].Locked {
		t.Fatal("replay served the guest paint to a signed-in free account")
	}
}

// flakyAuth answers the first lookup and fails every later one with a 500.
type flakyAuth struct {
	profile *identitykit.Profile
	calls   atomic.Int32
}

func (a *flakyAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if a.calls.Add(1) == 1 {
		return a.profile, 0, ""
	}
	return nil, http.StatusInternalServerError, "database error"
}

// A session lookup that fails after the 5xx guard already passed must not
// downgrade a signed-in browser to the public guest catalog.
func TestCatalogResolvesTheViewerOnce(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)

	auth := &flakyAuth{profile: &identitykit.Profile{ID: "profile-1"}}
	h := NewHandler(&stubStore{courses: testCatalog("once")}, auth)
	rec := serveCatalog(t, h, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "private, no-cache" {
		t.Fatalf("Cache-Control = %q, want the signed-in private policy", got)
	}
	if calls := auth.calls.Load(); calls != 1 {
		t.Fatalf("ProfileFromRequest calls = %d, want 1", calls)
	}
}

// An unreadable entitlement set is not a free account: gating a subscriber's
// catalog without it locked the Pro library and cached that for the TTL.
func TestSignedInCatalogRefusesToCacheWithoutEntitlements(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	viewer := &identitykit.Profile{ID: "00000000-0000-0000-0000-0000000000a1", PlanID: "pro", SubscriptionStatus: "active"}
	h := NewHandler(&stubStore{courses: testCatalog("pro-viewer")}, stubAuth{profile: viewer})
	// No database behind the registry: Resolve fails, as in an outage.
	h.SetEntitlementEngine(entitlement.NewEngine(nil))

	rec := serveCatalog(t, h, "")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503; body %s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control = %q, want no-store", got)
	}
	if _, ok := h.catalogResponses.get(catalogResponseKey(viewer)); ok {
		t.Fatal("catalog gated without entitlements was cached")
	}
}
