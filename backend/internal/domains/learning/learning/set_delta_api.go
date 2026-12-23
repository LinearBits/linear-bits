package learning

import (
	"context"
	"errors"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Bookmarks and problem tags are small sets a learner edits from several
// devices. PUT replaces the whole set with whatever the sending tab last saw,
// so a stale tab deleted everything saved elsewhere since. PATCH carries only
// what the learner changed and applies it to the stored set; an un-save still
// propagates because the removal is explicit. PUT stays for older clients.

// errLearnerSetFull reports an add that would grow a set past its cap.
var errLearnerSetFull = errors.New("learner set is full")

type learnerSetDeltaStore interface {
	// ApplyBookmarkDelta removes then adds against the owner's stored set and
	// returns the resulting set. Adding a saved id or removing a missing one
	// is a no-op.
	ApplyBookmarkDelta(ctx context.Context, ownerID string, add, remove []string) ([]string, error)
	// ApplyProblemTagDelta removes then adds individual tags per item against
	// the owner's stored rows and returns the resulting rows.
	ApplyProblemTagDelta(ctx context.Context, ownerID string, add, remove []ProblemTagDTO) ([]ProblemTagDTO, error)
}

func (h *Handler) learnerSetDeltaStore(w http.ResponseWriter) (learnerSetDeltaStore, bool) {
	return storeOrUnavailable[learnerSetDeltaStore](h, w, "learner set updates unavailable")
}

func (h *Handler) handlePatchBookmarks(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	var body struct {
		Add    []string `json:"add"`
		Remove []string `json:"remove"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Add)+len(body.Remove) > maxBookmarks {
		httputil.WriteErr(w, http.StatusBadRequest, "too many bookmarks")
		return
	}
	seen := make(map[string]struct{}, len(body.Add)+len(body.Remove))
	// A retired twin and its canonical item are one bookmark: the first of the
	// two named wins and the other is dropped rather than refused.
	seenCanonical := make(map[string]struct{}, len(body.Add)+len(body.Remove))
	normalize := func(raw []string) ([]string, bool) {
		out := make([]string, 0, len(raw))
		for _, value := range raw {
			itemID, valid := requiredLearningID(w, value, "itemId")
			if !valid {
				return nil, false
			}
			if _, dup := seen[itemID]; dup {
				httputil.WriteErr(w, http.StatusBadRequest, "duplicate itemId")
				return nil, false
			}
			seen[itemID] = struct{}{}
			itemID = canonicalItemID(itemID)
			if _, dup := seenCanonical[itemID]; dup {
				continue
			}
			seenCanonical[itemID] = struct{}{}
			out = append(out, itemID)
		}
		return out, true
	}
	add, valid := normalize(body.Add)
	if !valid {
		return
	}
	remove, valid := normalize(body.Remove)
	if !valid {
		return
	}
	store, ok := h.learnerSetDeltaStore(w)
	if !ok {
		return
	}
	// Same rule as the full-set PUT: a locked item can be neither newly saved
	// nor erased, so a downgrade leaves existing bookmarks in place.
	locked, err := h.markLockVerdictsChecked(r.Context(), ownerProfile, append(append([]string(nil), add...), remove...))
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	unlocked := func(ids []string) []string {
		out := make([]string, 0, len(ids))
		for _, id := range ids {
			if !locked[id] {
				out = append(out, id)
			}
		}
		return out
	}
	list, err := store.ApplyBookmarkDelta(r.Context(), ownerProfile.ID, unlocked(add), unlocked(remove))
	if errors.Is(err, errLearnerSetFull) {
		httputil.WriteErr(w, http.StatusBadRequest, "too many bookmarks")
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	if list == nil {
		list = []string{}
	}
	httputil.WriteJSON(w, http.StatusOK, itemIDsResponse{ItemIDs: list})
}

func (h *Handler) handlePatchProblemTags(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	var body struct {
		Add    []ProblemTagDTO `json:"add"`
		Remove []ProblemTagDTO `json:"remove"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Add)+len(body.Remove) > maxProblemTagItems {
		httputil.WriteErr(w, http.StatusBadRequest, "too many tagged items")
		return
	}
	add, err := normalizeProblemTagRows(body.Add)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	remove, err := normalizeProblemTagRows(body.Remove)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	adding := make(map[string]map[string]struct{}, len(add))
	ids := make([]string, 0, len(add)+len(remove))
	for _, row := range add {
		tags := make(map[string]struct{}, len(row.Tags))
		for _, tag := range row.Tags {
			tags[tag] = struct{}{}
		}
		adding[row.ItemID] = tags
		ids = append(ids, row.ItemID)
	}
	for _, row := range remove {
		for _, tag := range row.Tags {
			if _, both := adding[row.ItemID][tag]; both {
				httputil.WriteErr(w, http.StatusBadRequest, "tag in both add and remove")
				return
			}
		}
		ids = append(ids, row.ItemID)
	}
	store, ok := h.learnerSetDeltaStore(w)
	if !ok {
		return
	}
	locked, err := h.markLockVerdictsChecked(r.Context(), ownerProfile, ids)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	unlocked := func(rows []ProblemTagDTO) []ProblemTagDTO {
		out := make([]ProblemTagDTO, 0, len(rows))
		for _, row := range rows {
			if !locked[row.ItemID] {
				out = append(out, row)
			}
		}
		return out
	}
	items, err := store.ApplyProblemTagDelta(r.Context(), ownerProfile.ID, unlocked(add), unlocked(remove))
	if errors.Is(err, errLearnerSetFull) {
		httputil.WriteErr(w, http.StatusBadRequest, "too many tagged items")
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	if items == nil {
		items = []ProblemTagDTO{}
	}
	httputil.WriteJSON(w, http.StatusOK, problemTagsResponse{Items: items})
}

// applyProblemTagDelta returns one item's tags after a delta: removals first,
// then additions appended in the order sent. An addition that would pass the
// per-item cap is dropped rather than failing the request — two devices can
// each be under the cap and over it together, and the response tells the
// sender what was kept.
func applyProblemTagDelta(current, add, remove []string) []string {
	drop := make(map[string]struct{}, len(remove))
	for _, tag := range remove {
		drop[tag] = struct{}{}
	}
	next := make([]string, 0, len(current)+len(add))
	have := make(map[string]struct{}, len(current)+len(add))
	for _, tag := range current {
		if _, removed := drop[tag]; removed {
			continue
		}
		if _, dup := have[tag]; dup {
			continue
		}
		have[tag] = struct{}{}
		next = append(next, tag)
	}
	for _, tag := range add {
		if len(next) >= maxTagsPerItem {
			break
		}
		if _, dup := have[tag]; dup {
			continue
		}
		have[tag] = struct{}{}
		next = append(next, tag)
	}
	return next
}

func sameTagList(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}
