// Package cache re-exports the shared bounded LRU+TTL singleflight cache so
// callers inside linear-bits and sibling services share one implementation.
package cache

import (
	"github.com/LinearBits/linear-bits/shared/ttlcache"
)

// CancellableLoads shares one read per key and generation.
type CancellableLoads[V any] = ttlcache.CancellableLoads[V]

// Option configures a TTLCache instance.
type Option = ttlcache.Option

// TTLCache is a bounded LRU + TTL cache with singleflight request coalescing.
type TTLCache[K comparable, V any] = ttlcache.TTLCache[K, V]

// NewTTLCache constructs a bounded TTLCache. If maxEntries <= 0, defaultMaxEntries is used.
func NewTTLCache[K comparable, V any](maxEntries int) *TTLCache[K, V] {
	return ttlcache.New[K, V](maxEntries)
}

// NewTTLCacheWithOptions constructs a bounded TTLCache with custom options.
func NewTTLCacheWithOptions[K comparable, V any](opt Option) *TTLCache[K, V] {
	return ttlcache.NewWithOptions[K, V](opt)
}
