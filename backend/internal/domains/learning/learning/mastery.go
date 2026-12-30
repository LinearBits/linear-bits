package learning

import (
	"context"
	"net/http"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// MLMasteryPolicyVersion identifies the mastery estimation policy.
const MLMasteryPolicyVersion = "mastery-statistical-v1"

const maxMasterySkills = 200

const masteryResponseCacheTTL = 90 * time.Second

// SkillMasteryStat is the statistical (attempt-derived) mastery for one skill.
type SkillMasteryStat struct {
	SkillID       string
	MasteryPct    int
	EvidenceCount int
	// RepItemID is a representative item for the skill (the lowest-scoring
	// attempted item), used to anchor a weak-skill recommendation.
	RepItemID string
}

// SkillMasteryDTO is the API shape returned to the learner client.
type SkillMasteryDTO struct {
	SkillID       string `json:"skillId"`
	MasteryPct    int    `json:"masteryPct"`
	EvidenceCount int    `json:"evidenceCount"`
	Source        string `json:"source"`
}

// MasteryStore is the optional data surface for per-skill mastery. Repository
// implements it; the handler degrades to an empty result when the store does
// not (keeping the endpoint safe for stub stores in tests).
type MasteryStore interface {
	SkillMastery(ctx context.Context, ownerID string, limit int) ([]SkillMasteryStat, error)
}

type masteryCacheEntry struct {
	expiresAt time.Time
	skills    []SkillMasteryDTO
	stats     []SkillMasteryStat
}

// masteryResponseCache is a small per-Handler TTL cache for GET
// /api/learning/mastery. Instance-scoped (a Handler field, see api.go)
// instead of package-level, matching embeddedCatalogCache's pattern: two
// Handlers in the same process — as tests construct — never share entries,
// and the cache resets cleanly with the Handler instead of leaking globally.
type masteryResponseCache struct {
	mu          sync.Mutex
	entries     map[string]masteryCacheEntry
	pruner      cachePruner
	flights     singleflight.Group
	statFlights singleflight.Group
}

func statisticalMastery(stats []SkillMasteryStat) []SkillMasteryDTO {
	out := make([]SkillMasteryDTO, len(stats))
	for i, stat := range stats {
		out[i] = SkillMasteryDTO{
			SkillID:       stat.SkillID,
			MasteryPct:    clampPct(stat.MasteryPct),
			EvidenceCount: stat.EvidenceCount,
			Source:        "statistical",
		}
	}
	return out
}

func (h *Handler) handleGetMastery(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	if cached, ok := h.cachedMasteryResponse(owner); ok {
		httputil.WriteJSON(w, http.StatusOK, masteryResponse(cached))
		return
	}
	requestCtx := r.Context()
	flight := h.masteryCache.flights.DoChan(owner, func() (any, error) {
		if cached, ok := h.cachedMasteryResponse(owner); ok {
			return cached, nil
		}
		ctx, cancel := sharedFlightContext(requestCtx)
		defer cancel()
		stats, err := h.loadSkillMasteryStats(ctx, owner)
		if err != nil {
			return nil, err
		}
		out := statisticalMastery(stats)
		h.storeMasteryResponse(owner, out)
		return out, nil
	})
	select {
	case <-requestCtx.Done():
		return
	case result := <-flight:
		if result.Err != nil {
			h.writeErr(w, r, result.Err, http.StatusInternalServerError, "query failed")
			return
		}
		out, _ := result.Val.([]SkillMasteryDTO)
		httputil.WriteJSON(w, http.StatusOK, masteryResponse(out))
	}
}

// sharedFlightTimeout bounds a singleflight load that outlives its caller.
const sharedFlightTimeout = 30 * time.Second

// sharedFlightContext detaches a singleflight load from the request that
// happened to start it: every waiter shares the result, so one caller's
// cancellation must not fail the others.
func sharedFlightContext(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.WithoutCancel(ctx), sharedFlightTimeout)
}

func masteryResponse(skills []SkillMasteryDTO) map[string]any {
	if skills == nil {
		skills = []SkillMasteryDTO{}
	}
	return map[string]any{
		"contractVersion": LearningContractVersion,
		"generatedAt":     time.Now().UTC(),
		"policyVersion":   MLMasteryPolicyVersion,
		"skills":          skills,
	}
}

func (h *Handler) loadSkillMasteryStats(ctx context.Context, owner string) ([]SkillMasteryStat, error) {
	if owner == "" {
		return []SkillMasteryStat{}, nil
	}
	if stats, ok := h.cachedMasteryStats(owner); ok {
		return stats, nil
	}
	flight := h.masteryCache.statFlights.DoChan(owner, func() (any, error) {
		if stats, ok := h.cachedMasteryStats(owner); ok {
			return stats, nil
		}
		store, ok := h.repo.(MasteryStore)
		if !ok {
			return []SkillMasteryStat{}, nil
		}
		ctx, cancel := sharedFlightContext(ctx)
		defer cancel()
		stats, err := store.SkillMastery(ctx, owner, maxMasterySkills)
		if err != nil {
			return nil, err
		}
		h.storeMasteryStats(owner, stats)
		return cloneMasteryStats(stats), nil
	})
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case result := <-flight:
		if result.Err != nil {
			return nil, result.Err
		}
		out, _ := result.Val.([]SkillMasteryStat)
		return cloneMasteryStats(out), nil
	}
}

func (h *Handler) cachedMasteryStats(owner string) ([]SkillMasteryStat, bool) {
	if owner == "" {
		return nil, false
	}
	c := &h.masteryCache
	c.mu.Lock()
	defer c.mu.Unlock()
	ent, ok := c.entries[owner]
	if !ok {
		return nil, false
	}
	if !time.Now().Before(ent.expiresAt) {
		delete(c.entries, owner)
		return nil, false
	}
	if ent.stats == nil {
		return nil, false
	}
	return cloneMasteryStats(ent.stats), true
}

func (h *Handler) storeMasteryStats(owner string, stats []SkillMasteryStat) {
	if owner == "" {
		return
	}
	c := &h.masteryCache
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.entries == nil {
		c.entries = map[string]masteryCacheEntry{}
	}
	evictForInsert(c.entries, owner, time.Now(), func(e masteryCacheEntry) time.Time { return e.expiresAt })
	prev := c.entries[owner]
	expiresAt := prev.expiresAt
	if expiresAt.IsZero() || time.Now().After(expiresAt) {
		expiresAt = time.Now().Add(masteryResponseCacheTTL)
	}
	c.entries[owner] = masteryCacheEntry{
		expiresAt: expiresAt,
		skills:    prev.skills,
		stats:     cloneMasteryStats(stats),
	}
	scheduleCachePrune(&c.pruner, &c.mu, &c.entries, func(e masteryCacheEntry) time.Time { return e.expiresAt })
}

func cloneMasteryStats(in []SkillMasteryStat) []SkillMasteryStat {
	if in == nil {
		return []SkillMasteryStat{}
	}
	return append([]SkillMasteryStat(nil), in...)
}

func (h *Handler) cachedMasteryResponse(owner string) ([]SkillMasteryDTO, bool) {
	if owner == "" {
		return nil, false
	}
	c := &h.masteryCache
	c.mu.Lock()
	defer c.mu.Unlock()
	ent, ok := c.entries[owner]
	if !ok {
		return nil, false
	}
	if time.Now().After(ent.expiresAt) {
		delete(c.entries, owner)
		return nil, false
	}
	// Recommendations can populate stats first. A stats-only entry must not
	// look like a finished mastery DTO or the dashboard paints an empty map.
	if ent.skills == nil {
		return nil, false
	}
	return cloneMasterySkills(ent.skills), true
}

func (h *Handler) storeMasteryResponse(owner string, skills []SkillMasteryDTO) {
	if owner == "" {
		return
	}
	c := &h.masteryCache
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.entries == nil {
		c.entries = map[string]masteryCacheEntry{}
	}
	evictForInsert(c.entries, owner, time.Now(), func(e masteryCacheEntry) time.Time { return e.expiresAt })
	prev := c.entries[owner]
	// The DTOs are derived from the entry's stats, which may already be up to a
	// TTL old. Restarting the clock here kept those stats (and the response)
	// alive for up to two TTLs, so only a fresh entry starts a new TTL.
	expiresAt := prev.expiresAt
	if prev.stats == nil || expiresAt.IsZero() || time.Now().After(expiresAt) {
		expiresAt = time.Now().Add(masteryResponseCacheTTL)
	}
	c.entries[owner] = masteryCacheEntry{
		expiresAt: expiresAt,
		skills:    cloneMasterySkills(skills),
		stats:     prev.stats,
	}
	scheduleCachePrune(&c.pruner, &c.mu, &c.entries, func(e masteryCacheEntry) time.Time { return e.expiresAt })
}

func cloneMasterySkills(in []SkillMasteryDTO) []SkillMasteryDTO {
	if in == nil {
		return []SkillMasteryDTO{}
	}
	return append([]SkillMasteryDTO(nil), in...)
}
