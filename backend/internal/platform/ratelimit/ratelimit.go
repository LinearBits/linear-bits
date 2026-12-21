// Package ratelimit keeps per-key rate-limit state in bounded memory.
//
// A full table forgets the key used least recently. It must not put unseen keys
// in one shared bucket instead: a flood of distinct keys then empties that
// bucket and every new caller is refused. Forgetting a key gives it a full
// budget again, but pushing one out takes a table's worth of fresher keys.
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

func NewTable[V any](max int) *Table[V] {
	return &Table[V]{max: max, entries: make(map[string]*list.Element), recency: list.New()}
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

// Len is the number of keys held.
func (t *Table[V]) Len() int { return len(t.entries) }

const keyedMaxEntries = 16384

// Keyed is a token bucket per key: burst requests at once, refilled over window.
type Keyed struct {
	mu      sync.Mutex
	buckets *Table[*rate.Limiter]
	limit   rate.Limit
	burst   int
}

func NewKeyed(burst int, window time.Duration) *Keyed {
	burst = max(burst, 1)
	return &Keyed{
		buckets: NewTable[*rate.Limiter](keyedMaxEntries),
		limit:   rate.Every(window / time.Duration(burst)),
		burst:   burst,
	}
}

// Allow spends one request from key's bucket, if it has one.
func (k *Keyed) Allow(key string) bool {
	k.mu.Lock()
	defer k.mu.Unlock()
	return k.buckets.Get(key, func() *rate.Limiter { return rate.NewLimiter(k.limit, k.burst) }).Allow()
}

// AllowWithLimit updates the shared rate/burst if the caller's live limit
// changed and spends one request from key's bucket.
func (k *Keyed) AllowWithLimit(key string, burst int, window time.Duration) bool {
	burst = max(burst, 1)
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

// Len is the number of keys that hold a bucket.
func (k *Keyed) Len() int {
	k.mu.Lock()
	defer k.mu.Unlock()
	return k.buckets.Len()
}
