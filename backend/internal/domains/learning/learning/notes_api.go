package learning

import (
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleGetNotes(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	if r.URL.Query().Get("paged") == "1" {
		cursor, err := decodeCollectionCursor(strings.TrimSpace(r.URL.Query().Get("cursor")))
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		limit := pageLimit(r, 100)
		if _, ok := h.repo.(pagedNoteStore); !ok {
			httputil.WriteErr(w, http.StatusNotImplemented, "paged notes unavailable")
			return
		}
		var (
			list       []NoteDTO
			tombstones []syncTombstone
		)
		reads := []func(Store) error{func(store Store) (err error) {
			list, err = store.(pagedNoteStore).ListNotesPage(r.Context(), owner, cursor, limit+1)
			return err
		}}
		// Delete records ride the first page only; later pages are the same pull.
		if cursor == nil {
			reads = append(reads, func(store Store) (err error) {
				tombstones, err = storedSyncTombstones(r.Context(), store, owner, tombstoneNotes, nil, maxNotesPush)
				return err
			})
		}
		if err := h.readTogether(r.Context(), reads...); err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		nextCursor := ""
		if len(list) > limit {
			last := list[limit-1]
			nextCursor = encodeCollectionCursor(collectionCursor{UpdatedAt: last.UpdatedAt, ItemID: last.ItemID, Variant: last.Kind})
			list = list[:limit]
		}
		resp := map[string]any{"notes": list, "nextCursor": nextCursor}
		if cursor == nil {
			resp["tombstones"] = noteTombstoneDTOs(tombstones)
		}
		httputil.WriteJSON(w, http.StatusOK, resp)
		return
	}
	var (
		list       []NoteDTO
		tombstones []syncTombstone
	)
	if err := h.readTogether(r.Context(),
		func(store Store) (err error) {
			list, err = store.ListNotes(r.Context(), owner, getCap(r, maxNotesPush))
			return err
		},
		func(store Store) (err error) {
			tombstones, err = storedSyncTombstones(r.Context(), store, owner, tombstoneNotes, nil, maxNotesPush)
			return err
		},
	); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"notes": list, "tombstones": noteTombstoneDTOs(tombstones)})
}

func (h *Handler) handlePutNotes(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	var body struct {
		Notes []NoteDTO `json:"notes"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Notes) > maxNotesPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many notes")
		return
	}
	now := time.Now().UTC()
	// One bad row is skipped and reported, not a 400 for the batch: the client
	// pushes its whole map and treats 400 as permanent, so one malformed note
	// stopped every other note on the device from syncing. Only a batch with
	// nothing valid in it is a client error.
	rejected := make([]rejectedRow, 0)
	valid := make([]NoteDTO, 0, len(body.Notes))
	for _, note := range body.Notes {
		if reason := normalizeSyncNote(&note, now); reason != "" {
			rejected = append(rejected, rejectedRow{ItemID: note.ItemID, Variant: note.Kind, Reason: reason})
			continue
		}
		valid = append(valid, note)
	}
	if len(body.Notes) > 0 && len(valid) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, rejected[0].Reason)
		return
	}
	itemIDs := make([]string, len(valid))
	for i, note := range valid {
		itemIDs[i] = note.ItemID
	}
	// A catalog outage is not a paywall: dropping every row as "locked" read as
	// a 200 the client could not tell from a real save.
	locked, err := h.itemLockVerdictsChecked(r.Context(), ownerProfile, itemIDs)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	unlocked := make([]NoteDTO, 0, len(valid))
	for _, note := range valid {
		if note.ItemID == scratchPadItemID || !locked[note.ItemID] {
			unlocked = append(unlocked, note)
			continue
		}
		rejected = append(rejected, rejectedRow{ItemID: note.ItemID, Variant: note.Kind, Reason: "locked"})
	}
	noteKeys := make([]tombstoneKey, len(unlocked))
	for i, note := range unlocked {
		noteKeys[i] = tombstoneKey{note.ItemID, note.Kind}
	}
	// A note deleted at or after this copy's stamp is the deleted note coming
	// back from a device that still held it; the device drops it on the ack.
	tombstones, err := h.rowTombstones(r.Context(), owner, tombstoneNotes, noteKeys)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	superseded := make([]NoteTombstoneDTO, 0)
	live := make([]NoteDTO, 0, len(unlocked))
	for _, note := range unlocked {
		if deletedAt, ok := tombstones.supersedes(note.ItemID, note.Kind, note.UpdatedAt); ok {
			superseded = append(superseded, NoteTombstoneDTO{ItemID: note.ItemID, Kind: note.Kind, DeletedAt: deletedAt})
			continue
		}
		live = append(live, note)
	}
	merged, err := h.repo.UpsertNotes(r.Context(), owner, live)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"notes":      merged,
		"tombstones": superseded,
		// Never stored: malformed, or the item is locked for this learner.
		"rejected": rejected,
	})
}

// normalizeSyncNote trims and validates one pushed note in place and returns
// why it cannot be stored, or "". A stamp past the clock-skew allowance is
// pulled back to now rather than refused.
func normalizeSyncNote(note *NoteDTO, now time.Time) string {
	note.Kind = strings.TrimSpace(note.Kind)
	if note.Kind == "" {
		note.Kind = "note"
	}
	itemID, ok := cleanLearningItemID(note.ItemID)
	note.ItemID = itemID
	if !ok {
		return "invalid itemId"
	}
	if note.Kind != "note" && note.Kind != "edge_cases" {
		return "invalid note kind"
	}
	if len(note.Body) > maxNoteBody {
		return "note too large"
	}
	if strings.ContainsRune(note.Body, 0) {
		return "invalid note body"
	}
	if syncTimeTooFarAhead(note.UpdatedAt, now) {
		note.UpdatedAt = now
	}
	// The whole-collection sync never writes archive state; only the
	// per-note archive route does, so a device that predates it (or echoes
	// a stale flag) cannot clear or set it.
	note.ArchivedAt = nil
	return ""
}

func (h *Handler) handleDeleteNote(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	itemID, valid := requiredLearningItemID(w, r.PathValue("itemId"), "itemId")
	if !valid {
		return
	}
	kind, valid := noteKindFromQuery(w, r)
	if !valid {
		return
	}
	deleted, err := h.repo.DeleteNote(r.Context(), owner, itemID, kind, deleteStamp(r, time.Now().UTC()))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

// noteKindFromQuery reads ?kind=, defaulting to "note". Kind is part of a
// note's key, so an unknown one is a 400 rather than a silent default.
func noteKindFromQuery(w http.ResponseWriter, r *http.Request) (string, bool) {
	kind := strings.TrimSpace(r.URL.Query().Get("kind"))
	if kind == "" {
		kind = "note"
	}
	if kind != "note" && kind != "edge_cases" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid note kind")
		return "", false
	}
	return kind, true
}

func (h *Handler) handleArchiveNote(w http.ResponseWriter, r *http.Request) {
	h.setNoteArchived(w, r, true)
}

func (h *Handler) handleRestoreNote(w http.ResponseWriter, r *http.Request) {
	h.setNoteArchived(w, r, false)
}

// setNoteArchived flips one note's archive flag. Archive only tidies the notes
// library: the body, its stamp, and the note on the problem page are untouched.
// The scratch pad note is not a library row, so it cannot be archived.
func (h *Handler) setNoteArchived(w http.ResponseWriter, r *http.Request, archived bool) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	itemID, valid := requiredLearningItemID(w, r.PathValue("itemId"), "itemId")
	if !valid {
		return
	}
	if itemID == scratchPadItemID {
		httputil.WriteErr(w, http.StatusBadRequest, "the scratch pad note cannot be archived")
		return
	}
	kind, valid := noteKindFromQuery(w, r)
	if !valid {
		return
	}
	store, ok := h.repo.(noteArchiveStore)
	if !ok {
		httputil.WriteErr(w, http.StatusNotImplemented, "note archive unavailable")
		return
	}
	at, found, err := store.UpdateNoteArchived(r.Context(), owner, itemID, kind, archived)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "archive failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		ItemID     string     `json:"itemId"`
		Kind       string     `json:"kind"`
		ArchivedAt *time.Time `json:"archivedAt"`
	}{ItemID: itemID, Kind: kind, ArchivedAt: at})
}

func (h *Handler) handleGetDrafts(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	if r.URL.Query().Get("paged") == "1" {
		cursor, err := decodeCollectionCursor(strings.TrimSpace(r.URL.Query().Get("cursor")))
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		limit := pageLimit(r, 50)
		if _, ok := h.repo.(pagedDraftStore); !ok {
			httputil.WriteErr(w, http.StatusNotImplemented, "paged drafts unavailable")
			return
		}
		var (
			list       []CodeDraftDTO
			tombstones []syncTombstone
		)
		reads := []func(Store) error{func(store Store) (err error) {
			list, err = store.(pagedDraftStore).ListDraftsPage(r.Context(), owner, cursor, limit+1)
			return err
		}}
		// Delete records ride the first page only; later pages are the same pull.
		if cursor == nil {
			reads = append(reads, func(store Store) (err error) {
				tombstones, err = storedSyncTombstones(r.Context(), store, owner, tombstoneDrafts, nil, maxDraftsPush)
				return err
			})
		}
		if err := h.readTogether(r.Context(), reads...); err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
			return
		}
		nextCursor := ""
		if len(list) > limit {
			last := list[limit-1]
			nextCursor = encodeCollectionCursor(collectionCursor{UpdatedAt: last.UpdatedAt, ItemID: last.ItemID, Variant: last.Language})
			list = list[:limit]
		}
		resp := map[string]any{"drafts": list, "nextCursor": nextCursor}
		if cursor == nil {
			resp["tombstones"] = draftTombstoneDTOs(tombstones)
		}
		httputil.WriteJSON(w, http.StatusOK, resp)
		return
	}
	var (
		list       []CodeDraftDTO
		tombstones []syncTombstone
	)
	if err := h.readTogether(r.Context(),
		func(store Store) (err error) {
			list, err = store.ListDrafts(r.Context(), owner, getCap(r, maxDraftsPush))
			return err
		},
		func(store Store) (err error) {
			tombstones, err = storedSyncTombstones(r.Context(), store, owner, tombstoneDrafts, nil, maxDraftsPush)
			return err
		},
	); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"drafts": list, "tombstones": draftTombstoneDTOs(tombstones)})
}

func (h *Handler) handlePutDrafts(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	var body struct {
		Drafts []CodeDraftDTO `json:"drafts"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Drafts) > maxDraftsPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many drafts")
		return
	}
	now := time.Now().UTC()
	// Same partial-success rule as handlePutNotes.
	rejected := make([]rejectedRow, 0)
	valid := make([]CodeDraftDTO, 0, len(body.Drafts))
	for _, draft := range body.Drafts {
		if reason := normalizeSyncDraft(&draft, now); reason != "" {
			rejected = append(rejected, rejectedRow{ItemID: draft.ItemID, Variant: draft.Language, Reason: reason})
			continue
		}
		valid = append(valid, draft)
	}
	if len(body.Drafts) > 0 && len(valid) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, rejected[0].Reason)
		return
	}
	itemIDs := make([]string, len(valid))
	for i, draft := range valid {
		itemIDs[i] = draft.ItemID
	}
	locked, err := h.itemLockVerdictsChecked(r.Context(), ownerProfile, itemIDs)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	unlocked := make([]CodeDraftDTO, 0, len(valid))
	for _, draft := range valid {
		if !locked[draft.ItemID] {
			unlocked = append(unlocked, draft)
			continue
		}
		rejected = append(rejected, rejectedRow{ItemID: draft.ItemID, Variant: draft.Language, Reason: "locked"})
	}
	draftKeys := make([]tombstoneKey, len(unlocked))
	for i, draft := range unlocked {
		draftKeys[i] = tombstoneKey{draft.ItemID, draft.Language}
	}
	tombstones, err := h.rowTombstones(r.Context(), owner, tombstoneDrafts, draftKeys)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	superseded := make([]CodeDraftTombstoneDTO, 0)
	live := make([]CodeDraftDTO, 0, len(unlocked))
	for _, draft := range unlocked {
		if deletedAt, ok := tombstones.supersedes(draft.ItemID, draft.Language, draft.UpdatedAt); ok {
			superseded = append(superseded, CodeDraftTombstoneDTO{ItemID: draft.ItemID, Language: draft.Language, DeletedAt: deletedAt})
			continue
		}
		live = append(live, draft)
	}
	merged, err := h.repo.UpsertDrafts(r.Context(), owner, live)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"drafts": merged, "tombstones": superseded, "rejected": rejected})
}

// normalizeSyncDraft is normalizeSyncNote for code drafts.
func normalizeSyncDraft(draft *CodeDraftDTO, now time.Time) string {
	itemID, ok := cleanLearningItemID(draft.ItemID)
	draft.ItemID = itemID
	if !ok {
		return "invalid itemId"
	}
	language, ok := cleanLearningID(draft.Language)
	draft.Language = language
	if !ok {
		return "invalid language"
	}
	draft.Code = stripNUL(draft.Code)
	if len(draft.Code) > maxDraftCode {
		return "draft too large"
	}
	if syncTimeTooFarAhead(draft.UpdatedAt, now) {
		draft.UpdatedAt = now
	}
	return ""
}

func (h *Handler) handleDeleteDraft(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	itemID, valid := requiredLearningItemID(w, r.PathValue("itemId"), "itemId")
	if !valid {
		return
	}
	language, valid := requiredLearningID(w, r.URL.Query().Get("language"), "language")
	if !valid {
		return
	}
	deleted, err := h.repo.DeleteDraft(r.Context(), owner, itemID, language, deleteStamp(r, time.Now().UTC()))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}
