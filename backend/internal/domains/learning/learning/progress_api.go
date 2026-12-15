package learning

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

var validAttemptKinds = map[string]bool{
	"quiz": true, "reassemble": true, "recall": true, "learning_event": true,
}

// maxAttemptDetailBytes bounds the detail of a quiz, recall or reassemble
// attempt. Only the mistake fields are ever read back, so a detail is
// canonicalized to attemptDetail and anything else is dropped.
const maxAttemptDetailBytes = 4 << 10

type attemptDetail struct {
	Prompt  string `json:"prompt,omitempty"`
	Picked  string `json:"picked,omitempty"`
	Answer  string `json:"answer,omitempty"`
	Source  string `json:"source,omitempty"`
	Version int    `json:"version,omitempty"`
}

func normalizeAttemptDetail(raw json.RawMessage) (json.RawMessage, string) {
	raw = bytes.TrimSpace(raw)
	if len(raw) == 0 || bytes.Equal(raw, []byte("null")) {
		return nil, ""
	}
	if len(raw) > maxAttemptDetailBytes {
		return nil, "attempt detail too large"
	}
	var detail attemptDetail
	if raw[0] != '{' || json.Unmarshal(raw, &detail) != nil {
		return nil, "invalid attempt detail"
	}
	if detail == (attemptDetail{}) {
		return nil, ""
	}
	canonical, err := json.Marshal(detail)
	if err != nil {
		return nil, "invalid attempt detail"
	}
	return canonical, ""
}

func (h *Handler) handleGetProgress(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	limit := getCap(r, maxProgressPush)
	var (
		list []ProblemProgressDTO
		err  error
	)
	cursor, valid := stateCursorParams(w, r)
	if !valid {
		return
	}
	if store, ok := h.repo.(pagedProgressStore); ok && (cursor == nil || cursor.ID != "") {
		list, err = store.ListProgressPage(r.Context(), owner, cursor, limit)
	} else if cursor != nil {
		type progressPageStore interface {
			ListProgressBefore(ctx context.Context, ownerID string, before time.Time, limit int) ([]ProblemProgressDTO, error)
		}
		if store, ok := h.repo.(progressPageStore); ok {
			list, err = store.ListProgressBefore(r.Context(), owner, cursor.At, limit)
		} else {
			list, err = h.repo.ListProgress(r.Context(), owner, limit)
		}
	} else {
		list, err = h.repo.ListProgress(r.Context(), owner, limit)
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
	list, err = h.accessibleProgress(r.Context(), ownerProfile, list)
	if err != nil {
		h.writeReadErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	resp := map[string]any{"problems": list}
	if pageFull {
		resp["nextBefore"] = nextBefore.UTC().Format(time.RFC3339Nano)
		resp["nextBeforeId"] = nextBeforeID
	}
	httputil.WriteJSON(w, http.StatusOK, resp)
}

func (h *Handler) handlePutProgress(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	var body struct {
		Problems []ProblemProgressDTO `json:"problems"`
	}
	var push progressPushRequest
	if !decode(w, r, &push) {
		return
	}
	// Increments (progress_increments.go) ride beside the mirrored counters.
	var increments map[string]progressIncrement
	body.Problems, increments = push.split()
	if len(body.Problems) > maxProgressPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many rows")
		return
	}
	now := time.Now().UTC()
	// Skip memory-house rows instead of 400ing the batch. Their dedicated
	// memory-attempt response owns hydration; stale clients may still mirror-push
	// a namespaced row and must not brick every ordinary progress update.
	//
	// A malformed row is skipped and reported the same way: the client mirrors
	// its whole stats map, so one bad row 400ed every other row forever. A
	// stamp past the clock-skew allowance is pulled back to now.
	filtered := make([]ProblemProgressDTO, 0, len(body.Problems))
	rejected := make([]rejectedRow, 0)
	for i := range body.Problems {
		item := &body.Problems[i]
		problemID, valid := cleanLearningItemID(item.ProblemID)
		if !valid {
			rejected = append(rejected, rejectedRow{ItemID: problemID, Reason: "invalid problemId"})
			continue
		}
		item.ProblemID = problemID
		if isMemoryHouseProblemID(item.ProblemID) {
			continue
		}
		if err := validateProgressCounters(item.ProblemID, item.Attempts, item.Correct, item.Streak, item.BestStreak); err != nil {
			rejected = append(rejected, rejectedRow{ItemID: problemID, Reason: err.Error()})
			continue
		}
		if item.LastAttemptAt != nil && syncTimeTooFarAhead(*item.LastAttemptAt, now) {
			clamped := now
			item.LastAttemptAt = &clamped
		}
		filtered = append(filtered, *item)
	}
	if len(filtered) == 0 && len(rejected) > 0 {
		httputil.WriteErr(w, http.StatusBadRequest, rejected[0].Reason)
		return
	}
	body.Problems = filtered
	progressIDs := make([]string, len(body.Problems))
	for i, item := range body.Problems {
		progressIDs[i] = item.ProblemID
	}
	canSyncDojo := false
	if h.problemGate != nil {
		for _, id := range progressIDs {
			if isDojoProgressID(id) {
				canSyncDojo = h.canSyncDojoProgress(r.Context(), ownerProfile)
				break
			}
		}
	}
	// Drop paywalled rows instead of refusing the batch: the client mirrors its
	// whole stats map on every push, so one retroactively locked problem would
	// 402 learner-state sync forever. Guest import filters the same way.
	if len(progressIDs) > 0 {
		locked := make(map[string]bool, len(progressIDs))
		if h.problemGate == nil {
			// Fail closed on a missed SetProblemGate: no gate means no proof the
			// rows are unlocked, so treat every id as locked.
			for _, id := range progressIDs {
				locked[id] = true
			}
		} else if gated := gatedProgressIDs(progressIDs); len(gated) > 0 {
			// An outage is a 503 the client retries, not a 200 that stored nothing.
			var err error
			if locked, err = h.problemLockVerdicts(r.Context(), ownerProfile, gated); err != nil {
				h.writeReadErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
				return
			}
		}
		unlocked := make([]ProblemProgressDTO, 0, len(body.Problems))
		for _, item := range body.Problems {
			if isDojoProgressID(item.ProblemID) && canSyncDojo {
				unlocked = append(unlocked, item)
				continue
			}
			isLocked, known := locked[item.ProblemID]
			if known && !isLocked {
				unlocked = append(unlocked, item)
			}
		}
		body.Problems = unlocked
	}
	pushedProgressIDs := make([]string, len(body.Problems))
	for i, item := range body.Problems {
		pushedProgressIDs[i] = item.ProblemID
	}
	existingProgress, err := h.existingProgressForSoftLatch(r.Context(), owner, pushedProgressIDs)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load failed")
		return
	}
	stored := progressCounterIndex(existingProgress)
	body.Problems, err = h.capNewDojoRows(r.Context(), owner, body.Problems, stored)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "load failed")
		return
	}
	trusted := softLatchProgressCounters(stripClientProgressTrust(body.Problems), stored)
	merged, applied, err := h.upsertProgressPush(r.Context(), owner, trusted, increments)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	if progressAdvanced(stored, merged) {
		h.recordActivityDay(r.Context(), owner, ActivityAttempt)
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"problems": merged, "rejected": rejected, "applied": applied})
}

func (h *Handler) handlePostAttempts(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	var body struct {
		Attempts []AttemptDTO `json:"attempts"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Attempts) > maxAttemptsBatch {
		httputil.WriteErr(w, http.StatusBadRequest, "too many attempts")
		return
	}
	// A malformed attempt is skipped and reported in "rejected" (it can never
	// succeed, so the client drops it); the client discards a 400 batch
	// wholesale, so one bad event used to take every queued event with it.
	valid := make([]AttemptDTO, 0, len(body.Attempts))
	rejected := make([]rejectedRow, 0)
	for _, a := range body.Attempts {
		if reason := normalizeAttempt(&a); reason != "" {
			rejected = append(rejected, rejectedRow{ItemID: a.ID, Reason: reason})
			continue
		}
		valid = append(valid, a)
	}
	// A batch the server drops in full is a client error however it was malformed.
	// Only the bad-uuid case surfaced (ErrNoValidAttempts from the repository), so
	// a batch of unknown kinds answered 200 and the attempt log silently lost it.
	if len(body.Attempts) > 0 && len(valid) == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "no valid attempts")
		return
	}
	attemptIDs := make([]string, len(valid))
	for i, a := range valid {
		attemptIDs[i] = a.ProblemID
	}
	// Drop paywalled rows instead of refusing the batch: the client discards a
	// rejected batch wholesale, so one retroactively locked id would destroy up
	// to 99 unrelated queued learning events. Same filter as handlePutProgress.
	//
	// The dropped attempt ids are reported back as "locked" (audit item 38): a
	// wholly- or partially-paywalled batch never reached the database, so the
	// client must keep those events queued and retry them once the problem
	// unlocks, instead of reading the 200 as "delivered" and deleting them.
	var lockedIDs []string
	if len(attemptIDs) > 0 {
		locked := make(map[string]bool, len(attemptIDs))
		if h.problemGate == nil {
			// Fail closed on a missed SetProblemGate: no gate means no proof the
			// rows are unlocked, so treat every id as locked.
			for _, id := range attemptIDs {
				locked[id] = true
			}
		} else {
			// An outage is a 503, not every attempt reported as paywalled.
			var err error
			if locked, err = h.problemLockVerdicts(r.Context(), ownerProfile, attemptIDs); err != nil {
				h.writeReadErr(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
				return
			}
		}
		unlocked := make([]AttemptDTO, 0, len(valid))
		for _, a := range valid {
			isLocked, known := locked[a.ProblemID]
			if !known || isLocked {
				lockedIDs = append(lockedIDs, a.ID)
				continue
			}
			unlocked = append(unlocked, a)
		}
		valid = unlocked
		// A wholly paywalled batch is nothing to record, but answering 402 makes
		// the client drop it down an error path — accept the no-op instead.
		if len(valid) == 0 {
			httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "locked": lockedIDs, "rejected": rejected})
			return
		}
	}
	conflicted, err := h.repo.InsertAttempts(r.Context(), owner, valid)
	if err != nil {
		if errors.Is(err, ErrNoValidAttempts) {
			httputil.WriteErr(w, http.StatusBadRequest, "no valid attempt ids")
			return
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	// A conflicting id is permanent, never fleet-wide, and never a reason to
	// reject the rest of the batch: answering 409 made the client discard every
	// queued event it had, not just the one the server refused.
	if len(conflicted) > 0 {
		slog.Warn("learning: attempt ids conflicted with stored attempts",
			"profile", owner, "conflicted", len(conflicted), "batch", len(valid))
	}
	h.publishAttemptsRecorded(owner, valid, conflicted)
	if len(valid) > len(conflicted) {
		h.recordActivityDay(r.Context(), owner, ActivityAttempt)
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"ok": true,
		// Accepted and committed; these ids were not. The client can drop them
		// either way — retrying an id that already exists cannot succeed.
		"conflicted": conflicted,
		// Paywalled and never inserted; the client must keep these queued.
		"locked": lockedIDs,
		// Malformed and never inserted; retrying cannot succeed.
		"rejected": rejected,
	})
}

// normalizeAttempt trims and validates one posted attempt in place and
// returns why it cannot be stored, or "".
func normalizeAttempt(a *AttemptDTO) string {
	a.Kind = strings.TrimSpace(a.Kind)
	id, idOK := cleanLearningID(a.ID)
	a.ID = id
	if !validAttemptKinds[a.Kind] {
		return "invalid attempt kind"
	}
	if !idOK {
		return "invalid attempt id"
	}
	problemID, ok := cleanLearningItemID(a.ProblemID)
	if !ok {
		return "invalid problemId"
	}
	a.ProblemID = problemID
	if _, err := database.ParseUUID(a.ID); err != nil {
		return "attempt id must be a UUID"
	}
	if a.DurationMs != nil && (*a.DurationMs < 0 || *a.DurationMs > maxAttemptDuration) {
		return "durationMs out of range"
	}
	if a.Kind == "learning_event" {
		normalized, err := normalizeLearningEventAttempt(*a)
		if err != nil {
			return err.Error()
		}
		*a = normalized
		return ""
	}
	detail, reason := normalizeAttemptDetail(a.Detail)
	if reason != "" {
		return reason
	}
	a.Detail = detail
	return ""
}

func (h *Handler) handleGetMistakes(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	owner := ownerProfile.ID
	limit := getCap(r, maxMistakesPush)
	var (
		list []AttemptDTO
		err  error
	)
	cursor, valid := stateCursorParams(w, r)
	if !valid {
		return
	}
	if cursor != nil && cursor.ID != "" {
		if _, err := database.ParseUUID(cursor.ID); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid beforeId")
			return
		}
	}
	if store, ok := h.repo.(pagedMistakesStore); ok && (cursor == nil || cursor.ID != "") {
		list, err = store.ListMistakesPage(r.Context(), owner, cursor, limit)
	} else if cursor != nil {
		type mistakesPageStore interface {
			ListMistakesBefore(ctx context.Context, ownerID string, before time.Time, limit int) ([]AttemptDTO, error)
		}
		if store, ok := h.repo.(mistakesPageStore); ok {
			list, err = store.ListMistakesBefore(r.Context(), owner, cursor.At, limit)
		} else {
			list, err = h.repo.ListMistakes(r.Context(), owner, limit)
		}
	} else {
		list, err = h.repo.ListMistakes(r.Context(), owner, limit)
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	pageFull := len(list) == limit && limit > 0
	var nextBefore time.Time
	var nextBeforeID string
	if pageFull {
		nextBefore = list[len(list)-1].CreatedAt
		nextBeforeID = list[len(list)-1].ID
	}
	list, err = h.accessibleAttempts(r.Context(), ownerProfile, list)
	if err != nil {
		h.writeReadErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	resp := map[string]any{"mistakes": list}
	if pageFull {
		resp["nextBefore"] = nextBefore.UTC().Format(time.RFC3339Nano)
		resp["nextBeforeId"] = nextBeforeID
	}
	httputil.WriteJSON(w, http.StatusOK, resp)
}
