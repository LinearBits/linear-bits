package learning

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// typeAlongStore is implemented by *Repository; optional so test fakes need not stub it.
type typeAlongStore interface {
	ListTypeAlongProgress(ctx context.Context, ownerID string, limit int) ([]TypeAlongProgressDTO, error)
	UpsertTypeAlongProgress(ctx context.Context, ownerID string, items []TypeAlongProgressDTO) ([]TypeAlongProgressDTO, error)
	CompleteCourseIfEligible(ctx context.Context, ownerID, courseID string) (*EnrollmentDTO, bool, error)
}

// existingTypeAlongForSoftLatch is existingProgressForSoftLatch's sibling for
// PUT /api/typealong-progress: only pushedIDs' existing rows when the store
// supports it, instead of the caller's entire meter history.
func existingTypeAlongForSoftLatch(
	ctx context.Context, store typeAlongStore, owner string, pushedIDs []string,
) ([]TypeAlongProgressDTO, error) {
	type byIDsLister interface {
		ListTypeAlongProgressByIDs(ctx context.Context, ownerID string, itemIDs []string) ([]TypeAlongProgressDTO, error)
	}
	if lister, ok := store.(byIDsLister); ok {
		return lister.ListTypeAlongProgressByIDs(ctx, owner, pushedIDs)
	}
	return store.ListTypeAlongProgress(ctx, owner, maxTypeAlongPush)
}

func (h *Handler) typeAlongRepo(w http.ResponseWriter) (typeAlongStore, bool) {
	store, ok := h.repo.(typeAlongStore)
	if !ok {
		httputil.WriteErr(w, http.StatusNotImplemented, "type-along progress unavailable")
		return nil, false
	}
	return store, true
}

func (h *Handler) handleGetTypeAlongProgress(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	store, ok := h.typeAlongRepo(w)
	if !ok {
		return
	}
	limit := getCap(r, maxTypeAlongPush)
	list, err := store.ListTypeAlongProgress(r.Context(), owner, maxTypeAlongPush)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	ids := make([]string, len(list))
	for i := range list {
		ids[i] = list[i].ItemID
	}
	// Checked: a catalog outage folded into "locked" answered an empty 200 the
	// client applied as the account's whole type-along record.
	locked, err := h.itemLockVerdictsChecked(r.Context(), ownerProfile, ids)
	if err != nil {
		h.writeReadErr(w, r, fmt.Errorf("%w: %w", errProblemGateUnavailable, err), http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	accessible := make([]TypeAlongProgressDTO, 0, min(len(list), limit))
	for _, item := range list {
		if !locked[item.ItemID] {
			accessible = append(accessible, item)
			if len(accessible) == limit {
				break
			}
		}
	}
	httputil.WriteJSON(w, http.StatusOK, typeAlongProgressResponse{Progress: accessible})
}

func (h *Handler) handlePutTypeAlongProgress(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	store, ok := h.typeAlongRepo(w)
	if !ok {
		return
	}
	var body struct {
		Progress []TypeAlongProgressDTO `json:"progress"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Progress) > maxTypeAlongPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many rows")
		return
	}
	// Skip empty / oversized persistence keys instead of 400ing the whole sync —
	// one stale aside-/copy- row must not brick the meter for every other item.
	filtered := make([]TypeAlongProgressDTO, 0, len(body.Progress))
	for i := range body.Progress {
		itemID := canonicalizeTypeAlongItemID(body.Progress[i].ItemID)
		if itemID == "" || len(itemID) > maxLearningID || strings.ContainsRune(itemID, 0) {
			continue
		}
		body.Progress[i].ItemID = itemID
		body.Progress[i].BestProgress = clampTypeAlongProgress(body.Progress[i].BestProgress)
		body.Progress[i].Required = false
		body.Progress[i].UpdatedAt = time.Time{}
		filtered = append(filtered, body.Progress[i])
	}
	body.Progress = filtered
	itemIDs := make([]string, len(body.Progress))
	for i, item := range body.Progress {
		itemIDs[i] = item.ItemID
	}
	// A catalog outage is not a paywall: dropping every row as locked read as a
	// 200 the client could not tell from a real save.
	locked, err := h.itemLockVerdictsChecked(r.Context(), ownerProfile, itemIDs)
	if err != nil {
		h.writeReadErr(w, r, fmt.Errorf("%w: %w", errProblemGateUnavailable, err), http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	unlocked := make([]TypeAlongProgressDTO, 0, len(body.Progress))
	for _, item := range body.Progress {
		if !locked[item.ItemID] {
			unlocked = append(unlocked, item)
		}
	}
	body.Progress = unlocked
	// Cosmetic UX meter only (not reward evidence). Soft-latch so a sync cannot
	// jump 0 → 1 in one push; store but do not treat as authoritative mastery.
	pushedTypeAlongIDs := make([]string, len(body.Progress))
	for i, item := range body.Progress {
		pushedTypeAlongIDs[i] = item.ItemID
	}
	existingTypeAlong, err := existingTypeAlongForSoftLatch(r.Context(), store, owner, pushedTypeAlongIDs)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load failed")
		return
	}
	body.Progress = softLatchTypeAlongProgress(body.Progress, typeAlongProgressIndex(existingTypeAlong))
	merged, err := store.UpsertTypeAlongProgress(r.Context(), owner, body.Progress)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	if typeAlongAdvanced(existingTypeAlong, merged) {
		h.recordActivityDay(r.Context(), owner, ActivityTypeAlong)
	}
	httputil.WriteJSON(w, http.StatusOK, typeAlongProgressResponse{Progress: merged})
}
