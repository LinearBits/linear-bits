package techskills

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type countingCatalogStore struct {
	adminTestStore
	reads atomic.Int32
	name  atomic.Value
}

func (s *countingCatalogStore) Catalog(context.Context) (*Catalog, error) {
	s.reads.Add(1)
	name, _ := s.name.Load().(string)
	return &Catalog{
		Categories: []Category{{ID: "lang", Title: "Languages"}},
		Skills:     []Skill{{ID: "go", Name: name, Aliases: []string{"golang"}}},
	}, nil
}

func TestPublicReadsShareOneSnapshotUntilAnAdminWrite(t *testing.T) {
	store := &countingCatalogStore{}
	store.name.Store("Go")
	h := NewHandler(store, roleAuth{role: identitykit.RoleEditor})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Tech: true})
	mux := http.NewServeMux()
	h.Register(mux)

	get := func(path string) string {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s status = %d", path, rec.Code)
		}
		return rec.Body.String()
	}

	if body := get("/api/tech-skills"); !strings.Contains(body, `"name":"Go"`) || !strings.HasSuffix(body, "}\n") {
		t.Fatalf("catalog body = %q", body)
	}
	if body := get("/api/tech-skills/categories"); !strings.HasPrefix(body, `[{"id":"lang"`) {
		t.Fatalf("categories body = %q", body)
	}
	if body := get("/api/tech-skills/go"); !strings.Contains(body, `"id":"go"`) {
		t.Fatalf("skill body = %q", body)
	}
	if got, err := h.LookupSkills(context.Background(), []string{"Golang"}); err != nil || got["Golang"] == nil {
		t.Fatalf("lookup = %v, %v", got, err)
	}
	if n := store.reads.Load(); n != 1 {
		t.Fatalf("store reads = %d, want 1 shared snapshot", n)
	}

	store.name.Store("Go 2")
	req := httptest.NewRequest(http.MethodPut, "/api/tech-skills/go", strings.NewReader(`{"name":"Go 2","summary":"s"}`))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("update status = %d", rec.Code)
	}
	if body := get("/api/tech-skills"); !strings.Contains(body, `"name":"Go 2"`) {
		t.Fatalf("catalog after write = %q, want the edited name", body)
	}
	if n := store.reads.Load(); n != 2 {
		t.Fatalf("store reads = %d, want a reload after the write", n)
	}
}

func TestPublicSnapshotExpires(t *testing.T) {
	store := &countingCatalogStore{}
	store.name.Store("Go")
	h := NewHandler(store, nil)
	now := time.Unix(1_700_000_000, 0)
	h.cache.now = func() time.Time { return now }

	for range 2 {
		if _, err := h.publicCatalog(context.Background()); err != nil {
			t.Fatal(err)
		}
	}
	now = now.Add(catalogSnapshotTTL + time.Second)
	if _, err := h.publicCatalog(context.Background()); err != nil {
		t.Fatal(err)
	}
	if n := store.reads.Load(); n != 2 {
		t.Fatalf("store reads = %d, want 2 (one per TTL window)", n)
	}
}

func TestPublicSnapshotReleasesAfterIdleTTL(t *testing.T) {
	var cache catalogCache
	snapshot := &catalogSnapshot{expires: time.Now().Add(20 * time.Millisecond)}
	cache.storeSnapshot(0, snapshot)

	ticker := time.NewTicker(5 * time.Millisecond)
	defer ticker.Stop()
	deadline := time.NewTimer(time.Second)
	defer deadline.Stop()
	for {
		select {
		case <-ticker.C:
			cache.mu.Lock()
			held, timer := cache.snap, cache.expiryTimer
			cache.mu.Unlock()
			if held == nil {
				if timer != nil {
					t.Fatal("expired snapshot retained its timer")
				}
				return
			}
		case <-deadline.C:
			t.Fatal("idle catalog snapshot stayed cached beyond its TTL")
		}
	}
}

type blockingCatalogStore struct {
	adminTestStore
	started     chan struct{}
	release     chan struct{}
	hadDeadline atomic.Bool
}

func (s *blockingCatalogStore) Catalog(ctx context.Context) (*Catalog, error) {
	_, ok := ctx.Deadline()
	s.hadDeadline.Store(ok)
	close(s.started)
	select {
	case <-s.release:
	case <-ctx.Done():
		return nil, ctx.Err()
	}
	return &Catalog{Skills: []Skill{{ID: "go", Name: "Go"}}}, nil
}

func TestPublicCatalogLoadSurvivesTheLeadersCancellationAndIsBounded(t *testing.T) {
	store := &blockingCatalogStore{started: make(chan struct{}), release: make(chan struct{})}
	h := NewHandler(store, nil)

	leaderCtx, cancelLeader := context.WithCancel(context.Background())
	leaderErr := make(chan error, 1)
	go func() {
		_, err := h.publicCatalog(leaderCtx)
		leaderErr <- err
	}()
	<-store.started

	waiter := make(chan error, 1)
	go func() {
		snap, err := h.publicCatalog(context.Background())
		if err == nil && snap.full.byID["go"] == nil {
			t.Errorf("waiter snapshot is missing the skill")
		}
		waiter <- err
	}()
	cancelLeader()
	if err := <-leaderErr; !errors.Is(err, context.Canceled) {
		t.Fatalf("leader err = %v, want context.Canceled", err)
	}
	close(store.release)
	if err := <-waiter; err != nil {
		t.Fatalf("waiter lost the shared load to the leader's cancellation: %v", err)
	}
	if !store.hadDeadline.Load() {
		t.Fatal("shared catalog load ran without a deadline")
	}
}

func TestCatalogInvalidationSkipsClientErrors(t *testing.T) {
	h := NewHandler(&countingCatalogStore{}, nil)
	for _, tc := range []struct {
		code       int
		invalidate bool
	}{
		{http.StatusUnauthorized, false},
		{http.StatusForbidden, false},
		{http.StatusBadRequest, false},
		{http.StatusOK, true},
		{http.StatusCreated, true},
		{http.StatusInternalServerError, true},
	} {
		before := h.cache.gen
		wrapped := h.invalidatesCatalog(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(tc.code)
		})
		wrapped(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/tech-skills", nil))
		if got := h.cache.gen != before; got != tc.invalidate {
			t.Fatalf("status %d: invalidated = %v, want %v", tc.code, got, tc.invalidate)
		}
	}
}

type delayedCatalogCaller struct {
	context.Context
	missed chan struct{}
	resume chan struct{}
}

func (ctx delayedCatalogCaller) Err() error {
	close(ctx.missed)
	<-ctx.resume
	return ctx.Context.Err()
}

func TestCallerDelayedAfterCatalogMissReusesPublishedSnapshot(t *testing.T) {
	store := &countingCatalogStore{}
	h := NewHandler(store, nil)
	late := delayedCatalogCaller{t.Context(), make(chan struct{}), make(chan struct{})}
	done := make(chan error, 1)
	go func() { _, err := h.publicCatalog(late); done <- err }()
	<-late.missed
	_, err := h.publicCatalog(t.Context())
	close(late.resume)
	if lateErr := <-done; lateErr != nil || err != nil {
		t.Fatalf("loads: %v, %v", err, lateErr)
	}
	if n := store.reads.Load(); n != 1 {
		t.Fatalf("a published catalog required %d complete reloads", n)
	}
}
