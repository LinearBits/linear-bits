// Package ttlcache provides bounded, concurrency-safe in-memory TTL caches with
// LRU eviction and epoch-safe singleflight deduplication.
package ttlcache

import (
	"container/list"
	"context"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"
)

const (
	defaultMaxEntries              = 4096
	defaultSingleflightLoadTimeout = 30 * time.Second
)

func singleflightLoadTimeout(ctx context.Context) time.Duration {
	if deadline, ok := ctx.Deadline(); ok {
		rem := time.Until(deadline)
		if rem > 0 && rem < defaultSingleflightLoadTimeout {
			return rem
		}
	}
	return defaultSingleflightLoadTimeout
}

// Option configures a TTLCache instance.
type Option struct {
	MaxEntries int
	Now        func() time.Time
}

type cacheEntry[K comparable, V any] struct {
	key       K
	value     V
	expiresAt time.Time
}

type inFlightResult[V any] struct {
	val V
	ok  bool
}

// TTLCache is a bounded LRU + TTL cache with singleflight request coalescing.
// The zero value is ready to use with defaultMaxEntries.
type TTLCache[K comparable, V any] struct {
	mu         sync.Mutex
	maxEntries int
	nowFn      func() time.Time
	items      map[K]*list.Element
	order      *list.List // front = most recently used, back = least recently used
	inflight   map[K]int
	epochs     map[K]uint64
	clearEpoch uint64
	group      singleflight.Group
}

// New constructs a bounded TTLCache. If maxEntries <= 0, defaultMaxEntries is used.
func New[K comparable, V any](maxEntries int) *TTLCache[K, V] {
	return NewWithOptions[K, V](Option{MaxEntries: maxEntries})
}

// NewWithOptions constructs a bounded TTLCache with custom options.
func NewWithOptions[K comparable, V any](opt Option) *TTLCache[K, V] {
	maxEntries := opt.MaxEntries
	if maxEntries <= 0 {
		maxEntries = defaultMaxEntries
	}
	return &TTLCache[K, V]{
		maxEntries: maxEntries,
		nowFn:      opt.Now,
	}
}

func (c *TTLCache[K, V]) now() time.Time {
	if c.nowFn != nil {
		return c.nowFn()
	}
	return time.Now()
}

func (c *TTLCache[K, V]) initLocked() {
	if c.maxEntries <= 0 {
		c.maxEntries = defaultMaxEntries
	}
	if c.items == nil {
		c.items = make(map[K]*list.Element)
	}
	if c.order == nil {
		c.order = list.New()
	}
}

type loadEpoch struct{ clear, key uint64 }

func (c *TTLCache[K, V]) keyEpochLocked(key K) loadEpoch {
	return loadEpoch{clear: c.clearEpoch, key: c.epochs[key]}
}

func (c *TTLCache[K, V]) bumpKeyEpochLocked(key K) {
	if c.inflight == nil || c.inflight[key] == 0 {
		return
	}
	if c.epochs == nil {
		c.epochs = make(map[K]uint64)
	}
	c.epochs[key]++
}

// Get returns the cached value when present and unexpired.
func (c *TTLCache[K, V]) Get(key K) (V, bool) {
	return c.GetAt(c.now(), key)
}

// GetAt returns the cached value when present and unexpired at now.
func (c *TTLCache[K, V]) GetAt(now time.Time, key K) (V, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.items == nil {
		var zero V
		return zero, false
	}
	elem, ok := c.items[key]
	if !ok {
		var zero V
		return zero, false
	}
	entry := elem.Value.(*cacheEntry[K, V])
	if !entry.expiresAt.After(now) {
		c.order.Remove(elem)
		delete(c.items, key)
		var zero V
		return zero, false
	}
	c.order.MoveToFront(elem)
	return entry.value, true
}

// Set inserts or updates key with the given TTL. Non-positive TTL values delete the key.
func (c *TTLCache[K, V]) Set(key K, value V, ttl time.Duration) {
	if ttl <= 0 {
		c.Invalidate(key)
		return
	}
	exp := c.now().Add(ttl)
	c.mu.Lock()
	defer c.mu.Unlock()
	c.initLocked()
	c.bumpKeyEpochLocked(key)
	c.setLocked(key, value, exp)
}

// SetAt inserts or updates key expiring at now+ttl. Non-positive TTL values delete the key.
func (c *TTLCache[K, V]) SetAt(now time.Time, key K, value V, ttl time.Duration) {
	if ttl <= 0 {
		c.Invalidate(key)
		return
	}
	exp := now.Add(ttl)
	c.mu.Lock()
	defer c.mu.Unlock()
	c.initLocked()
	c.bumpKeyEpochLocked(key)
	c.setLockedAt(now, key, value, exp)
}

// DeleteWhere deletes every entry for which pred returns true and bumps its key epoch.
func (c *TTLCache[K, V]) DeleteWhere(pred func(K, V) bool) {
	if pred == nil {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.order == nil {
		return
	}
	for elem := c.order.Front(); elem != nil; {
		next := elem.Next()
		entry := elem.Value.(*cacheEntry[K, V])
		if pred(entry.key, entry.value) {
			c.bumpKeyEpochLocked(entry.key)
			c.order.Remove(elem)
			delete(c.items, entry.key)
		}
		elem = next
	}
}

func (c *TTLCache[K, V]) setLocked(key K, value V, exp time.Time) {
	c.setLockedAt(c.now(), key, value, exp)
}

func (c *TTLCache[K, V]) setLockedAt(now time.Time, key K, value V, exp time.Time) {
	if elem, ok := c.items[key]; ok {
		entry := elem.Value.(*cacheEntry[K, V])
		entry.value = value
		entry.expiresAt = exp
		c.order.MoveToFront(elem)
		return
	}
	if len(c.items) >= c.maxEntries {
		c.pruneExpiredTailLocked(now, 16)
	}
	for len(c.items) >= c.maxEntries {
		back := c.order.Back()
		if back == nil {
			break
		}
		evicted := c.order.Remove(back).(*cacheEntry[K, V])
		delete(c.items, evicted.key)
	}
	elem := c.order.PushFront(&cacheEntry[K, V]{
		key:       key,
		value:     value,
		expiresAt: exp,
	})
	c.items[key] = elem
}

func (c *TTLCache[K, V]) pruneExpiredTailLocked(now time.Time, limit int) {
	checked := 0
	for elem := c.order.Back(); elem != nil && checked < limit; checked++ {
		prev := elem.Prev()
		entry := elem.Value.(*cacheEntry[K, V])
		if !entry.expiresAt.After(now) {
			c.order.Remove(elem)
			delete(c.items, entry.key)
		}
		elem = prev
	}
}

func (c *TTLCache[K, V]) pruneExpiredLocked(now time.Time) {
	for elem := c.order.Back(); elem != nil; {
		prev := elem.Prev()
		entry := elem.Value.(*cacheEntry[K, V])
		if !entry.expiresAt.After(now) {
			c.order.Remove(elem)
			delete(c.items, entry.key)
		}
		elem = prev
	}
}

// Invalidate removes a single key from the cache and invalidates in-flight singleflight loads.
func (c *TTLCache[K, V]) Invalidate(key K) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.bumpKeyEpochLocked(key)
	if elem, ok := c.items[key]; ok {
		c.order.Remove(elem)
		delete(c.items, key)
	}
}

// Clear empties all cached entries and invalidates in-flight singleflight loads.
func (c *TTLCache[K, V]) Clear() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.clearEpoch++
	c.items = nil
	c.order = nil
	c.epochs = nil
}

// Len reports the number of unexpired entries currently stored.
func (c *TTLCache[K, V]) Len() int {
	now := c.now()
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.items == nil {
		return 0
	}
	c.pruneExpiredLocked(now)
	return len(c.items)
}

// GetOrLoad returns a cached value or loads it outside the mutex lock using
// singleflight keyed by sfKey. Errors are never cached, and concurrent
// Invalidate/Clear calls prevent stale in-flight results from resurrecting.
func (c *TTLCache[K, V]) GetOrLoad(
	ctx context.Context,
	key K,
	sfKey string,
	ttlForValue func(V) time.Duration,
	load func(context.Context) (V, error),
) (V, error) {
	if ctx == nil {
		ctx = context.Background()
	}
	if val, ok := c.Get(key); ok {
		return val, nil
	}
	if err := ctx.Err(); err != nil {
		var zero V
		return zero, err
	}
	ch := c.group.DoChan(sfKey, func() (any, error) {
		c.mu.Lock()
		c.initLocked()
		if c.inflight == nil {
			c.inflight = make(map[K]int)
		}
		c.inflight[key]++
		startEpoch := c.keyEpochLocked(key)
		c.mu.Unlock()
		defer func() {
			c.mu.Lock()
			if c.inflight != nil {
				if n := c.inflight[key] - 1; n <= 0 {
					delete(c.inflight, key)
					delete(c.epochs, key)
					if len(c.inflight) == 0 {
						c.inflight = nil
						c.epochs = nil
					}
				} else {
					c.inflight[key] = n
				}
			}
			c.mu.Unlock()
		}()

		if val, ok := c.Get(key); ok {
			return inFlightResult[V]{val: val, ok: true}, nil
		}
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), singleflightLoadTimeout(ctx))
		defer cancel()
		val, err := load(loadCtx)
		if err != nil {
			return inFlightResult[V]{}, err
		}
		if ttlForValue != nil {
			if ttl := ttlForValue(val); ttl > 0 {
				exp := c.now().Add(ttl)
				c.mu.Lock()
				c.initLocked()
				if c.keyEpochLocked(key) == startEpoch {
					c.setLocked(key, val, exp)
				}
				c.mu.Unlock()
			}
		}
		return inFlightResult[V]{val: val, ok: true}, nil
	})
	select {
	case <-ctx.Done():
		var zero V
		return zero, ctx.Err()
	case res := <-ch:
		if res.Err != nil {
			var zero V
			return zero, res.Err
		}
		return res.Val.(inFlightResult[V]).val, nil
	}
}
