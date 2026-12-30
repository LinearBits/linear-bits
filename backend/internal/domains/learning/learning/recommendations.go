package learning

import (
	"context"
	"fmt"
	"net/http"
	"sort"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
)

const (
	// DeterministicRecommendationPolicy mirrors the client fallback policy id.
	DeterministicRecommendationPolicy = "deterministic-v1"
	// LearnedRankPolicy is used when the pad recommend model reorders candidates.
	LearnedRankPolicy = "learned-rank-v1"
	// SignalRankPolicy is the deterministic policy when the retention and
	// knowledge_trace signals (ml_learner_signals.go) changed the returned page.
	SignalRankPolicy = "signal-rank-v1"
	// weakSkillMasteryCeiling is the mastery below which a skill is "weak".
	weakSkillMasteryCeiling     = 80
	maxRecommendations          = 10
	maxRecommendationDueReviews = 64
	recommendationCacheTTL      = 20 * time.Second
)

type recommendationResponse struct {
	ContractVersion         int                      `json:"contractVersion"`
	PolicyVersion           string                   `json:"policyVersion"`
	Recommendations         []LearningRecommendation `json:"recommendations"`
	MemorizationUnavailable bool                     `json:"memorizationUnavailable"`
}

type recommendationCacheEntry struct {
	expiresAt time.Time
	response  recommendationResponse
}

type recommendationResponseCache struct {
	mu      sync.Mutex
	entries map[string]recommendationCacheEntry
	pruner  cachePruner
	flights singleflight.Group
}

// recoCandidate is an internal, rankable recommendation candidate.
type recoCandidate struct {
	ItemID        string
	SkillID       string
	ReasonCode    RecommendationReasonCode
	MasteryPct    int
	EvidenceCount int
	DueAt         time.Time
}

var reasonPriority = map[RecommendationReasonCode]int{
	RecommendationOverdueReview: 0,
	RecommendationWeakSkill:     1,
	RecommendationCoverage:      2,
}

// rankRecommendationCandidates orders candidates deterministically: by
// reason-code priority, then overdue-first for reviews and weakest-first for
// skills, then by item ID.
func rankRecommendationCandidates(candidates []recoCandidate) []recoCandidate {
	out := append([]recoCandidate(nil), candidates...)
	sort.SliceStable(out, func(i, j int) bool {
		a, b := out[i], out[j]
		if pa, pb := reasonPriority[a.ReasonCode], reasonPriority[b.ReasonCode]; pa != pb {
			return pa < pb
		}
		switch a.ReasonCode {
		case RecommendationOverdueReview:
			if !a.DueAt.Equal(b.DueAt) {
				return a.DueAt.Before(b.DueAt)
			}
		case RecommendationWeakSkill, RecommendationCoverage:
			if a.MasteryPct != b.MasteryPct {
				return a.MasteryPct < b.MasteryPct
			}
		}
		return a.ItemID < b.ItemID
	})
	return out
}

func (c recoCandidate) toRecommendation(policy string) LearningRecommendation {
	reason := ""
	switch c.ReasonCode {
	case RecommendationOverdueReview:
		reason = "This review is overdue and ready now."
	case RecommendationWeakSkill:
		reason = "Strengthen " + c.SkillID + " based on your scored evidence."
	case RecommendationCoverage:
		reason = "Recommended for your " + c.SkillID + " target skill."
	default:
		if c.SkillID != "" {
			reason = "Recommended based on your recent practice."
		}
	}
	title := c.ItemID
	if title == "" {
		title = c.SkillID
	}
	return LearningRecommendation{
		ContractVersion: LearningContractVersion,
		ID:              policy + ":" + string(c.ReasonCode) + ":" + c.ItemID,
		ItemID:          c.ItemID,
		Title:           title,
		ReasonCode:      c.ReasonCode,
		Reason:          reason,
		PolicyVersion:   policy,
		Dismissible:     true,
		FeedbackOptions: []string{"helpful", "not_helpful", "too_easy", "too_hard"},
	}
}

func (h *Handler) handleGetRecommendations(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}

	reviewPracticeAvailable := featureflags.Enabled(r.Context(), h.flags, featureflags.Memorization)
	response, err := h.recommendations(r.Context(), p, reviewPracticeAvailable)
	if err != nil {
		h.writeReadErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, response)
}

func (h *Handler) recommendations(
	ctx context.Context,
	p *identitykit.Profile,
	reviewPracticeAvailable bool,
) (recommendationResponse, error) {
	owner := p.ID
	cacheKey := owner + ":standard"
	if reviewPracticeAvailable {
		cacheKey = owner + ":reviews"
	}
	if cached, ok := h.cachedRecommendationResponse(cacheKey); ok {
		return cached, nil
	}
	flight := h.recommendationCache.flights.DoChan(cacheKey, func() (any, error) {
		if cached, ok := h.cachedRecommendationResponse(cacheKey); ok {
			return cached, nil
		}
		flightCtx, cancel := sharedFlightContext(ctx)
		defer cancel()
		response, buildErr := h.buildRecommendations(flightCtx, p, reviewPracticeAvailable)
		if buildErr != nil {
			return nil, buildErr
		}
		h.storeRecommendationResponse(cacheKey, response)
		return response, nil
	})
	select {
	case <-ctx.Done():
		return recommendationResponse{}, ctx.Err()
	case result := <-flight:
		if result.Err != nil {
			return recommendationResponse{}, result.Err
		}
		response, ok := result.Val.(recommendationResponse)
		if !ok {
			return recommendationResponse{}, fmt.Errorf("recommendations: unexpected flight result %T", result.Val)
		}
		return response, nil
	}
}

func (h *Handler) buildRecommendations(
	ctx context.Context,
	p *identitykit.Profile,
	reviewPracticeAvailable bool,
) (recommendationResponse, error) {
	owner := p.ID
	var due []ReviewCardDTO
	var stats []SkillMasteryStat
	_, hasMastery := h.repo.(MasteryStore)
	group, _ := safe.NewErrGroup(ctx)
	if reviewPracticeAvailable {
		group.Go("learning.reco.due_reviews", func(groupCtx context.Context) error {
			var err error
			// Accessible cards only: a deck whose oldest due cards are locked
			// (a lapsed Pro plan) otherwise filled the whole read with them and
			// the free cards due behind never became a recommendation.
			due, err = h.accessibleDueReviews(groupCtx, p, time.Now(), maxRecommendationDueReviews)
			return err
		})
	}
	if hasMastery {
		group.Go("learning.reco.mastery", func(groupCtx context.Context) error {
			var err error
			stats, err = h.loadSkillMasteryStats(groupCtx, owner)
			return err
		})
	}
	if err := group.Wait(); err != nil {
		return recommendationResponse{}, err
	}

	var candidates []recoCandidate

	// Overdue reviews (highest deterministic priority) are available to every
	// signed-in learner while the operator release switch is on.
	if reviewPracticeAvailable {
		for _, card := range due {
			candidates = append(candidates, recoCandidate{
				ItemID:     card.ProblemID,
				ReasonCode: RecommendationOverdueReview,
				DueAt:      card.Due,
			})
		}
	}

	// Weak skills, from attempt-derived mastery.
	if hasMastery {
		candidates = append(candidates, weakSkillCandidates(stats)...)
	}
	candidates, err := h.accessibleRecommendationCandidates(ctx, p, candidates)
	if err != nil {
		return recommendationResponse{}, err
	}

	policy := DeterministicRecommendationPolicy
	ranked := rankRecommendationCandidates(candidates)
	recs := make([]LearningRecommendation, 0, len(ranked))
	for i, cand := range ranked {
		if i >= maxRecommendations {
			break
		}
		recs = append(recs, cand.toRecommendation(policy))
	}
	return recommendationResponse{
		ContractVersion:         LearningContractVersion,
		PolicyVersion:           policy,
		Recommendations:         recs,
		MemorizationUnavailable: !reviewPracticeAvailable,
	}, nil
}

// weakSkillCandidates returns one candidate per representative item. Several
// weak skills can share a representative item; emitting each would repeat the
// item under the same recommendation id (and the same ML score key), so the
// weakest skill speaks for the item.
func weakSkillCandidates(stats []SkillMasteryStat) []recoCandidate {
	out := make([]recoCandidate, 0, len(stats))
	byItem := make(map[string]int, len(stats))
	for _, stat := range stats {
		if stat.MasteryPct >= weakSkillMasteryCeiling || stat.RepItemID == "" {
			continue
		}
		candidate := recoCandidate{
			ItemID:        stat.RepItemID,
			SkillID:       stat.SkillID,
			ReasonCode:    RecommendationWeakSkill,
			MasteryPct:    stat.MasteryPct,
			EvidenceCount: stat.EvidenceCount,
		}
		if i, seen := byItem[stat.RepItemID]; seen {
			if candidate.MasteryPct < out[i].MasteryPct ||
				(candidate.MasteryPct == out[i].MasteryPct && candidate.SkillID < out[i].SkillID) {
				out[i] = candidate
			}
			continue
		}
		byItem[stat.RepItemID] = len(out)
		out = append(out, candidate)
	}
	return out
}

func (h *Handler) accessibleRecommendationCandidates(
	ctx context.Context,
	p *identitykit.Profile,
	candidates []recoCandidate,
) ([]recoCandidate, error) {
	if len(candidates) == 0 || h.problemGate == nil {
		return []recoCandidate{}, nil
	}
	ids := make([]string, len(candidates))
	for i, candidate := range candidates {
		ids[i] = catalogAccessItemID(candidate.ItemID)
	}
	// An outage must not be cached as "nothing to recommend" for the TTL.
	locked, err := h.problemLockVerdicts(ctx, p, ids)
	if err != nil {
		return nil, err
	}
	out := make([]recoCandidate, 0, len(candidates))
	for _, candidate := range candidates {
		isLocked, known := locked[catalogAccessItemID(candidate.ItemID)]
		if known && !isLocked {
			out = append(out, candidate)
		}
	}
	return out, nil
}

func (h *Handler) cachedRecommendationResponse(key string) (recommendationResponse, bool) {
	c := &h.recommendationCache
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.entries[key]
	if !ok {
		return recommendationResponse{}, false
	}
	if time.Now().After(entry.expiresAt) {
		delete(c.entries, key)
		return recommendationResponse{}, false
	}
	entry.response.Recommendations = append(
		[]LearningRecommendation{},
		entry.response.Recommendations...,
	)
	return entry.response, true
}

func (h *Handler) storeRecommendationResponse(key string, response recommendationResponse) {
	c := &h.recommendationCache
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.entries == nil {
		c.entries = map[string]recommendationCacheEntry{}
	}
	evictForInsert(c.entries, key, time.Now(), func(e recommendationCacheEntry) time.Time { return e.expiresAt })
	response.Recommendations = append([]LearningRecommendation{}, response.Recommendations...)
	c.entries[key] = recommendationCacheEntry{
		expiresAt: time.Now().Add(recommendationCacheTTL),
		response:  response,
	}
	scheduleCachePrune(&c.pruner, &c.mu, &c.entries, func(e recommendationCacheEntry) time.Time { return e.expiresAt })
}
