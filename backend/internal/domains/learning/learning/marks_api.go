package learning

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

func normalizeProblemTagRows(items []ProblemTagDTO) ([]ProblemTagDTO, error) {
	if len(items) > maxProblemTagItems {
		return nil, errors.New("too many tagged items")
	}
	out := make([]ProblemTagDTO, 0, len(items))
	seenItems := make(map[string]struct{}, len(items))
	// Retired twins resolve onto their canonical item; a set naming both ids of
	// a pair holds one entry carrying the union of their tags.
	slotByCanonical := make(map[string]int, len(items))
	for _, item := range items {
		itemID := strings.TrimSpace(item.ItemID)
		if itemID == "" || len(itemID) > maxLearningID || strings.ContainsRune(itemID, 0) {
			return nil, errors.New("invalid itemId")
		}
		if _, exists := seenItems[itemID]; exists {
			return nil, errors.New("duplicate itemId")
		}
		seenItems[itemID] = struct{}{}
		itemID = canonicalItemID(itemID)
		if len(item.Tags) == 0 || len(item.Tags) > maxTagsPerItem {
			return nil, errors.New("invalid tags")
		}
		tags := make([]string, 0, len(item.Tags))
		seenTags := make(map[string]struct{}, len(item.Tags))
		for _, raw := range item.Tags {
			if strings.ContainsRune(raw, 0) {
				return nil, errors.New("invalid tag")
			}
			tag := strings.ToLower(strings.Join(strings.Fields(strings.TrimLeft(raw, "#")), " "))
			// Characters, not bytes: the editor counts characters, so a 19-letter
			// Arabic tag (36 bytes) was accepted there and 400ed here, and the
			// set-delta queue resent it forever, wedging tag sync for the device.
			if tag == "" || utf8.RuneCountInString(tag) > maxProblemTagLength {
				return nil, errors.New("invalid tag")
			}
			if _, exists := seenTags[tag]; exists {
				continue
			}
			seenTags[tag] = struct{}{}
			tags = append(tags, tag)
		}
		if len(tags) == 0 {
			return nil, errors.New("invalid tags")
		}
		if slot, merged := slotByCanonical[itemID]; merged {
			out[slot].Tags = unionTags(out[slot].Tags, tags, maxTagsPerItem)
			continue
		}
		slotByCanonical[itemID] = len(out)
		out = append(out, ProblemTagDTO{ItemID: itemID, Tags: tags})
	}
	return out, nil
}

// unionTags appends the tags of extra missing from base, up to limit.
func unionTags(base, extra []string, limit int) []string {
	have := make(map[string]struct{}, len(base))
	for _, tag := range base {
		have[tag] = struct{}{}
	}
	for _, tag := range extra {
		if len(base) >= limit {
			break
		}
		if _, ok := have[tag]; ok {
			continue
		}
		have[tag] = struct{}{}
		base = append(base, tag)
	}
	return base
}

func (h *Handler) handleGetBookmarks(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	list, err := h.repo.ListBookmarks(r.Context(), owner, replaceSetCap(r, maxBookmarks))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, itemIDsResponse{ItemIDs: list})
}

// handlePutBookmarksRetired answers the retired full-list PUT /api/bookmarks.
// Replacing the whole stored set with one device's list deleted every bookmark
// another device saved in between; PATCH /api/bookmarks sends the change.
func (h *Handler) handlePutBookmarksRetired(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.ownerProfile(w, r); !ok {
		return
	}
	httputil.WriteErr(w, http.StatusGone, "PUT /api/bookmarks is retired; send PATCH /api/bookmarks with the change")
}

// mergeKeepingLockedRows builds a full-set replacement: the pushed rows the
// learner may still write, plus every stored row whose item is now locked (a
// downgrade must not erase them). Locked rows are kept first when sizing, so the
// result never exceeds maxRows: an over-cap set was stored whole but read back
// truncated, and the client's next full-set PUT then deleted the tail.
func mergeKeepingLockedRows[T any](
	pushed, existing []T,
	key func(T) string,
	locked map[string]bool,
	maxRows int,
) []T {
	seen := make(map[string]struct{}, len(pushed)+len(existing))
	var kept []T
	for _, row := range existing {
		id := key(row)
		if !locked[id] {
			continue
		}
		if _, ok := seen[id]; !ok {
			kept = append(kept, row)
			seen[id] = struct{}{}
		}
	}
	out := make([]T, 0, len(pushed)+len(kept))
	for _, row := range pushed {
		id := key(row)
		if locked[id] || len(out)+len(kept) >= maxRows {
			continue
		}
		if _, ok := seen[id]; !ok {
			out = append(out, row)
			seen[id] = struct{}{}
		}
	}
	return append(out, kept...)
}

func (h *Handler) handleGetProblemTags(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	items, err := h.repo.ListProblemTags(r.Context(), owner, replaceSetCap(r, maxProblemTagItems))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, problemTagsResponse{Items: items})
}

func (h *Handler) handlePutProblemTags(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	var body struct {
		Items []ProblemTagDTO `json:"items"`
	}
	if !decode(w, r, &body) {
		return
	}
	items, err := normalizeProblemTagRows(body.Items)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	items, err = h.repo.ReplaceProblemTags(r.Context(), owner, func(existing []ProblemTagDTO) ([]ProblemTagDTO, error) {
		allIDs := make([]string, 0, len(items)+len(existing))
		for _, item := range items {
			allIDs = append(allIDs, item.ItemID)
		}
		for _, item := range existing {
			allIDs = append(allIDs, item.ItemID)
		}
		locked, err := h.markLockVerdictsChecked(r.Context(), ownerProfile, allIDs)
		if err != nil {
			return nil, fmt.Errorf("%w: %w", errProblemGateUnavailable, err)
		}
		return mergeKeepingLockedRows(items, existing,
			func(item ProblemTagDTO) string { return item.ItemID }, locked, maxProblemTagItems), nil
	})
	if err != nil {
		h.writeReadErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, problemTagsResponse{Items: items})
}
