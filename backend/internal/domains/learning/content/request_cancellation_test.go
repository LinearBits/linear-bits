package content

import (
	"bytes"
	"context"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func captureContentErrorLogs(t *testing.T) *bytes.Buffer {
	t.Helper()
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })
	return &logs
}

func TestCatalogRequestCancellationDoesNotLogOrWrite500(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	logs := captureContentErrorLogs(t)
	store := &blockingCatalogStore{
		stubStore: &stubStore{courses: testCatalog("shared")},
		started:   make(chan struct{}, 1),
		release:   make(chan struct{}),
	}
	h := NewHandler(store, stubAuth{})
	ctx, cancel := context.WithCancel(context.Background())
	req := httptest.NewRequest(http.MethodGet, "/api/content/catalog", nil).WithContext(ctx)
	rec := httptest.NewRecorder()
	done := make(chan struct{})
	go func() {
		h.handleContentCatalog(rec, req)
		close(done)
	}()

	select {
	case <-store.started:
	case <-time.After(time.Second):
		t.Fatal("catalog load did not start")
	}
	cancel()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("catalog handler stayed attached to a canceled request")
	}
	if rec.Body.Len() != 0 {
		t.Fatalf("canceled response body = %q, want no response", rec.Body.String())
	}
	if logs.Len() != 0 {
		t.Fatalf("canceled request was logged as an error: %s", logs.String())
	}

	close(store.release)
	follower := serveCatalog(t, h, "")
	if follower.Code != http.StatusOK {
		t.Fatalf("follower status = %d body = %s", follower.Code, follower.Body.String())
	}
	if calls := store.calls.Load(); calls != 1 {
		t.Fatalf("catalog scans = %d, want one cancellation-safe shared fill", calls)
	}
}

func TestLoadCatalogSnapshotJoinsInFlightCatalog(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	store := &blockingCatalogStore{
		stubStore: &stubStore{courses: testCatalog("shared")},
		started:   make(chan struct{}, 1),
		release:   make(chan struct{}),
	}
	h := NewHandler(store, stubAuth{})
	ctx := context.Background()
	done := make(chan struct{})
	go func() {
		_, _ = h.publicCatalogSnapshot(ctx)
		close(done)
	}()
	select {
	case <-store.started:
	case <-time.After(time.Second):
		t.Fatal("catalog load did not start")
	}
	loaded := make(chan bool, 1)
	go func() {
		_, ok := h.loadCatalogSnapshot(ctx)
		loaded <- ok
	}()
	select {
	case <-loaded:
		t.Fatal("snapshot load did not wait for the in-flight catalog")
	case <-time.After(50 * time.Millisecond):
	}
	if calls := store.calls.Load(); calls != 1 {
		t.Fatalf("catalog scans = %d, want 1 shared fill", calls)
	}
	close(store.release)
	select {
	case ok := <-loaded:
		if !ok {
			t.Fatal("joined snapshot load failed")
		}
	case <-time.After(time.Second):
		t.Fatal("joined snapshot load did not finish")
	}
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("catalog load did not finish")
	}
}

type blockingBrowseStore struct {
	*stubStore
	calls   atomic.Int32
	started chan struct{}
	release chan struct{}
}

func (s *blockingBrowseStore) BrowseTaxonomy(ctx context.Context) (*BrowseTaxonomy, error) {
	s.calls.Add(1)
	select {
	case s.started <- struct{}{}:
	default:
	}
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-s.release:
		return &BrowseTaxonomy{
			Tracks:     []BrowseTrack{{ID: "track", CategoryIDs: []string{"category"}}},
			Categories: []BrowseCategory{{ID: "category"}},
		}, nil
	}
}

func TestBrowseRequestCancellationDoesNotLogOrPoisonNextRead(t *testing.T) {
	logs := captureContentErrorLogs(t)
	store := &blockingBrowseStore{
		stubStore: &stubStore{},
		started:   make(chan struct{}, 1),
		release:   make(chan struct{}),
	}
	h := NewHandler(store, stubAuth{})
	ctx, cancel := context.WithCancel(context.Background())
	req := httptest.NewRequest(http.MethodGet, "/api/content/browse", nil).WithContext(ctx)
	rec := httptest.NewRecorder()
	done := make(chan struct{})
	go func() {
		h.handleContentBrowse(rec, req)
		close(done)
	}()

	select {
	case <-store.started:
	case <-time.After(time.Second):
		t.Fatal("browse load did not start")
	}
	cancel()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("browse handler stayed attached to a canceled request")
	}
	if rec.Body.Len() != 0 {
		t.Fatalf("canceled response body = %q, want no response", rec.Body.String())
	}
	if logs.Len() != 0 {
		t.Fatalf("canceled request was logged as an error: %s", logs.String())
	}

	followerDone := make(chan *httptest.ResponseRecorder, 1)
	go func() {
		rec := httptest.NewRecorder()
		h.handleContentBrowse(rec, httptest.NewRequest(http.MethodGet, "/api/content/browse", nil))
		followerDone <- rec
	}()
	select {
	case <-store.started:
		t.Fatal("canceled browse started a second scan")
	case <-time.After(50 * time.Millisecond):
	}
	close(store.release)
	select {
	case follower := <-followerDone:
		if follower.Code != http.StatusOK {
			t.Fatalf("follower status = %d body = %s", follower.Code, follower.Body.String())
		}
	case <-time.After(time.Second):
		t.Fatal("follower did not finish the shared browse scan")
	}
	if calls := store.calls.Load(); calls != 1 {
		t.Fatalf("browse scans = %d, want one shared fill", calls)
	}
}

type internallyCanceledBrowseStore struct{ *stubStore }

func (s *internallyCanceledBrowseStore) BrowseTaxonomy(context.Context) (*BrowseTaxonomy, error) {
	return nil, context.Canceled
}

func TestBrowseInternalCancellationRemainsAServerFailure(t *testing.T) {
	logs := captureContentErrorLogs(t)
	h := NewHandler(&internallyCanceledBrowseStore{stubStore: &stubStore{}}, stubAuth{})
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/content/browse", nil)

	h.handleContentBrowse(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("internal cancellation status = %d, want %d", rec.Code, http.StatusInternalServerError)
	}
	if logs.Len() == 0 {
		t.Fatal("internal cancellation was not logged as a server failure")
	}
}

type canceledPatternStore struct{ *stubStore }

func (s *canceledPatternStore) ListPatternCards(ctx context.Context, _ bool) ([]PatternCard, error) {
	<-ctx.Done()
	return nil, ctx.Err()
}

func TestPatternRequestCancellationDoesNotLogOrWrite500(t *testing.T) {
	logs := captureContentErrorLogs(t)
	h := NewHandler(&canceledPatternStore{stubStore: &stubStore{}}, stubAuth{})
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/content/patterns", nil).WithContext(ctx)

	h.handleListPatterns(rec, req)

	if rec.Body.Len() != 0 {
		t.Fatalf("canceled response body = %q, want no response", rec.Body.String())
	}
	if logs.Len() != 0 {
		t.Fatalf("canceled request was logged as an error: %s", logs.String())
	}
}

type canceledPublicPreviewStore struct{ *stubStore }

func (s *canceledPublicPreviewStore) PublicProblemPreviewRecords(
	ctx context.Context,
	_ []string,
) ([]publicProblemPreviewRecord, error) {
	<-ctx.Done()
	return nil, ctx.Err()
}

func TestPublicPreviewRequestCancellationDoesNotLogOrWrite503(t *testing.T) {
	logs := captureContentErrorLogs(t)
	h := NewHandler(&canceledPublicPreviewStore{stubStore: &stubStore{}}, stubAuth{})
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/content/public-previews", nil).WithContext(ctx)

	h.handlePublicProblemPreviews(rec, req)

	if rec.Body.Len() != 0 {
		t.Fatalf("canceled response body = %q, want no response", rec.Body.String())
	}
	if logs.Len() != 0 {
		t.Fatalf("canceled request was logged as an error: %s", logs.String())
	}
}
