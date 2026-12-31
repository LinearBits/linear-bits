package learning

import (
	"context"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	defaultSimilarTopK = 6
	maxSimilarTopK     = 20
)

// SimilarItemDTO is one semantic "learn next" neighbor.
type SimilarItemDTO struct {
	ItemID string  `json:"itemId"`
	Title  string  `json:"title"`
	Score  float64 `json:"score"`
}

func writeEmptySimilar(w http.ResponseWriter) {
	httputil.WriteJSON(w, http.StatusOK, similarItemsResponse{Items: []SimilarItemDTO{}})
}

// handleGetSimilar returns items semantically similar to ?itemId= using stored
// embeddings + in-process cosine. Empty (not an error) when embeddings are not
// yet populated, so the UI degrades cleanly. Unknown or paywalled item ids also
// return an empty neighbor list with 200 so existence is not oracle-able.
func (h *Handler) handleGetSimilar(w http.ResponseWriter, r *http.Request) {
	var ownerProfile *identitykit.Profile
	if freeLearningPolicy(r.Context(), h.engine) {
		ownerProfile = h.optionalViewer(r)
	} else {
		var ok bool
		ownerProfile, ok = h.ownerProfile(w, r)
		if !ok {
			return
		}
	}
	itemID := canonicalItemID(r.URL.Query().Get("itemId"))
	if !looksLikeItemID(itemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "itemId required")
		return
	}
	topK := defaultSimilarTopK
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			topK = n
		}
	}
	if topK > maxSimilarTopK {
		topK = maxSimilarTopK
	}

	// Same visibility gate as content/AI grounding reads: locked or unknown
	// targets collapse to an empty 200 rather than 404 vs 200.
	if h.aiGrounding != nil {
		item, err := h.aiGrounding.PublicContentItemByID(r.Context(), itemID)
		if err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		if item == nil || !item.Published || item.PublishedAt == nil || item.Archived {
			writeEmptySimilar(w)
			return
		}
		if h.aiItemGate == nil || h.aiItemGate.ItemLockedForProfile(r.Context(), ownerProfile, item) {
			writeEmptySimilar(w)
			return
		}
	}

	store, ok := h.repo.(ContentEmbeddingStore)
	if !ok {
		writeEmptySimilar(w)
		return
	}
	candidates, err := h.embeddedCatalog(r.Context(), store)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	var target *ItemEmbedded
	for i := range candidates {
		if candidates[i].ID == itemID {
			target = &candidates[i]
			break
		}
	}
	if target == nil {
		writeEmptySimilar(w)
		return
	}
	var ranked []scoredItem
	if vs, hasVec := h.repo.(interface {
		ListSimilarByVector(ctx context.Context, queryVec []float64, excludeID string, limit int) ([]scoredItem, bool, error)
	}); hasVec {
		if hits, ok, vecErr := vs.ListSimilarByVector(r.Context(), target.Embedding, itemID, similarGateWindow(topK)*2); vecErr == nil && ok {
			ranked = hits
		}
	}
	if ranked == nil {
		ranked = similarItems(*target, candidates, len(candidates))
	}
	out := h.accessibleSimilar(r.Context(), ownerProfile, ranked, topK)
	httputil.WriteJSON(w, http.StatusOK, similarItemsResponse{Items: out})
}

// similarGateWindow is how many ranked neighbors the first access check
// covers. Each later window is four times the last, so a mostly locked ranking
// still takes only a handful of checks.
func similarGateWindow(topK int) int {
	return max(topK*4, 24)
}

// accessibleSimilar returns the topK best-ranked neighbors this viewer may
// open. Locked neighbors must not use up the limit, so the ranking is gated a
// window at a time until topK are found, never all at once.
func (h *Handler) accessibleSimilar(
	ctx context.Context, p *identitykit.Profile, ranked []scoredItem, topK int,
) []SimilarItemDTO {
	out := make([]SimilarItemDTO, 0, min(topK, len(ranked)))
	for start, window := 0, similarGateWindow(topK); start < len(ranked) && len(out) < topK; start, window = start+window, window*4 {
		batch := ranked[start:min(start+window, len(ranked))]
		items := make([]SimilarItemDTO, len(batch))
		for i, scored := range batch {
			items[i] = SimilarItemDTO{ItemID: scored.item.ID, Title: scored.item.Title, Score: scored.score}
		}
		accessible, ok := h.filterAccessibleSimilar(ctx, p, items)
		if !ok {
			return []SimilarItemDTO{}
		}
		for _, item := range accessible {
			if len(out) == topK {
				break
			}
			out = append(out, item)
		}
	}
	return out
}

// filterAccessibleSimilar keeps the items the viewer may open. ok is false when
// access cannot be decided, which hides every neighbor.
func (h *Handler) filterAccessibleSimilar(
	ctx context.Context, p *identitykit.Profile, items []SimilarItemDTO,
) ([]SimilarItemDTO, bool) {
	if len(items) == 0 {
		return items, true
	}
	if h.aiItemGate == nil || h.aiGrounding == nil {
		return nil, false
	}
	ids := make([]string, len(items))
	for i, item := range items {
		ids[i] = item.ItemID
	}
	kinds, err := h.aiGrounding.PublicItemKindsByIDs(ctx, ids)
	if err != nil {
		slog.WarnContext(ctx, "learning: similar items hidden; access could not be checked", "error", err)
		return nil, false
	}
	locked := h.aiItemGate.ItemsLockedForProfile(ctx, p, kinds)
	out := make([]SimilarItemDTO, 0, len(items))
	for _, item := range items {
		isLocked, known := locked[item.ItemID]
		if known && !isLocked {
			out = append(out, item)
		}
	}
	return out, true
}
