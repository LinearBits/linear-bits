package learning

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	// Rows one PUT may carry across all three sections. The client chunks under
	// this, so a full house (≈380 rooms × 20 attempts × two logs) still syncs.
	maxMemoryRoomStudyPush     = 5000
	maxMemoryRoomStudyReqBytes = 2 << 20
	// Mirrors MAX_ROOM_NOTE in the client's roomNotes.ts and the table's CHECK.
	maxMemoryRoomStudyNoteRunes = 2000
	// The client asks four prompts; the ceiling only stops a hostile array.
	maxMemoryRoomRecallGrades = 16
	maxMemoryRoomDrillRounds  = 100_000
	maxMemoryRoomDrillMs      = 86_400_000

	// Per-profile ceilings. The client keeps the newest 20 rows per room and
	// evicts its least-recently-touched rooms, so the server prunes by the same
	// rule instead of rejecting: a learner must never be told their study state
	// is "full". The GET returns up to these ceilings, so it is never truncated.
	maxMemoryRoomStudyRowsPerItem = 20
	maxMemoryRoomStudyNotes       = 1000
	maxMemoryRoomStudyRecallRows  = 20_000
	maxMemoryRoomStudyDrillRows   = 20_000

	memoryRoomStudyRejectedMaxList = 20
)

const (
	memoryRoomRecallGradeGot      = "got"
	memoryRoomRecallGradeMissed   = "missed"
	memoryRoomStudyDrillKindDots  = "dots"
	memoryRoomStudyDrillKindPairs = "pairs"
	memoryRoomStudyDrillKindBlitz = "blitz"
)

// MemoryRoomStudyNoteDTO is the learner's own sentence for one room. A cleared
// note travels as a tombstone (`deleted`, empty body) carrying the clear time
// in updatedAt, so last-write-wins can order it against an edit made elsewhere.
type MemoryRoomStudyNoteDTO struct {
	ItemID    string    `json:"itemId"`
	Body      string    `json:"body"`
	UpdatedAt time.Time `json:"updatedAt"`
	Deleted   bool      `json:"deleted,omitempty"`
}

// MemoryRoomRecallAttemptDTO is one rebuilt-from-memory attempt. `at` is the
// client's session start in epoch millis and is the row's identity: a session
// amends its own record as each prompt is graded.
type MemoryRoomRecallAttemptDTO struct {
	ItemID    string    `json:"itemId"`
	At        int64     `json:"at"`
	Grades    []*string `json:"grades"`
	UpdatedAt time.Time `json:"updatedAt"`
	Deleted   bool      `json:"deleted,omitempty"`
}

// MemoryRoomDrillScoreDTO is one drill result. Immutable once written, so it
// needs no merge clock: (itemId, kind, at) is the whole identity.
type MemoryRoomDrillScoreDTO struct {
	ItemID string   `json:"itemId"`
	At     int64    `json:"at"`
	Kind   string   `json:"kind"`
	Score  float64  `json:"score"`
	Rounds int      `json:"rounds"`
	Ms     *float64 `json:"ms,omitempty"`
}

type MemoryRoomStudyDTO struct {
	Notes  []MemoryRoomStudyNoteDTO     `json:"notes"`
	Recall []MemoryRoomRecallAttemptDTO `json:"recall"`
	Drills []MemoryRoomDrillScoreDTO    `json:"drills"`
}

func (s MemoryRoomStudyDTO) rows() int {
	return len(s.Notes) + len(s.Recall) + len(s.Drills)
}

// MemoryRoomStudyStore is the owner-scoped persistence surface for memory-room
// study state. Kept apart from the legacy learner Store interface so narrow
// test doubles do not have to widen.
type MemoryRoomStudyStore interface {
	ListMemoryRoomStudy(ctx context.Context, ownerID string) (MemoryRoomStudyDTO, error)
	UpsertMemoryRoomStudy(ctx context.Context, ownerID string, study MemoryRoomStudyDTO) error
}

// Release policy: both routes close with `memory_rooms`, for the reason the
// choice routes do (see registerMemoryRoomChoiceRoutes) — this is state ABOUT
// the rooms, read by no surface outside them, and the client loses nothing
// while it is refused: a failed pull keeps the local copy and a 503 push is
// retryable, so unpushed work lands when the flag comes back.
//
// There is deliberately no per-item entitlement filter here, unlike PUT
// /api/notes. Nothing on this surface serves room content — it stores only what
// the learner wrote or scored — so it cannot be used to read past the
// problem_scenes paywall. Dropping rows for rooms that are locked today would
// instead destroy work: the push would be acknowledged, and the next hydrate
// would replace the device's copy with a server set that no longer had them. A
// learner whose plan lapsed keeps the study history they legitimately made.
func (h *Handler) registerMemoryRoomStudyRoutes(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Access(httproute.User), httproute.Entitlement(entitlementkit.FlagPersonalization))
	saved.HandleFunc("GET /api/learning/memory-room-study", h.learnGated(h.handleGetMemoryRoomStudy))
	saved.HandleFunc("PUT /api/learning/memory-room-study", h.learnGated(h.handlePutMemoryRoomStudy))
}

func (h *Handler) memoryRoomStudyStore(w http.ResponseWriter) (MemoryRoomStudyStore, bool) {
	return storeOrUnavailable[MemoryRoomStudyStore](h, w, "memory room study unavailable")
}

func (h *Handler) handleGetMemoryRoomStudy(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.MemoryRooms) {
		return
	}
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.memoryRoomStudyStore(w)
	if !ok {
		return
	}
	study, err := store.ListMemoryRoomStudy(r.Context(), owner)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	// Always arrays: the client treats a missing section as a dropped read.
	if study.Notes == nil {
		study.Notes = []MemoryRoomStudyNoteDTO{}
	}
	if study.Recall == nil {
		study.Recall = []MemoryRoomRecallAttemptDTO{}
	}
	if study.Drills == nil {
		study.Drills = []MemoryRoomDrillScoreDTO{}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, study)
}

func (h *Handler) handlePutMemoryRoomStudy(w http.ResponseWriter, r *http.Request) {
	// First statement on purpose: the refusal has to land before any row does.
	if !h.requireReleaseFeature(w, r, featureflags.MemoryRooms) {
		return
	}
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.memoryRoomStudyStore(w)
	if !ok {
		return
	}
	var body MemoryRoomStudyDTO
	if !decodeMemoryRoomStudy(w, r, &body) {
		return
	}
	if body.rows() > maxMemoryRoomStudyPush {
		httputil.WriteErr(w, http.StatusBadRequest, "too many rows")
		return
	}
	// Partial success, for the reason the choices endpoint does it: the client
	// pushes whatever is unacknowledged, so all-or-nothing would let one bad row
	// block every other row from ever syncing.
	accepted, rejected := normalizeMemoryRoomStudy(body, time.Now().UTC())
	applied := map[string]int{
		"notes": len(accepted.Notes), "recall": len(accepted.Recall), "drills": len(accepted.Drills),
	}
	if accepted.rows() == 0 {
		// Nothing valid in a non-empty push is the client's bug, not a sync that
		// happened. An empty push is a no-op: converge pushes can be empty.
		if len(rejected) > 0 {
			httputil.WriteJSON(w, http.StatusBadRequest, memoryRoomStudyRejectedResponse{
				Error: "no valid rows", Rejected: rejected,
			})
			return
		}
		httputil.WriteJSON(w, http.StatusOK, memoryRoomStudyWriteResponse{Applied: applied, Rejected: rejected})
		return
	}
	if err := store.UpsertMemoryRoomStudy(r.Context(), owner, accepted); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "save failed")
		return
	}
	if len(accepted.Recall) > 0 || len(accepted.Drills) > 0 {
		h.recordActivityDay(r.Context(), owner, ActivityMemoryRoom)
	}
	httputil.WriteJSON(w, http.StatusOK, memoryRoomStudyWriteResponse{Applied: applied, Rejected: rejected})
}

func decodeMemoryRoomStudy(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxMemoryRoomStudyReqBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil {
		writeDecodeError(w, err)
		return false
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		writeDecodeError(w, err)
		return false
	}
	return true
}

type memoryRoomStudyRejection struct {
	Section string `json:"section"`
	ItemID  string `json:"itemId"`
	Reason  string `json:"reason"`
}

// normalizeMemoryRoomStudy validates every row and collapses duplicate keys to
// one row each — a single statement cannot upsert the same key twice. For the
// two mutable sections the newest write wins, matching what two sequential
// pushes would have produced.
func normalizeMemoryRoomStudy(
	body MemoryRoomStudyDTO, now time.Time,
) (MemoryRoomStudyDTO, []memoryRoomStudyRejection) {
	rejected := []memoryRoomStudyRejection{}
	reject := func(section, itemID, reason string) {
		// Bounded and truncated: this echoes caller input back in the response.
		if len(rejected) >= memoryRoomStudyRejectedMaxList {
			return
		}
		if utf8.RuneCountInString(itemID) > maxLearningID {
			itemID = string([]rune(itemID)[:maxLearningID])
		}
		rejected = append(rejected, memoryRoomStudyRejection{Section: section, ItemID: itemID, Reason: reason})
	}
	out := MemoryRoomStudyDTO{
		Notes:  make([]MemoryRoomStudyNoteDTO, 0, len(body.Notes)),
		Recall: make([]MemoryRoomRecallAttemptDTO, 0, len(body.Recall)),
		Drills: make([]MemoryRoomDrillScoreDTO, 0, len(body.Drills)),
	}
	nowMs := now.Add(maxSyncClockSkew).UnixMilli()

	noteAt := map[string]int{}
	for _, note := range body.Notes {
		itemID, err := normalizeMemoryRoomStudyItemID(note.ItemID)
		if err == nil {
			err = normalizeMemoryRoomStudyNote(&note, now)
		}
		if err != nil {
			reject("notes", note.ItemID, err.Error())
			continue
		}
		note.ItemID = itemID
		if index, seen := noteAt[itemID]; seen {
			if note.UpdatedAt.After(out.Notes[index].UpdatedAt) {
				out.Notes[index] = note
			}
			continue
		}
		noteAt[itemID] = len(out.Notes)
		out.Notes = append(out.Notes, note)
	}

	type recallKey struct {
		itemID string
		at     int64
	}
	recallAt := map[recallKey]int{}
	for _, attempt := range body.Recall {
		itemID, err := normalizeMemoryRoomStudyItemID(attempt.ItemID)
		if err == nil {
			err = normalizeMemoryRoomRecallAttempt(&attempt, now, nowMs)
		}
		if err != nil {
			reject("recall", attempt.ItemID, err.Error())
			continue
		}
		attempt.ItemID = itemID
		key := recallKey{itemID, attempt.At}
		if index, seen := recallAt[key]; seen {
			if attempt.UpdatedAt.After(out.Recall[index].UpdatedAt) {
				out.Recall[index] = attempt
			}
			continue
		}
		recallAt[key] = len(out.Recall)
		out.Recall = append(out.Recall, attempt)
	}

	type drillKey struct {
		itemID, kind string
		at           int64
	}
	drillSeen := map[drillKey]bool{}
	for _, score := range body.Drills {
		itemID, err := normalizeMemoryRoomStudyItemID(score.ItemID)
		if err == nil {
			err = validateMemoryRoomDrillScore(score, nowMs)
		}
		if err != nil {
			reject("drills", score.ItemID, err.Error())
			continue
		}
		score.ItemID = itemID
		key := drillKey{itemID, score.Kind, score.At}
		if drillSeen[key] {
			continue
		}
		drillSeen[key] = true
		out.Drills = append(out.Drills, score)
	}
	return out, rejected
}

func normalizeMemoryRoomStudyItemID(raw string) (string, error) {
	if strings.ContainsRune(raw, 0) {
		return "", errors.New("itemId must not contain NUL")
	}
	id := strings.TrimSpace(raw)
	if n := utf8.RuneCountInString(id); n < 1 || n > maxLearningID {
		return "", errors.New("itemId must contain 1 to 200 characters")
	}
	return canonicalItemID(id), nil
}

func normalizeMemoryRoomStudyNote(note *MemoryRoomStudyNoteDTO, now time.Time) error {
	if err := validateMemoryCardTime(note.UpdatedAt, now); err != nil {
		return errors.New("updatedAt " + err.Error())
	}
	note.UpdatedAt = note.UpdatedAt.UTC()
	if note.Deleted {
		// A tombstone carries no words, whatever the client sent alongside it.
		note.Body = ""
		return nil
	}
	if strings.ContainsRune(note.Body, 0) {
		return errors.New("body must not contain NUL")
	}
	if !utf8.ValidString(note.Body) {
		return errors.New("body must be valid UTF-8")
	}
	if strings.TrimSpace(note.Body) == "" {
		return errors.New("body is empty; send a tombstone to clear a note")
	}
	if utf8.RuneCountInString(note.Body) > maxMemoryRoomStudyNoteRunes {
		return errors.New("body is too long")
	}
	return nil
}

func normalizeMemoryRoomRecallAttempt(
	attempt *MemoryRoomRecallAttemptDTO, now time.Time, nowMs int64,
) error {
	if attempt.At <= 0 || attempt.At > nowMs {
		return errors.New("at must be a past epoch-millisecond time")
	}
	if err := validateMemoryCardTime(attempt.UpdatedAt, now); err != nil {
		return errors.New("updatedAt " + err.Error())
	}
	attempt.UpdatedAt = attempt.UpdatedAt.UTC()
	if attempt.Deleted {
		attempt.Grades = []*string{}
		return nil
	}
	if len(attempt.Grades) > maxMemoryRoomRecallGrades {
		return errors.New("too many grades")
	}
	if attempt.Grades == nil {
		attempt.Grades = []*string{}
	}
	for _, grade := range attempt.Grades {
		if grade == nil {
			continue
		}
		if *grade != memoryRoomRecallGradeGot && *grade != memoryRoomRecallGradeMissed {
			return errors.New("grades must be got, missed or null")
		}
	}
	return nil
}

func validateMemoryRoomDrillScore(score MemoryRoomDrillScoreDTO, nowMs int64) error {
	if score.At <= 0 || score.At > nowMs {
		return errors.New("at must be a past epoch-millisecond time")
	}
	switch score.Kind {
	case memoryRoomStudyDrillKindDots, memoryRoomStudyDrillKindPairs, memoryRoomStudyDrillKindBlitz:
	default:
		return errors.New("kind must be dots, pairs or blitz")
	}
	if !finiteInRange(score.Score, 0, 1) {
		return errors.New("score must be between 0 and 1")
	}
	if score.Rounds < 0 || score.Rounds > maxMemoryRoomDrillRounds {
		return errors.New("rounds is out of range")
	}
	if score.Ms != nil && !finiteInRange(*score.Ms, 0, maxMemoryRoomDrillMs) {
		return errors.New("ms is out of range")
	}
	return nil
}
