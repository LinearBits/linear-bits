package content

import (
	"container/list"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const (
	catalogResponseCacheTTL        = 2 * time.Minute
	catalogSnapshotCacheTTL        = catalogResponseCacheTTL
	catalogResponseBuildTimeout    = 10 * time.Second
	catalogResponseCacheMaxEntries = 128
	catalogResponseCacheMaxBytes   = 32 << 20
)

// errCatalogEntitlementsUnavailable means a signed-in viewer's entitlements
// could not be read. Gating without them reads every Pro problem as unpaid, and
// caching that body locked a subscriber's whole library for the TTL after one
// transient lookup failure; the handler answers 503 instead.
var errCatalogEntitlementsUnavailable = errors.New("catalog entitlements unavailable")

type catalogResponseEntry struct {
	payload []byte
	// gzipped is payload compressed once per build (catalogGzipLevel), served
	// to clients that accept gzip instead of re-encoding the largest API body
	// at BestSpeed on every request. Nil when compression failed.
	gzipped   []byte
	etag      string
	expiresAt time.Time
}

func (e catalogResponseEntry) size() int { return len(e.payload) + len(e.gzipped) }

type catalogResponseCache struct {
	mu             sync.Mutex
	entries        map[string]*list.Element
	recent         list.List
	totalBytes     int
	generation     uint64
	hasVersion     bool
	loads          singleflight.Group
	pruneScheduled bool
}

type catalogResponseCacheItem struct {
	key   string
	entry catalogResponseEntry
}

func catalogResponseKeyFor(generation uint64, p *identitykit.Profile) string {
	viewer := "guest"
	if p != nil {
		viewer = strings.Join([]string{
			p.ID,
			p.PlanID,
			p.SubscriptionStatus,
			strconv.FormatBool(p.HasStaffEntitlements()),
			// A comp or dunning period that lapses changes access without
			// touching plan or status, so the key must turn over with it.
			strconv.FormatBool(p.CurrentPeriodEnd != nil && p.CurrentPeriodEnd.After(time.Now())),
		}, "|")
	}
	return strconv.FormatUint(generation, 10) + "|" + viewer
}

func (h *Handler) catalogResponseKey(p *identitykit.Profile) string {
	return catalogResponseKeyFor(h.cache.catalogToken(), p)
}

// resolvedAccessFingerprint names what a resolved account may open: its plan,
// its flags and its content grants.
func resolvedAccessFingerprint(res *entitlementkit.Resolved) string {
	parts := make([]string, 0, len(res.Flags)+len(res.Content))
	for flag, on := range res.Flags {
		if on {
			parts = append(parts, "flag:"+flag)
		}
	}
	for ref, on := range res.Content {
		if on {
			parts = append(parts, "content:"+ref)
		}
	}
	slices.Sort(parts)
	sum := sha256.Sum256([]byte(res.EffectivePlan + "\x00" + strings.Join(parts, "\x00")))
	return hex.EncodeToString(sum[:8])
}

func (c *catalogResponseCache) get(key string) (catalogResponseEntry, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if !c.syncGenerationLocked(key) {
		return catalogResponseEntry{}, false
	}
	element, ok := c.entries[key]
	if !ok {
		return catalogResponseEntry{}, false
	}
	item := element.Value.(*catalogResponseCacheItem)
	if !time.Now().Before(item.entry.expiresAt) {
		c.removeLocked(element)
		return catalogResponseEntry{}, false
	}
	c.recent.MoveToFront(element)
	return item.entry, true
}

func (c *catalogResponseCache) put(key string, entry catalogResponseEntry) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if !c.syncGenerationLocked(key) {
		return
	}
	c.pruneExpiredLocked(time.Now())
	if entry.size() > catalogResponseCacheMaxBytes {
		return
	}
	if c.entries == nil {
		c.entries = map[string]*list.Element{}
	}
	if existing, ok := c.entries[key]; ok {
		c.removeLocked(existing)
	}
	item := &catalogResponseCacheItem{key: key, entry: entry}
	c.entries[key] = c.recent.PushFront(item)
	c.totalBytes += entry.size()
	for len(c.entries) > catalogResponseCacheMaxEntries || c.totalBytes > catalogResponseCacheMaxBytes {
		c.removeLocked(c.recent.Back())
	}
	c.schedulePruneLocked()
}

func (c *catalogResponseCache) schedulePruneLocked() {
	if c.pruneScheduled || len(c.entries) == 0 {
		return
	}
	var next time.Time
	for _, element := range c.entries {
		expiresAt := element.Value.(*catalogResponseCacheItem).entry.expiresAt
		if next.IsZero() || expiresAt.Before(next) {
			next = expiresAt
		}
	}
	c.pruneScheduled = true
	// Keep the scan bounded to four callbacks per second when entries expire together.
	time.AfterFunc(max(time.Until(next), 250*time.Millisecond), func() {
		c.mu.Lock()
		defer c.mu.Unlock()
		c.pruneScheduled = false
		c.pruneExpiredLocked(time.Now())
		if len(c.entries) == 0 {
			c.clearLocked()
			return
		}
		c.schedulePruneLocked()
	})
}

func (c *catalogResponseCache) syncGenerationLocked(key string) bool {
	version, _, _ := strings.Cut(key, "|")
	generation, err := strconv.ParseUint(version, 10, 64)
	if err != nil {
		return false
	}
	if !c.hasVersion {
		c.generation = generation
		c.hasVersion = true
		return true
	}
	if generation < c.generation {
		return false
	}
	if generation > c.generation {
		c.clearLocked()
		c.generation = generation
	}
	return true
}

func (c *catalogResponseCache) pruneExpiredLocked(now time.Time) {
	for element := c.recent.Back(); element != nil; {
		previous := element.Prev()
		if !now.Before(element.Value.(*catalogResponseCacheItem).entry.expiresAt) {
			c.removeLocked(element)
		}
		element = previous
	}
}

func (c *catalogResponseCache) removeLocked(element *list.Element) {
	if element == nil {
		return
	}
	item := element.Value.(*catalogResponseCacheItem)
	delete(c.entries, item.key)
	c.totalBytes -= item.entry.size()
	c.recent.Remove(element)
}

func (c *catalogResponseCache) clear() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.clearLocked()
}

func (c *catalogResponseCache) clearLocked() {
	c.entries = nil
	c.recent.Init()
	c.totalBytes = 0
}

// catalogResponseView builds (or reuses) one viewer's catalog body; index
// selects the slim learner projection (catalogIndexOf). Both views share the
// gating pass and are cached side by side under distinct keys.
func (h *Handler) catalogResponseView(
	ctx context.Context, p *identitykit.Profile, index bool,
) (catalogResponseEntry, error) {
	key := h.catalogResponseKey(p)
	if p != nil && h.engine != nil {
		if opts := resolveOpts(p); !entitlementkit.Bypass(opts) {
			// A token unlock, a bought problem or an admin grant opens content
			// without touching plan or status, so the key carries what the
			// account resolves to. Keyed by profile alone, the catalog the
			// client re-pulls after an unlock came back from this cache with
			// the problem still locked.
			res := h.resolveAccount(ctx, opts)
			if res == nil {
				return catalogResponseEntry{}, errCatalogEntitlementsUnavailable
			}
			key += "|" + resolvedAccessFingerprint(res)
		}
	}
	if index {
		key += "|" + catalogIndexView
	}
	if cached, ok := h.catalogResponses.get(key); ok {
		return cached, nil
	}
	loaded := h.catalogResponses.loads.DoChan(key, func() (any, error) {
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), catalogResponseBuildTimeout)
		defer cancel()
		if cached, ok := h.catalogResponses.get(key); ok {
			return cached, nil
		}
		courses, err := h.loadPublicCatalog(loadCtx)
		if err != nil {
			return catalogResponseEntry{}, err
		}
		h.stampAccessTiers(loadCtx, courses)
		courses = h.applyCoursePaywalls(loadCtx, p, courses)
		var body any = courses
		if index {
			body = catalogIndexOf(courses)
		}
		payload, err := json.Marshal(body)
		if err != nil {
			return catalogResponseEntry{}, err
		}
		payload = append(payload, '\n')
		entry := catalogResponseEntry{
			payload:   payload,
			gzipped:   gzipCatalogPayload(payload),
			expiresAt: time.Now().Add(catalogResponseCacheTTL),
		}
		sum := sha256.Sum256(payload)
		entry.etag = `"catalog-` + hex.EncodeToString(sum[:]) + `"`
		h.catalogResponses.put(key, entry)
		return entry, nil
	})
	select {
	case <-ctx.Done():
		return catalogResponseEntry{}, ctx.Err()
	case result := <-loaded:
		if result.Err != nil {
			return catalogResponseEntry{}, result.Err
		}
		return result.Val.(catalogResponseEntry), nil
	}
}

// InvalidateCatalogCache drops the memoized catalog from outside this package.
// Exported as a method (not a package function) so callers inject it as a
// narrow interface rather than importing content for its globals — the admin
// free-set save uses it, because a change to what is practiceable should not
// wait out a cached catalog build.
func (h *Handler) InvalidateCatalogCache() {
	h.cache.invalidateCatalog()
	h.catalogResponses.clear()
}

// catalogCacheToken marks the invalidation generation before a database read.
// A cache fill may only publish a result while that generation is unchanged;
// otherwise a read started before an admin write could restore stale content
// after the write invalidated the cache.
var errContentStoreUnavailable = errors.New("content store unavailable")

// joinPublicLoad runs one detached public read per key and lets later callers
// wait on it. A canceled request leaves the shared read running, so one studio
// boot cannot fan a catalog, browse, or pattern fill out across the pool.
func joinPublicLoad(
	ctx context.Context,
	group *singleflight.Group,
	key string,
	load func(context.Context) (any, error),
) (any, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	result := group.DoChan(key, func() (any, error) {
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), catalogResponseBuildTimeout)
		defer cancel()
		return load(loadCtx)
	})
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case loaded := <-result:
		if loaded.Err != nil {
			return nil, loaded.Err
		}
		return loaded.Val, nil
	}
}
