package entitlement

import (
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/planaccess"
)

const (
	resolveCacheTTL               = 45 * time.Second
	resolveCachePruneInterval     = 5 * time.Second
	resolveCacheInitialPruneDelay = 250 * time.Millisecond
)

type resolveCacheEntry struct {
	epoch     uint64
	expiresAt time.Time
	resolved  *entitlementkit.Resolved
}

func resolveCacheKey(opts entitlementkit.ResolveOptions) string {
	var period string
	if opts.CurrentPeriodEnd != nil {
		period = opts.CurrentPeriodEnd.UTC().Format(time.RFC3339Nano)
	}
	admin := "0"
	if opts.IsAdmin {
		admin = "1"
	}
	return strings.Join([]string{
		strings.ToLower(strings.TrimSpace(opts.ProfileID)),
		planaccess.NormalizePlanID(opts.PlanID),
		strings.TrimSpace(strings.ToLower(opts.SubscriptionStatus)),
		period,
		admin,
	}, "\x00")
}

func (e *Engine) cachedResolve(opts entitlementkit.ResolveOptions) (*entitlementkit.Resolved, uint64, bool) {
	if e == nil || entitlementkit.Bypass(opts) {
		return nil, 0, false
	}
	normProfile := strings.ToLower(strings.TrimSpace(opts.ProfileID))
	if normProfile == "" {
		return nil, 0, false
	}
	return e.cachedResolveKeyed(normProfile, resolveCacheKey(opts), false)
}

func (e *Engine) cachedResolveKeyed(normProfile, key string, bypass bool) (*entitlementkit.Resolved, uint64, bool) {
	if e == nil || normProfile == "" || bypass {
		return nil, 0, false
	}
	e.resolveCacheMu.RLock()
	epoch := max(e.resolveEpoch, e.profileEpochs[normProfile])
	ent, ok := e.resolveCache[key]
	now := time.Now()
	e.resolveCacheMu.RUnlock()
	if !ok {
		return nil, epoch, false
	}
	if ent.epoch != epoch || !now.Before(ent.expiresAt) {
		e.resolveCacheMu.Lock()
		curEpoch := max(e.resolveEpoch, e.profileEpochs[normProfile])
		if cur, exists := e.resolveCache[key]; exists && (cur.epoch != curEpoch || !time.Now().Before(cur.expiresAt)) {
			delete(e.resolveCache, key)
		}
		e.resolveCacheMu.Unlock()
		return nil, curEpoch, false
	}
	// Clone outside the lock; cached *Resolved is never mutated in place.
	return cloneResolved(ent.resolved), epoch, true
}

func (e *Engine) storeResolve(opts entitlementkit.ResolveOptions, res *entitlementkit.Resolved, epoch uint64) (stored bool, epochMismatch bool) {
	if e == nil || res == nil || entitlementkit.Bypass(opts) {
		return false, false
	}
	normProfile := strings.ToLower(strings.TrimSpace(opts.ProfileID))
	if normProfile == "" {
		return false, false
	}
	return e.storeResolveKeyed(normProfile, resolveCacheKey(opts), opts, res, epoch, false)
}

func (e *Engine) storeResolveKeyed(normProfile, key string, opts entitlementkit.ResolveOptions, res *entitlementkit.Resolved, epoch uint64, bypass bool) (stored bool, epochMismatch bool) {
	if e == nil || normProfile == "" || res == nil || bypass {
		return false, false
	}
	e.resolveCacheMu.Lock()
	defer e.resolveCacheMu.Unlock()
	if max(e.resolveEpoch, e.profileEpochs[normProfile]) != epoch {
		return false, true
	}
	if e.resolveCache == nil {
		e.resolveCache = map[string]resolveCacheEntry{}
	}
	now := time.Now()
	if len(e.resolveCache) >= resolveCacheMaxEntries {
		pruneResolveCacheLocked(e.resolveCache, now)
	}
	expiresAt := now.Add(resolveCacheTTL)
	if end := opts.CurrentPeriodEnd; end != nil && end.Before(expiresAt) {
		if end.After(now) {
			expiresAt = *end
		} else if res.EffectivePlan != EffectivePlanIDAt(opts.PlanID, opts.SubscriptionStatus, end, now) {
			return false, false
		}
	}
	if end := res.EarliestExpiry; end != nil {
		if !end.After(now) {
			return false, false
		}
		if end.Before(expiresAt) {
			expiresAt = *end
		}
	}
	e.resolveCache[key] = resolveCacheEntry{
		epoch: epoch, expiresAt: expiresAt,
		resolved: cloneResolved(res),
	}
	if e.resolveNextPruneAt.IsZero() || expiresAt.Before(e.resolveNextPruneAt) {
		e.resolveNextPruneAt = expiresAt
	}
	e.scheduleResolvePruneLocked()
	return true, false
}

func (e *Engine) scheduleResolvePruneLocked() {
	if e.resolvePruneScheduled || len(e.resolveCache) == 0 {
		return
	}
	delay := resolveCacheInitialPruneDelay
	if !e.resolveNextPruneAt.IsZero() {
		// Group nearby expirations on a coarse sweep interval so a busy cache
		// never scans 16k entries multiple times per second under write lock.
		delay = max(time.Until(e.resolveNextPruneAt), resolveCachePruneInterval)
	}
	e.resolvePruneScheduled = true
	time.AfterFunc(delay, func() {
		e.resolveCacheMu.Lock()
		defer e.resolveCacheMu.Unlock()
		e.resolvePruneScheduled = false
		nextExpiry := pruneExpiredResolveCacheLocked(e.resolveCache, time.Now())
		if len(e.resolveCache) == 0 {
			e.resolveCache = nil
			e.resolveNextPruneAt = time.Time{}
			return
		}
		e.resolveNextPruneAt = nextExpiry
		e.scheduleResolvePruneLocked()
	})
}

// resolveCacheMaxEntries bounds the cache at roughly "every signed-in user
// active within one TTL, with headroom". One entry per (profile, plan, status,
// period, admin) tuple, and the tuple is stable per user between plan changes,
// so this is effectively a concurrent-user ceiling.
const resolveCacheMaxEntries = 16384

// pruneResolveCacheLocked makes room without emptying the cache.
//
// The previous behaviour at the cap was `e.resolveCache = map[...]{}` — a full
// flush. Below a few thousand concurrent users that is invisible, but past the
// cap it turns into a stampede: the map fills, every entry is discarded at
// once, and the next moment every active user misses simultaneously and hits
// Postgres for a resolve. The load spike arrives exactly when traffic is
// highest, which is the worst possible time to lose a cache.
//
// Expired entries go first, since evicting those costs nothing. Only if that
// frees too little does it evict live entries, and then it takes the ones
// closest to expiring — they were about to be re-resolved anyway.
func pruneResolveCacheLocked(cache map[string]resolveCacheEntry, now time.Time) {
	pruneExpiredResolveCacheLocked(cache, now)
	// A quarter of the cap is the eviction budget: large enough that pruning is
	// rare, small enough that no single request pays for a big scan.
	target := resolveCacheMaxEntries - resolveCacheMaxEntries/4
	if len(cache) <= target {
		return
	}
	deadlines := make([]time.Time, 0, len(cache))
	for _, entry := range cache {
		deadlines = append(deadlines, entry.expiresAt)
	}
	sort.Slice(deadlines, func(i, j int) bool { return deadlines[i].Before(deadlines[j]) })
	cutoff := deadlines[len(cache)-target-1]
	for key, entry := range cache {
		if len(cache) <= target {
			return
		}
		if !entry.expiresAt.After(cutoff) {
			delete(cache, key)
		}
	}
}

func pruneExpiredResolveCacheLocked(cache map[string]resolveCacheEntry, now time.Time) time.Time {
	var next time.Time
	for key, entry := range cache {
		if !now.Before(entry.expiresAt) {
			delete(cache, key)
			continue
		}
		if next.IsZero() || entry.expiresAt.Before(next) {
			next = entry.expiresAt
		}
	}
	return next
}

// InvalidateResolveCache drops cached Resolve results for a profile (grants /
// addons / plan changes). Empty profileID clears the whole map.
func (e *Engine) InvalidateResolveCache(profileID string) {
	if e == nil {
		return
	}
	e.resolveCacheMu.Lock()
	defer e.resolveCacheMu.Unlock()
	e.resolveSerial++
	profileID = strings.ToLower(strings.TrimSpace(profileID))
	if profileID == "" || (len(e.profileEpochs) >= resolveCacheMaxEntries && e.profileEpochs[profileID] == 0) {
		e.resolveEpoch = e.resolveSerial
		e.profileEpochs = nil
		e.resolveCache = nil
		e.resolveNextPruneAt = time.Time{}
		return
	}
	if e.profileEpochs == nil {
		e.profileEpochs = make(map[string]uint64)
	}
	e.profileEpochs[profileID] = e.resolveSerial
}

func (e *Engine) profileResolveEpochLocked(profileID string) uint64 {
	return max(e.resolveEpoch, e.profileEpochs[strings.ToLower(strings.TrimSpace(profileID))])
}

func cloneResolved(in *entitlementkit.Resolved) *entitlementkit.Resolved {
	if in == nil {
		return nil
	}
	out := &entitlementkit.Resolved{
		EffectivePlan: in.EffectivePlan,
		Flags:         make(map[string]bool, len(in.Flags)),
		Limits:        make(map[string]int, len(in.Limits)),
	}
	if in.EarliestExpiry != nil {
		exp := *in.EarliestExpiry
		out.EarliestExpiry = &exp
	}
	for k, v := range in.Flags {
		out.Flags[k] = v
	}
	for k, v := range in.Limits {
		out.Limits[k] = v
	}
	if len(in.Content) > 0 {
		out.Content = make(map[string]bool, len(in.Content))
		for k, v := range in.Content {
			out.Content[k] = v
		}
	}
	return out
}
