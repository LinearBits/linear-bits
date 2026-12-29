package learning

import (
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleGetReads(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	var (
		list       []LessonReadDTO
		tombstones []syncTombstone
	)
	if err := h.readTogether(r.Context(),
		func(store Store) (err error) {
			list, err = store.ListReads(r.Context(), owner, getCap(r, maxReadsPush))
			return err
		},
		func(store Store) (err error) {
			tombstones, err = storedSyncTombstones(r.Context(), store, owner, tombstoneReads, nil, maxReadsPush)
			return err
		},
	); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, lessonReadsResponse{Reads: list, Tombstones: readTombstoneDTOs(tombstones)})
}

func (h *Handler) handlePutReads(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	var body struct {
		Reads []LessonReadDTO `json:"reads"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Reads) > maxReadsPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many rows")
		return
	}
	// Skip empty / unknown / paywalled ids instead of failing the whole sync —
	// one stale localStorage reading must not brick every other read row.
	filtered := make([]LessonReadDTO, 0, len(body.Reads))
	for i := range body.Reads {
		itemID := canonicalItemID(body.Reads[i].ItemID)
		if itemID == "" || len(itemID) > maxLearningID || strings.ContainsRune(itemID, 0) {
			continue
		}
		body.Reads[i].ItemID = itemID
		filtered = append(filtered, body.Reads[i])
	}
	body.Reads = filtered
	if len(body.Reads) == 0 {
		httputil.WriteJSON(w, http.StatusOK, lessonReadsOnlyResponse{Reads: []LessonReadDTO{}})
		return
	}
	ids := make([]string, 0, len(body.Reads))
	seenIDs := make(map[string]struct{}, len(body.Reads))
	for _, read := range body.Reads {
		if _, exists := seenIDs[read.ItemID]; exists {
			continue
		}
		seenIDs[read.ItemID] = struct{}{}
		ids = append(ids, read.ItemID)
	}
	published, err := h.repo.PublishedReadingIDs(r.Context(), ids)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	// Honour the same item paywall the AI grounding path uses when wired — one
	// batched kind lookup + one batched lock check for the whole push instead
	// of two calls per row (a full sync can push thousands of rows).
	locked, err := h.resolveReadLocks(r.Context(), ownerProfile, published)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	kept := make([]LessonReadDTO, 0, len(body.Reads))
	for _, read := range body.Reads {
		if _, ok := published[read.ItemID]; !ok {
			continue
		}
		if readLocked(locked, read.ItemID) {
			continue
		}
		kept = append(kept, read)
	}
	keptIDs := make([]string, len(kept))
	for i, read := range kept {
		keptIDs[i] = read.ItemID
	}
	tombstoneList, err := h.syncTombstones(r.Context(), owner, tombstoneReads, keptIDs, maxReadsPush)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	// The stored read_at is always the server's clock, so the delete is
	// compared with when this device says the lesson was read: a read from
	// before the learner marked it unread is that read coming back.
	tombstones := indexSyncTombstones(tombstoneList)
	superseded := make([]LessonReadTombstoneDTO, 0)
	live := make([]LessonReadDTO, 0, len(kept))
	for _, read := range kept {
		if deletedAt, ok := tombstones.supersedes(read.ItemID, "", read.ReadAt); ok {
			superseded = append(superseded, LessonReadTombstoneDTO{ItemID: read.ItemID, DeletedAt: deletedAt})
			continue
		}
		live = append(live, read)
	}
	body.Reads = live
	stamped := stampLessonReadTimes(body.Reads, time.Now().UTC())
	var (
		merged   []LessonReadDTO
		inserted []insertedLessonRead
	)
	if store, ok := h.repo.(readInsertReporter); ok {
		merged, inserted, err = store.UpsertReadsReportingInserted(r.Context(), owner, stamped)
	} else {
		merged, err = h.repo.UpsertReads(r.Context(), owner, stamped)
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	// Only reads this push stored for the first time are news: the client
	// mirrors its whole read set on every sync.
	h.publishLessonsCompleted(r.Context(), owner, inserted)
	if len(inserted) > 0 {
		h.recordActivityDay(r.Context(), owner, ActivityLessonRead)
	}
	httputil.WriteJSON(w, http.StatusOK, lessonReadsResponse{Reads: merged, Tombstones: superseded})
}

func (h *Handler) handleDeleteRead(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	itemID, valid := requiredLearningItemID(w, r.PathValue("itemId"), "itemId")
	if !valid {
		return
	}
	okDel, err := h.repo.DeleteRead(r.Context(), owner, itemID, deleteStamp(r, time.Now().UTC()))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !okDel {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) handleGetAssessments(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	var list []AssessmentResultDTO
	recall := []string{}
	failure := ""
	if err := h.readTogether(r.Context(),
		func(store Store) (err error) {
			failure = "query failed"
			list, err = store.ListAssessments(r.Context(), owner, getCap(r, maxAssessmentsPush))
			return err
		},
		func(store Store) (err error) {
			failure = "recall progress unavailable"
			if completions, ok := store.(recallCompletionReader); ok {
				recall, err = completions.listCompletedRecallProblemIDs(r.Context(), owner)
			}
			return err
		},
	); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, failure)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, assessmentsResponse{
		Results: publicAssessments(list), CompletedRecallProblemIDs: recall,
	})
}

func (h *Handler) handlePutAssessments(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	var body struct {
		Results []AssessmentResultDTO `json:"results"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Results) > maxAssessmentsPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many rows")
		return
	}
	for i := range body.Results {
		checkpointID, valid := requiredLearningID(w, body.Results[i].CheckpointID, "checkpointId")
		if !valid {
			return
		}
		body.Results[i].CheckpointID = checkpointID
	}
	stripped := withoutNeutralAssessments(stripServerGradingState(body.Results))
	if len(stripped) == 0 {
		httputil.WriteJSON(w, http.StatusOK, assessmentsOnlyResponse{Results: []AssessmentResultDTO{}})
		return
	}
	merged, err := h.repo.UpsertAssessments(r.Context(), owner, stripped)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, assessmentsOnlyResponse{Results: publicAssessments(merged)})
}

func (h *Handler) handleGetActivity(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	list, err := h.repo.ListActivity(r.Context(), owner, getCap(r, maxActivityDays))
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, activityDaysResponse{Days: list})
}

// handlePutActivity stores client-reported heatmap counts. These numbers are
// not attested: the client may send any value up to maxActivityDayCount. Heatmaps
// and analytics may read them; rewards, entitlements, and billing must not.
func (h *Handler) handlePutActivity(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	var body struct {
		Days []ActivityDayDTO `json:"days"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Days) > maxActivityDays {
		httputil.WriteErr(w, http.StatusBadRequest, "too many rows")
		return
	}
	// The client records local calendar days; UTC+ timezones can be a day ahead.
	// A bad day is skipped and reported rather than failing the batch (a fast
	// device clock 400ed every other day's count); only a batch with nothing
	// valid in it is a client error.
	latestLocalDay := time.Now().UTC().AddDate(0, 0, 1).Format(dayLayout)
	valid := make([]ActivityDayDTO, 0, len(body.Days))
	rejected := make([]rejectedRow, 0)
	for _, day := range body.Days {
		day.Date = strings.TrimSpace(day.Date)
		parsed, err := time.Parse(dayLayout, day.Date)
		switch {
		case err != nil || parsed.Format(dayLayout) != day.Date:
			rejected = append(rejected, rejectedRow{ItemID: day.Date, Reason: "invalid activity date"})
			continue
		case day.Date > latestLocalDay:
			rejected = append(rejected, rejectedRow{ItemID: day.Date, Reason: "activity date cannot be in the future"})
			continue
		case day.Count <= 0:
			rejected = append(rejected, rejectedRow{ItemID: day.Date, Reason: "activity count must be positive"})
			continue
		}
		if day.Count > maxActivityDayCount {
			day.Count = maxActivityDayCount
		}
		valid = append(valid, day)
	}
	if len(body.Days) > 0 && len(valid) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, rejected[0].Reason)
		return
	}
	merged, err := h.repo.UpsertActivity(r.Context(), owner, valid)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, activityDaysWriteResponse{Days: merged, Rejected: rejected})
}
