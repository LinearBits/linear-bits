// Package ratelimit keeps per-key rate-limit state in bounded memory without
// background pruner goroutines.
//
// A full table forgets the key used least recently. It never puts unseen keys
// in one shared overflow bucket so distinct-key floods cannot starve new callers.
package ratelimit

import (
	"container/list"
	"sync"
	"time"

	"golang.org/x/time/rate"
)

// Table holds one V per key, for at most max keys. It is not safe for
// concurrent use; its owner locks.
type Table[V any] struct {
	max     int
	entries map[string]*list.Element
	recency *list.List // front = most recently used
}

type tableEntry[V any] struct {
	key   string
	value V
}

// NewTable returns a bounded LRU table holding at most max keys.
func NewTable[V any](maxEntries int) *Table[V] {
	maxEntries = max(maxEntries, 1)
	return &Table[V]{
		max:     maxEntries,
		entries: make(map[string]*list.Element),
		recency: list.New(),
	}
}

// Get returns key's value, storing create's result first when key is unseen.
func (t *Table[V]) Get(key string, create func() V) V {
	if elem, ok := t.entries[key]; ok {
		t.recency.MoveToFront(elem)
		return elem.Value.(*tableEntry[V]).value
	}
	if oldest := t.recency.Back(); oldest != nil && len(t.entries) >= t.max {
		delete(t.entries, t.recency.Remove(oldest).(*tableEntry[V]).key)
	}
	entry := &tableEntry[V]{key: key, value: create()}
	t.entries[key] = t.recency.PushFront(entry)
	return entry.value
}

// Set stores value for key (updating recency), evicting the LRU key if full.
func (t *Table[V]) Set(key string, value V) {
	if elem, ok := t.entries[key]; ok {
		t.recency.MoveToFront(elem)
		elem.Value.(*tableEntry[V]).value = value
		return
	}
	if oldest := t.recency.Back(); oldest != nil && len(t.entries) >= t.max {
		delete(t.entries, t.recency.Remove(oldest).(*tableEntry[V]).key)
	}
	entry := &tableEntry[V]{key: key, value: value}
	t.entries[key] = t.recency.PushFront(entry)
}

// Has reports whether key is currently present in the table without updating recency.
func (t *Table[V]) Has(key string) bool {
	_, ok := t.entries[key]
	return ok
}

// Len is the number of keys held.
func (t *Table[V]) Len() int { return len(t.entries) }

const keyedMaxEntries = 16384

// Keyed is a thread-safe token bucket per key: burst requests at once, refilled
// over window. Zero background goroutines are spawned.
type Keyed struct {
	mu      sync.Mutex
	buckets *Table[*rate.Limiter]
	limit   rate.Limit
	burst   int
}

// NewKeyed creates a per-key limiter with default max capacity.
func NewKeyed(burst int, window time.Duration) *Keyed {
	return NewKeyedWithMaxEntries(burst, window, keyedMaxEntries)
}

// NewKeyedWithMaxEntries creates a per-key limiter capped at maxEntries keys.
func NewKeyedWithMaxEntries(burst int, window time.Duration, maxEntries int) *Keyed {
	burst = max(burst, 1)
	if window <= 0 {
		window = time.Minute
	}
	return &Keyed{
		buckets: NewTable[*rate.Limiter](maxEntries),
		limit:   rate.Every(window / time.Duration(burst)),
		burst:   burst,
	}
}

// Allow spends one request from key's bucket, if available.
func (k *Keyed) Allow(key string) bool {
	k.mu.Lock()
	defer k.mu.Unlock()
	return k.buckets.Get(key, func() *rate.Limiter { return rate.NewLimiter(k.limit, k.burst) }).Allow()
}

// AllowWithLimit updates the shared rate/burst if the caller's live limit
// changed and spends one request from key's bucket.
func (k *Keyed) AllowWithLimit(key string, burst int, window time.Duration) bool {
	burst = max(burst, 1)
	if window <= 0 {
		window = time.Minute
	}
	nextLimit := rate.Every(window / time.Duration(burst))
	k.mu.Lock()
	defer k.mu.Unlock()
	if k.burst != burst || k.limit != nextLimit {
		k.burst = burst
		k.limit = nextLimit
		for elem := k.buckets.recency.Front(); elem != nil; elem = elem.Next() {
			lim := elem.Value.(*tableEntry[*rate.Limiter]).value
			lim.SetLimit(nextLimit)
			lim.SetBurst(burst)
		}
	}
	return k.buckets.Get(key, func() *rate.Limiter { return rate.NewLimiter(k.limit, k.burst) }).Allow()
}

// AllowOrOverflow spends one request from key's bucket. If key is unseen and
// the table is already at capacity, onFull is called outside the lock instead
// of evicting an existing key.
func (k *Keyed) AllowOrOverflow(key string, onFull func() bool) bool {
	k.mu.Lock()
	if !k.buckets.Has(key) && k.buckets.Len() >= k.buckets.max && onFull != nil {
		k.mu.Unlock()
		return onFull()
	}
	lim := k.buckets.Get(key, func() *rate.Limiter { return rate.NewLimiter(k.limit, k.burst) })
	k.mu.Unlock()
	return lim.Allow()
}

// Len is the number of keys currently tracked.
func (k *Keyed) Len() int {
	k.mu.Lock()
	defer k.mu.Unlock()
	return k.buckets.Len()
}
