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
	"sync/atomic"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"golang.org/x/sync/singleflight"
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

func catalogResponseKey(p *identitykit.Profile) string {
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
	return strconv.FormatUint(catalogCacheToken(), 10) + "|" + viewer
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
	key := catalogResponseKey(p)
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

// catalogSnapshot bundles the assembled public catalog with every index the
// positional paywall derives from it. Catalog and indexes always come from the
// SAME build: the whole snapshot lives behind one atomic pointer, so an
// invalidate racing a store can never leave a stale rank map visible next to a
// missing (or newer) catalog.
type catalogSnapshot struct {
	// cachedAt bounds staleness across replicas. Local admin writes invalidate
	// immediately; the TTL ensures a write handled by another replica becomes
	// visible without relying on process-local invalidation.
	cachedAt time.Time
	// catalog is the clone source; readers must deep-clone before mutating.
	catalog []ContentCourse
	// itemRanks maps item id → rank among problem-kind items within its topic
	// (authored order). Only problem-kind items appear in the map, so a hit
	// implies the item is a catalog problem.
	itemRanks map[string]int
	// minRankByProblem maps problem id → the minimum rank across all catalog
	// placements of that problem.
	minRankByProblem map[string]int
	// problemIDByItem maps item id → its linked problem id, for problem-kind
	// items that carry one.
	problemIDByItem map[string]string
	// itemsByProblem is the inverse: problem id → every catalog placement of
	// it, in catalog order. The curated free set needs the fan-out that
	// minRankByProblem bakes in for the positional rule — curated ranks come
	// from the free-set store, not from this build, so the placements have to
	// be enumerable rather than pre-reduced. Lives here so the curated gate
	// reuses the one catalog snapshot instead of standing up a second cache.
	itemsByProblem map[string][]string
	// courseByItem and difficultyByItem carry the two facts free-access RULES
	// are written against. Difficulty is the value the catalog SERVES, so the
	// gate and the difficulty printed on the card cannot disagree.
	courseByItem     map[string]string
	difficultyByItem map[string]string
	// itemByID is the keyed lookup for ID-only paywall checks so a handful of
	// notes/drafts/bookmark ids do not walk the whole course tree.
	itemByID map[string]catalogItemRef
}

type catalogItemRef struct {
	ID, Kind, CourseID, TopicID string
}

// catalogSnapshotCache holds the snapshot between admin writes; it is
// invalidated whenever admin content mutations succeed.
var catalogSnapshotCache atomic.Pointer[catalogSnapshot]
var catalogLoadGroup singleflight.Group

var (
	catalogCacheMu      sync.Mutex
	catalogCacheVersion atomic.Uint64
)

func invalidateCatalogCache() {
	catalogCacheMu.Lock()
	catalogCacheVersion.Add(1)
	catalogSnapshotCache.Store(nil)
	catalogCacheMu.Unlock()
	invalidatePatternQuestCache()
	invalidatePatternCardCache()
	invalidateBrowseCache()
}

// InvalidateCatalogCache drops the memoized catalog from outside this package.
// Exported as a method (not a package function) so callers inject it as a
// narrow interface rather than importing content for its globals — the admin
// free-set save uses it, because a change to what is practiceable should not
// wait out a cached catalog build.
func (h *Handler) InvalidateCatalogCache() {
	invalidateCatalogCache()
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

func catalogCacheToken() uint64 { return catalogCacheVersion.Load() }

// newCatalogSnapshot derives the positional-paywall indexes for one catalog
// build. The catalog is stored as passed: callers that share the snapshot
// through the cache must hand over a private deep clone.
// courseIDOf prefers the item's own course id and falls back to the course it
// is nested under. Both are populated in the catalog build; the fallback keeps
// a course-level free-access rule working against a snapshot assembled from a
// query that left the denormalized column empty.
func courseIDOf(courseID string, it *ContentItem) string {
	if it.CourseID != "" {
		return it.CourseID
	}
	return courseID
}

func newCatalogSnapshot(catalog []ContentCourse) *catalogSnapshot {
	s := &catalogSnapshot{
		cachedAt:         time.Now(),
		catalog:          catalog,
		itemRanks:        map[string]int{},
		minRankByProblem: map[string]int{},
		problemIDByItem:  map[string]string{},
		itemsByProblem:   map[string][]string{},
		courseByItem:     map[string]string{},
		difficultyByItem: map[string]string{},
		itemByID:         map[string]catalogItemRef{},
	}
	for ci := range catalog {
		for ti := range catalog[ci].Topics {
			rank := 0
			items := catalog[ci].Topics[ti].Items
			for ii := range items {
				it := &items[ii]
				courseID := courseIDOf(catalog[ci].ID, it)
				topicID := it.TopicID
				if topicID == "" {
					topicID = catalog[ci].Topics[ti].ID
				}
				s.itemByID[it.ID] = catalogItemRef{
					ID: it.ID, Kind: it.Kind, CourseID: courseID, TopicID: topicID,
				}
				if it.Kind != problemItemKind {
					continue
				}
				s.itemRanks[it.ID] = rank
				s.courseByItem[it.ID] = courseIDOf(catalog[ci].ID, it)
				if it.Difficulty != nil && *it.Difficulty != "" {
					s.difficultyByItem[it.ID] = *it.Difficulty
				}
				if it.ProblemID != nil && *it.ProblemID != "" {
					s.problemIDByItem[it.ID] = *it.ProblemID
					if cur, ok := s.minRankByProblem[*it.ProblemID]; !ok || rank < cur {
						s.minRankByProblem[*it.ProblemID] = rank
					}
					s.itemsByProblem[*it.ProblemID] = append(s.itemsByProblem[*it.ProblemID], it.ID)
				}
				rank++
			}
		}
	}
	return s
}

func freshCatalogSnapshot() (*catalogSnapshot, bool) {
	s := catalogSnapshotCache.Load()
	if s == nil || s.cachedAt.IsZero() || time.Since(s.cachedAt) >= catalogSnapshotCacheTTL {
		return nil, false
	}
	return s, true
}

func (h *Handler) publicCatalogSnapshot(ctx context.Context) (*catalogSnapshot, error) {
	if snapshot, ok := freshCatalogSnapshot(); ok {
		return snapshot, nil
	}
	// Keyed by the cache generation: a caller that arrives after an
	// invalidation must not join a flight that read the catalog before it.
	token := catalogCacheToken()
	result := catalogLoadGroup.DoChan("public|"+strconv.FormatUint(token, 10), func() (any, error) {
		if snapshot, ok := freshCatalogSnapshot(); ok {
			return snapshot, nil
		}
		if h.repo == nil {
			return nil, errors.New("content store unavailable")
		}
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
		defer cancel()
		courses, err := h.repo.ContentCatalog(loadCtx)
		if err != nil {
			return nil, err
		}
		if courses == nil {
			courses = []ContentCourse{}
		}
		storePublicCatalog(courses, token)
		if snapshot, ok := freshCatalogSnapshot(); ok {
			return snapshot, nil
		}
		return newCatalogSnapshot(cloneCatalog(courses)), nil
	})
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case loaded := <-result:
		if loaded.Err != nil {
			return nil, loaded.Err
		}
		return loaded.Val.(*catalogSnapshot), nil
	}
}

func (h *Handler) loadPublicCatalog(ctx context.Context) ([]ContentCourse, error) {
	snapshot, err := h.publicCatalogSnapshot(ctx)
	if err != nil {
		return nil, err
	}
	return cloneCatalogForPaywall(snapshot.catalog), nil
}

func storePublicCatalog(courses []ContentCourse, token uint64) bool {
	if courses == nil {
		courses = []ContentCourse{}
	}
	// Snapshot a deep copy so the caller's slice (and nested LessonBody bytes)
	// cannot alias the cached value.
	snapshot := newCatalogSnapshot(cloneCatalog(courses))
	catalogCacheMu.Lock()
	defer catalogCacheMu.Unlock()
	if catalogCacheVersion.Load() != token {
		return false
	}
	catalogSnapshotCache.Store(snapshot)
	return true
}

// cloneCatalog deep-copies the course tree, including LessonBody byte slices.
// Used when publishing into the shared cache so callers cannot alias cached bodies.
func cloneCatalog(courses []ContentCourse) []ContentCourse {
	if courses == nil {
		return nil
	}
	out := make([]ContentCourse, len(courses))
	for i := range courses {
		out[i] = cloneCourse(courses[i], true)
	}
	return out
}

// cloneCatalogForPaywall deep-copies structure/metadata but shares LessonBody
// bytes. Paywall gating only reassigns Locked/Unlock/LessonBody headers.
func cloneCatalogForPaywall(courses []ContentCourse) []ContentCourse {
	if courses == nil {
		return nil
	}
	out := make([]ContentCourse, len(courses))
	for i := range courses {
		out[i] = cloneCourse(courses[i], false)
	}
	return out
}

func cloneCourse(c ContentCourse, copyLessonBody bool) ContentCourse {
	cp := c
	if c.Topics != nil {
		cp.Topics = make([]ContentTopic, len(c.Topics))
		for i := range c.Topics {
			cp.Topics[i] = cloneTopic(c.Topics[i], copyLessonBody)
		}
	}
	return cp
}

func cloneTopic(t ContentTopic, copyLessonBody bool) ContentTopic {
	cp := t
	if t.Items != nil {
		cp.Items = make([]ContentItem, len(t.Items))
		for i := range t.Items {
			cp.Items[i] = cloneItem(t.Items[i], copyLessonBody)
		}
	}
	return cp
}

func cloneItem(it ContentItem, copyLessonBody bool) ContentItem {
	cp := it
	if it.Prereqs != nil {
		cp.Prereqs = append([]string(nil), it.Prereqs...)
	}
	if it.SkillIDs != nil {
		cp.SkillIDs = append([]string(nil), it.SkillIDs...)
	}
	if it.LearningObjectives != nil {
		cp.LearningObjectives = append([]string(nil), it.LearningObjectives...)
	}
	if it.LessonBody != nil && copyLessonBody {
		cp.LessonBody = append(json.RawMessage(nil), it.LessonBody...)
	}
	if it.ProblemID != nil {
		s := *it.ProblemID
		cp.ProblemID = &s
	}
	if it.Difficulty != nil {
		s := *it.Difficulty
		cp.Difficulty = &s
	}
	if it.EstimatedMinutes != nil {
		n := *it.EstimatedMinutes
		cp.EstimatedMinutes = &n
	}
	if it.PassPct != nil {
		n := *it.PassPct
		cp.PassPct = &n
	}
	if it.PublishedAt != nil {
		t := *it.PublishedAt
		cp.PublishedAt = &t
	}
	return cp
}
