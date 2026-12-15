package learning

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleGetReviews(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	limit := getCap(r, maxReviewsPush)
	var (
		list []ReviewCardDTO
		err  error
	)
	cursor, valid := stateCursorParams(w, r)
	if !valid {
		return
	}
	if store, ok := h.repo.(pagedReviewsStore); ok && (cursor == nil || cursor.ID != "") {
		list, err = store.ListReviewsPage(r.Context(), owner, cursor, limit)
	} else if cursor != nil {
		type reviewsPageStore interface {
			ListReviewsBefore(ctx context.Context, ownerID string, before time.Time, limit int) ([]ReviewCardDTO, error)
		}
		if store, ok := h.repo.(reviewsPageStore); ok {
			list, err = store.ListReviewsBefore(r.Context(), owner, cursor.At, limit)
		} else {
			list, err = h.repo.ListReviews(r.Context(), owner, limit)
		}
	} else {
		list, err = h.repo.ListReviews(r.Context(), owner, limit)
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	pageFull := limit > 0 && len(list) == limit
	var nextBefore time.Time
	var nextBeforeID string
	if pageFull {
		nextBefore = list[len(list)-1].UpdatedAt
		nextBeforeID = list[len(list)-1].ProblemID
	}
	list, err = h.accessibleReviewCards(r.Context(), ownerProfile, list)
	if err != nil {
		h.writeReadErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	resp := map[string]any{"cards": list}
	if pageFull {
		resp["nextBefore"] = nextBefore.UTC().Format(time.RFC3339Nano)
		resp["nextBeforeId"] = nextBeforeID
	}
	httputil.WriteJSON(w, http.StatusOK, resp)
}

func (h *Handler) handlePutReviews(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	// Review sync is included for every signed-in learner. Catalog item access
	// is enforced below so Free continuity never reopens a locked problem.
	owner := ownerProfile.ID
	var body struct {
		Cards []ReviewCardDTO `json:"cards"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Cards) > maxReviewsPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many cards")
		return
	}
	// Skip memory-house cards instead of 400ing the batch — Learn may re-push
	// hydrated memory-house:* schedule rows from the shared review store.
	filtered := make([]ReviewCardDTO, 0, len(body.Cards))
	for i := range body.Cards {
		card := &body.Cards[i]
		problemID, valid := requiredLearningItemID(w, card.ProblemID, "problemId")
		if !valid {
			return
		}
		card.ProblemID = problemID
		if isMemoryHouseProblemID(card.ProblemID) {
			continue
		}
		if err := validateReviewCounters(card.Reps, card.IntervalDays); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		if card.Due.IsZero() {
			httputil.WriteErr(w, http.StatusBadRequest, "due required")
			return
		}
		filtered = append(filtered, *card)
	}
	body.Cards = filtered
	reviewIDs := make([]string, len(body.Cards))
	for i, card := range body.Cards {
		reviewIDs[i] = card.ProblemID
	}
	// Drop paywalled cards instead of refusing the batch: the client pushes the
	// whole deck on every edit, so one retroactively locked card would 402
	// review sync forever. Same filter as handlePutProgress.
	lockedCards := make(map[string]bool)
	var lockedPushed []ReviewCardDTO
	if len(reviewIDs) > 0 {
		if h.problemGate == nil {
			// Fail closed on a missed SetProblemGate: no gate means no proof the
			// rows are unlocked, so treat every id as locked.
			for _, id := range reviewIDs {
				lockedCards[id] = true
			}
		} else {
			// An outage is a 503 the client retries, not a 200 that stored nothing.
			var err error
			if lockedCards, err = h.problemLockVerdicts(r.Context(), ownerProfile, reviewIDs); err != nil {
				h.writeReadErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
				return
			}
		}
		unlocked := make([]ReviewCardDTO, 0, len(body.Cards))
		for _, card := range body.Cards {
			isLocked, known := lockedCards[card.ProblemID]
			if known && !isLocked {
				unlocked = append(unlocked, card)
			} else {
				lockedPushed = append(lockedPushed, card)
			}
		}
		body.Cards = unlocked
	}
	// Scoped to reviewIDs (every id in the push, BEFORE the paywall filter
	// above), not just the still-unlocked body.Cards ids: the locked-card
	// reconciliation below needs a locked id's stored row too, not only the
	// soft-latch index's.
	existing, err := h.existingReviewsForSoftLatch(r.Context(), owner, reviewIDs)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load failed")
		return
	}
	repsIndex := reviewRepsIndex(existing)
	var deferredNew []string
	body.Cards, deferredNew = deferExcessNewReviewCards(
		body.Cards, repsIndex, maxNewReviewCardsPerSync,
	)
	body.Cards = clampSyncReviewReps(body.Cards, repsIndex)
	body.Cards = prepareSyncReviewSchedule(body.Cards, reviewCardIndex(existing), time.Now().UTC())
	merged, err := h.repo.UpsertReviews(r.Context(), owner, body.Cards)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	// The upsert answers with the rows it wrote and the client replaces its deck
	// from that body, so hand back the stored rows for the filtered cards too.
	// A locked card the server never stored (created offline, or locked before
	// its first push) is echoed as pushed; leaving it out erased it locally.
	echoed := make(map[string]bool, len(lockedPushed))
	for _, card := range existing {
		isLocked, known := lockedCards[card.ProblemID]
		if (!known || isLocked) && !echoed[card.ProblemID] {
			echoed[card.ProblemID] = true
			merged = append(merged, card)
		}
	}
	for _, card := range lockedPushed {
		if !echoed[card.ProblemID] {
			echoed[card.ProblemID] = true
			merged = append(merged, card)
		}
	}
	// The echo above keeps the deck intact for this response, but the locked
	// cards were not written: name them so the client keeps its unpushed marker
	// and the next load merges instead of replacing them with the GET (which
	// hides locked problems). Mirrors the memory-cards `rejected` list.
	// New cards held back by the per-sync cap are pending the same way.
	lockedPending := make([]string, 0, len(lockedPushed)+len(deferredNew))
	for _, card := range lockedPushed {
		lockedPending = append(lockedPending, card.ProblemID)
	}
	lockedPending = append(lockedPending, deferredNew...)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"cards": merged, "lockedPending": lockedPending})
}

func (h *Handler) handleGetDueReviews(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if !h.requireReleaseFeature(w, r, featureflags.Memorization) {
		return
	}
	now := time.Now().UTC()
	at := now
	if raw := strings.TrimSpace(r.URL.Query().Get("at")); raw != "" {
		parsed, err := time.Parse(time.RFC3339Nano, raw)
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "at must be an RFC3339 timestamp")
			return
		}
		at = parsed.UTC()
	}
	// Clients may skew a few minutes; far-future `at` would empty the due queue
	// for cards that are actually due, so clamp to a tight window around now.
	const dueAtSkew = 5 * time.Minute
	if at.Before(now.Add(-dueAtSkew)) {
		at = now.Add(-dueAtSkew)
	} else if at.After(now.Add(dueAtSkew)) {
		at = now.Add(dueAtSkew)
	}
	limit := getCap(r, maxReviewsPush)
	list, err := h.accessibleDueReviews(r.Context(), p, at, limit)
	if err != nil {
		h.writeReadErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"cards": list})
}

// accessibleDueReviews returns up to limit due cards the viewer may open, in
// due order. Locked cards at the front of the due order must not hide later
// free cards, so the read widens until the page is full or the deck is
// exhausted.
func (h *Handler) accessibleDueReviews(
	ctx context.Context, p *identitykit.Profile, at time.Time, limit int,
) ([]ReviewCardDTO, error) {
	scan := limit
	if scan < maxReviewsPush {
		scan *= 4
		if scan < 200 {
			scan = 200
		}
	}
	var list []ReviewCardDTO
	for {
		if scan > maxReviewsPush {
			scan = maxReviewsPush
		}
		raw, err := h.repo.ListDueReviews(ctx, p.ID, at, scan)
		if err != nil {
			return nil, err
		}
		list, err = h.accessibleReviewCards(ctx, p, raw)
		if err != nil {
			return nil, err
		}
		if len(list) >= limit || len(raw) < scan || scan >= maxReviewsPush {
			break
		}
		next := scan * 2
		if next <= scan {
			break
		}
		scan = next
	}
	if len(list) > limit {
		list = list[:limit]
	}
	return list, nil
}
