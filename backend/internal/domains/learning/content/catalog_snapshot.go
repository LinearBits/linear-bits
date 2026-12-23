package content

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"time"
)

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

// newCatalogSnapshot derives the positional-paywall indexes for one catalog
// build. The catalog is stored as passed: callers that share the snapshot
// through the cache must hand over a private deep clone.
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

func (c *contentCache) freshCatalogSnapshot() (*catalogSnapshot, bool) {
	if c == nil {
		return nil, false
	}
	s := c.catalogSnap.Load()
	if s == nil || s.cachedAt.IsZero() || time.Since(s.cachedAt) >= catalogSnapshotCacheTTL {
		return nil, false
	}
	return s, true
}

func (h *Handler) publicCatalogSnapshot(ctx context.Context) (*catalogSnapshot, error) {
	if h.cache == nil {
		if h.repo == nil {
			return nil, errors.New("content store unavailable")
		}
		courses, err := h.repo.ContentCatalog(ctx)
		if err != nil {
			return nil, err
		}
		if courses == nil {
			courses = []ContentCourse{}
		}
		return newCatalogSnapshot(cloneCatalog(courses)), nil
	}
	if snapshot, ok := h.cache.freshCatalogSnapshot(); ok {
		return snapshot, nil
	}
	// Keyed by the cache generation: a caller that arrives after an
	// invalidation must not join a flight that read the catalog before it.
	token := h.cache.catalogToken()
	result := h.cache.catalogLoads.DoChan("public|"+strconv.FormatUint(token, 10), func() (any, error) {
		if snapshot, ok := h.cache.freshCatalogSnapshot(); ok {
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
		h.cache.storePublicCatalog(courses, token)
		if snapshot, ok := h.cache.freshCatalogSnapshot(); ok {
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

func (c *contentCache) storePublicCatalog(courses []ContentCourse, token uint64) bool {
	if c == nil {
		return false
	}
	if courses == nil {
		courses = []ContentCourse{}
	}
	// Snapshot a deep copy so the caller's slice (and nested LessonBody bytes)
	// cannot alias the cached value.
	snapshot := newCatalogSnapshot(cloneCatalog(courses))
	c.catalogMu.Lock()
	defer c.catalogMu.Unlock()
	if c.catalogVersion.Load() != token {
		return false
	}
	c.catalogSnap.Store(snapshot)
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
