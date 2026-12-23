package learning

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

type countingEmbeddingStore struct {
	calls   int
	items   []ItemEmbedded
	visible map[string]bool
	err     error
}

type blockingEmbeddingStore struct {
	countingEmbeddingStore
	calls   atomic.Int32
	started chan struct{}
	release chan struct{}
	once    sync.Once
}

type sequencedEmbeddingStore struct {
	countingEmbeddingStore
	calls         atomic.Int32
	firstStarted  chan struct{}
	firstRelease  chan struct{}
	secondStarted chan struct{}
	secondRelease chan struct{}
}

func (s *sequencedEmbeddingStore) ListItemsWithEmbeddings(
	ctx context.Context,
	_ int,
) ([]ItemEmbedded, error) {
	switch s.calls.Add(1) {
	case 1:
		close(s.firstStarted)
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-s.firstRelease:
			return []ItemEmbedded{{ID: "old", Embedding: []float64{1}}}, nil
		}
	case 2:
		close(s.secondStarted)
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-s.secondRelease:
			return []ItemEmbedded{{ID: "new", Embedding: []float64{1}}}, nil
		}
	default:
		return nil, errors.New("unexpected catalog refresh")
	}
}

func (s *blockingEmbeddingStore) ListItemsWithEmbeddings(
	ctx context.Context,
	_ int,
) ([]ItemEmbedded, error) {
	s.calls.Add(1)
	s.once.Do(func() { close(s.started) })
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-s.release:
		return s.items, nil
	}
}

func (s *countingEmbeddingStore) PublishedEmbeddingIDs(
	_ context.Context,
	itemIDs []string,
) (map[string]struct{}, error) {
	out := make(map[string]struct{}, len(itemIDs))
	for _, id := range itemIDs {
		if s.visible == nil || s.visible[id] {
			out[id] = struct{}{}
		}
	}
	return out, nil
}

func (s *countingEmbeddingStore) ListItemsNeedingEmbedding(
	context.Context,
	int,
	string,
) ([]ItemEmbedSource, error) {
	return nil, nil
}

func (s *countingEmbeddingStore) ListItemsWithEmbeddings(
	context.Context,
	int,
) ([]ItemEmbedded, error) {
	s.calls++
	if s.err != nil {
		return nil, s.err
	}
	return s.items, nil
}

func (s *countingEmbeddingStore) SaveItemEmbedding(
	context.Context,
	string,
	[]float64,
	string,
) error {
	return nil
}

func (s *countingEmbeddingStore) WithEmbeddingWorkerLock(
	ctx context.Context, fn func(context.Context) error,
) (bool, error) {
	return true, fn(ctx)
}

func TestEmbeddedCatalogIsFetchedOncePerTTL(t *testing.T) {
	store := &countingEmbeddingStore{items: []ItemEmbedded{
		{ID: "a", Embedding: []float64{1, 0}},
		{ID: "b", Embedding: []float64{0, 1}},
	}}
	h := &Handler{}
	ctx := context.Background()

	for i := 0; i < 5; i++ {
		items, err := h.embeddedCatalog(ctx, store)
		if err != nil {
			t.Fatalf("read %d: %v", i, err)
		}
		if len(items) != 2 {
			t.Fatalf("read %d returned %d items, want 2", i, len(items))
		}
	}
	if store.calls != 1 {
		t.Fatalf("want a single scan across 5 reads, got %d", store.calls)
	}

	h.InvalidateEmbeddedCatalog()
	if _, err := h.embeddedCatalog(ctx, store); err != nil {
		t.Fatalf("read after invalidate: %v", err)
	}
	if store.calls != 2 {
		t.Fatalf("want a refetch after invalidation, got %d scans", store.calls)
	}
}

func TestEmbeddedCatalogServesStaleSnapshotOnQueryFailure(t *testing.T) {
	store := &countingEmbeddingStore{items: []ItemEmbedded{{ID: "a", Embedding: []float64{1}}}}
	h := &Handler{}
	ctx := context.Background()

	if _, err := h.embeddedCatalog(ctx, store); err != nil {
		t.Fatalf("warm the cache: %v", err)
	}
	h.InvalidateEmbeddedCatalog()
	// Invalidation clears the snapshot, so a failing refetch has nothing to fall
	// back to and must surface the error.
	store.err = errors.New("boom")
	if _, err := h.embeddedCatalog(ctx, store); err == nil {
		t.Fatal("want the query error when no snapshot is held")
	}

	store.err = nil
	if _, err := h.embeddedCatalog(ctx, store); err != nil {
		t.Fatalf("recover: %v", err)
	}
	// With a snapshot in hand, a later failure degrades to stale rather than 500.
	store.err = errors.New("boom")
	h.embeddedItems.fetchedAt = h.embeddedItems.fetchedAt.Add(-2 * embeddedCatalogTTL)
	items, err := h.embeddedCatalog(ctx, store)
	if err != nil {
		t.Fatalf("want the stale snapshot, got error: %v", err)
	}
	if len(items) != 1 {
		t.Fatalf("stale snapshot lost its items: %d", len(items))
	}
}

func TestEmbeddedCatalogRechecksPublishedVisibilityAfterTTL(t *testing.T) {
	store := &countingEmbeddingStore{items: []ItemEmbedded{
		{ID: "published", Embedding: []float64{1}},
		{ID: "removed", Embedding: []float64{1}},
	}}
	h := &Handler{}
	ctx := context.Background()
	if items, err := h.embeddedCatalog(ctx, store); err != nil || len(items) != 2 {
		t.Fatalf("warm items=%v err=%v", items, err)
	}
	store.visible = map[string]bool{"published": true}
	items, err := h.embeddedCatalog(ctx, store)
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 2 {
		t.Fatalf("fresh visibility TTL leaked a filter: %+v", items)
	}
	h.embeddedItems.mu.Lock()
	h.embeddedItems.visibleAt = time.Time{}
	h.embeddedItems.mu.Unlock()
	items, err = h.embeddedCatalog(ctx, store)
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 1 || items[0].ID != "published" {
		t.Fatalf("expired visibility leaked unpublished item: %+v", items)
	}
	if store.calls != 1 {
		t.Fatalf("visibility check forced vector refetch: %d", store.calls)
	}
}

func TestEmbeddedCatalogRefreshSurvivesInitiatorCancellation(t *testing.T) {
	store := &blockingEmbeddingStore{
		countingEmbeddingStore: countingEmbeddingStore{items: []ItemEmbedded{{ID: "a", Embedding: []float64{1}}}},
		started:                make(chan struct{}),
		release:                make(chan struct{}),
	}
	h := &Handler{}
	initiatorCtx, cancelInitiator := context.WithCancel(context.Background())
	initiatorDone := make(chan error, 1)
	go func() {
		_, err := h.embeddedCatalog(initiatorCtx, store)
		initiatorDone <- err
	}()

	select {
	case <-store.started:
	case <-time.After(time.Second):
		t.Fatal("catalog refresh did not start")
	}

	followerDone := make(chan error, 1)
	go func() {
		_, err := h.embeddedCatalog(context.Background(), store)
		followerDone <- err
	}()
	cancelInitiator()
	select {
	case err := <-initiatorDone:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("initiator error = %v, want context canceled", err)
		}
	case <-time.After(time.Second):
		t.Fatal("canceled initiator remained attached to the shared refresh")
	}

	close(store.release)
	select {
	case err := <-followerDone:
		if err != nil {
			t.Fatalf("follower inherited initiator cancellation: %v", err)
		}
	case <-time.After(time.Second):
		t.Fatal("follower did not receive the shared refresh")
	}
	if calls := store.calls.Load(); calls != 1 {
		t.Fatalf("concurrent refreshes = %d, want 1", calls)
	}
}

func TestEmbeddedCatalogInvalidationCannotRestoreAnOlderFlight(t *testing.T) {
	store := &sequencedEmbeddingStore{
		firstStarted:  make(chan struct{}),
		firstRelease:  make(chan struct{}),
		secondStarted: make(chan struct{}),
		secondRelease: make(chan struct{}),
	}
	h := &Handler{}
	firstDone := make(chan []ItemEmbedded, 1)
	go func() {
		items, _ := h.embeddedCatalog(context.Background(), store)
		firstDone <- items
	}()
	select {
	case <-store.firstStarted:
	case <-time.After(time.Second):
		t.Fatal("first refresh did not start")
	}

	h.InvalidateEmbeddedCatalog()
	secondDone := make(chan []ItemEmbedded, 1)
	go func() {
		items, _ := h.embeddedCatalog(context.Background(), store)
		secondDone <- items
	}()
	select {
	case <-store.secondStarted:
	case <-time.After(time.Second):
		t.Fatal("post-invalidation read joined the obsolete refresh")
	}
	close(store.secondRelease)
	second := <-secondDone
	if len(second) != 1 || second[0].ID != "new" {
		t.Fatalf("post-invalidation items = %+v, want new snapshot", second)
	}

	close(store.firstRelease)
	first := <-firstDone
	if len(first) != 1 || first[0].ID != "new" {
		t.Fatalf("obsolete refresh restored stale items: %+v", first)
	}
	if calls := store.calls.Load(); calls != 2 {
		t.Fatalf("catalog refreshes = %d, want 2 generations", calls)
	}
}

type gatedVisibilityStore struct {
	countingEmbeddingStore
	visibilityCalls atomic.Int32
	started         chan struct{}
	release         chan struct{}
	once            sync.Once
}

func (s *gatedVisibilityStore) PublishedEmbeddingIDs(
	ctx context.Context, itemIDs []string,
) (map[string]struct{}, error) {
	if s.visibilityCalls.Add(1) > 1 {
		s.once.Do(func() { close(s.started) })
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-s.release:
		}
	}
	return s.countingEmbeddingStore.PublishedEmbeddingIDs(ctx, itemIDs)
}

func TestEmbeddedCatalogVisibilityRefreshIsSharedAndReused(t *testing.T) {
	store := &gatedVisibilityStore{
		countingEmbeddingStore: countingEmbeddingStore{items: []ItemEmbedded{
			{ID: "a", Embedding: []float64{1}},
			{ID: "b", Embedding: []float64{1}},
		}},
		started: make(chan struct{}),
		release: make(chan struct{}),
	}
	h := &Handler{}
	ctx := context.Background()
	first, err := h.embeddedCatalog(ctx, store)
	if err != nil || len(first) != 2 {
		t.Fatalf("warm items=%v err=%v", first, err)
	}
	again, err := h.embeddedCatalog(ctx, store)
	if err != nil || len(again) != 2 || &again[0] != &first[0] {
		t.Fatalf("a fresh filter must be served as cached, not rebuilt: err=%v", err)
	}
	if calls := store.visibilityCalls.Load(); calls != 1 {
		t.Fatalf("visibility queries while fresh = %d, want 1", calls)
	}

	h.embeddedItems.mu.Lock()
	h.embeddedItems.visibleAt = time.Time{}
	h.embeddedItems.mu.Unlock()
	const readers = 8
	var wg sync.WaitGroup
	errs := make(chan error, readers)
	for range readers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			items, err := h.embeddedCatalog(ctx, store)
			if err == nil && len(items) != 2 {
				err = errors.New("lost items")
			}
			errs <- err
		}()
	}
	select {
	case <-store.started:
	case <-time.After(time.Second):
		t.Fatal("visibility refresh did not start")
	}
	time.Sleep(20 * time.Millisecond)
	close(store.release)
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	if calls := store.visibilityCalls.Load(); calls != 2 {
		t.Fatalf("visibility queries for one expiry = %d, want 1", calls-1)
	}
}
