package learning

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

type topicStoreFunc struct {
	memorySceneStore
	load func(context.Context, string) (memorySceneState, error)
}

func (s topicStoreFunc) ListMemorySceneStateForTopic(ctx context.Context, topicID string) (memorySceneState, error) {
	return s.load(ctx, topicID)
}

func TestSceneTopicInvalidationSkipsClientErrors(t *testing.T) {
	h := &Handler{}
	for _, tc := range []struct {
		code       int
		invalidate bool
	}{
		{http.StatusUnauthorized, false},
		{http.StatusForbidden, false},
		{http.StatusNotFound, false},
		{http.StatusOK, true},
		{http.StatusNoContent, true},
		{http.StatusInternalServerError, true},
	} {
		before := h.sceneTopics.gen
		wrapped := h.invalidatesSceneTopics(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(tc.code)
		})
		wrapped(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/admin/memory-scenes/p", nil))
		if got := h.sceneTopics.gen != before; got != tc.invalidate {
			t.Fatalf("status %d: invalidated = %v, want %v", tc.code, got, tc.invalidate)
		}
	}
}

func TestSceneTopicCacheSharesConcurrentMiss(t *testing.T) {
	h := &Handler{}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	started := make(chan struct{})
	release := make(chan struct{})
	var calls atomic.Int32
	store := topicStoreFunc{load: func(context.Context, string) (memorySceneState, error) {
		if calls.Add(1) == 1 {
			close(started)
		}
		<-release
		return memorySceneState{}, nil
	}}

	const readers = 24
	errs := make([]error, readers)
	var wg sync.WaitGroup
	start := make(chan struct{})
	for i := range errs {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			_, errs[i] = h.activeSceneTopicEntries(ctx, store, "topic", nil)
		}()
	}
	close(start)
	select {
	case <-started:
	case <-ctx.Done():
		t.Fatal("scene topic load did not start")
	}
	time.Sleep(20 * time.Millisecond)
	close(release)
	wg.Wait()
	if got := calls.Load(); got != 1 {
		t.Fatalf("scene topic loads = %d, want 1", got)
	}
	for i, err := range errs {
		if err != nil {
			t.Fatalf("reader %d: %v", i, err)
		}
	}
}

func TestSceneTopicCacheRetriesAfterInvalidation(t *testing.T) {
	h := &Handler{}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	started := make(chan struct{})
	release := make(chan struct{})
	var calls atomic.Int32
	store := topicStoreFunc{load: func(context.Context, string) (memorySceneState, error) {
		if calls.Add(1) == 1 {
			close(started)
			<-release
		}
		return memorySceneState{}, nil
	}}
	done := make(chan error, 1)
	go func() {
		_, err := h.activeSceneTopicEntries(ctx, store, "topic", nil)
		done <- err
	}()
	select {
	case <-started:
	case <-ctx.Done():
		t.Fatal("scene topic load did not start")
	}
	h.sceneTopics.invalidate()
	close(release)
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-ctx.Done():
		t.Fatal("scene topic load did not retry")
	}
	if got := calls.Load(); got != 2 {
		t.Fatalf("scene topic loads = %d, want 2", got)
	}
}

func TestSceneTopicCacheReleasesExpiredIdleEntries(t *testing.T) {
	cache := &sceneTopicCache{byTopic: map[string]sceneTopicCacheEntry{
		"topic": {at: time.Now().Add(-sceneTopicCacheTTL - time.Second)},
	}}
	cache.mu.Lock()
	cache.schedulePruneLocked()
	cache.mu.Unlock()

	deadline := time.After(2 * time.Second)
	tick := time.NewTicker(10 * time.Millisecond)
	defer tick.Stop()
	for {
		cache.mu.Lock()
		released := cache.byTopic == nil && !cache.pruneScheduled
		cache.mu.Unlock()
		if released {
			return
		}
		select {
		case <-tick.C:
		case <-deadline:
			t.Fatal("expired scene topic stayed resident without traffic")
		}
	}
}
