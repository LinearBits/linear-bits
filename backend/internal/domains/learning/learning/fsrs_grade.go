package learning

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/httputil"
	fsrs "github.com/open-spaced-repetition/go-fsrs/v4"
)

type fsrsGradeBody struct {
	ProblemID    string          `json:"problemId"`
	Rating       int             `json:"rating"` // 1–4 FSRS rating
	Due          string          `json:"due"`
	IntervalDays int             `json:"intervalDays"`
	Reps         int             `json:"reps"`
	Fsrs         json.RawMessage `json:"fsrs"`
	RatedAt      string          `json:"ratedAt"`
}

type reviewGradeEvidence struct {
	Rating       int
	RatedAt      time.Time
	Due          time.Time
	IntervalDays int
	Reps         int
	Fsrs         json.RawMessage
	RecordedAt   time.Time
}

type reviewGradeEvidenceStore interface {
	LatestReviewGradeEvidence(context.Context, string, string) (*reviewGradeEvidence, error)
}

var (
	ErrReviewGradeConflict = errors.New("grade replay conflicts with stored evidence")
	ErrReviewGradeNotDue   = errors.New("review is not due")
	ErrReviewGradeItem     = errors.New("problem is not reviewable")
	// ErrReviewFirstGradeCap: today's new-card grades are spent (see
	// maxFirstReviewGradesPerDay). The card stays saved through review sync.
	ErrReviewFirstGradeCap = errors.New("daily limit for new review cards reached")
)

type clientReviewSchedule struct {
	Due          time.Time
	IntervalDays int
	Reps         int
	Fsrs         json.RawMessage
}

type reviewGradeCommand struct {
	ProblemID string
	Rating    int
	Reps      int
	RatedAt   time.Time
	Now       time.Time
	// Client is the card ts-fsrs already scheduled for this grade.
	Client *clientReviewSchedule
	// First marks the grade that starts the card's grade history.
	First bool
}

type reviewGradeAtomicStore interface {
	ApplyReviewGrade(context.Context, string, reviewGradeCommand) (ReviewCardDTO, *AttemptDTO, error)
}

const reviewGradeClockSkew = 5 * time.Minute

func boundedReviewGradeRatedAt(
	ratedAt time.Time,
	now time.Time,
	evidence *reviewGradeEvidence,
) time.Time {
	now = now.UTC()
	if ratedAt.IsZero() {
		return now
	}
	ratedAt = ratedAt.UTC()
	if evidence != nil && !evidence.RatedAt.IsZero() && ratedAt.Equal(evidence.RatedAt) {
		return ratedAt
	}
	earliest := now.Add(-reviewGradeClockSkew)
	if evidence != nil && evidence.RecordedAt.After(earliest) {
		earliest = evidence.RecordedAt.UTC()
	}
	if ratedAt.Before(earliest) || ratedAt.After(now.Add(reviewGradeClockSkew)) {
		return now
	}
	return ratedAt
}

func scheduledReviewGrade(
	previous *ReviewCardDTO,
	problemID string,
	rating int,
	now time.Time,
) (ReviewCardDTO, error) {
	card := fsrs.NewCard(now)
	if previous != nil {
		if stored, err := decodeMemoryFSRSCard(previous.Fsrs); err == nil &&
			(stored.LastReview.IsZero() || !stored.LastReview.After(now)) {
			card = stored
		}
		card.Due = previous.Due.UTC()
		card.ScheduledDays = uint64(previous.IntervalDays)
		card.Reps = uint64(previous.Reps)
	}
	info, err := fsrs.NewFSRS(fsrs.DefaultParam()).Next(card, now, fsrs.Rating(rating))
	if err != nil {
		return ReviewCardDTO{}, err
	}
	return memoryReviewFromFSRS(ReviewCardDTO{ProblemID: problemID}, info.Card, now)
}

// adoptClientReviewSchedule keeps the card the client already scheduled when
// its reps are the reps this grade assigns and it is due no earlier than the
// server's own FSRS schedule. An earlier client due is never adopted: it would
// make the card due again sooner than the server schedules, and each early
// due is another gradable review rep.
func adoptClientReviewSchedule(card ReviewCardDTO, client *clientReviewSchedule) ReviewCardDTO {
	if client == nil || client.Reps != card.Reps || client.Due.IsZero() || len(client.Fsrs) == 0 {
		return card
	}
	if client.Due.Before(card.Due) || (card.IntervalDays > 0 && client.IntervalDays <= 0) {
		return card
	}
	if _, err := decodeMemoryFSRSCard(client.Fsrs); err != nil {
		return card
	}
	if err := validateReviewCounters(client.Reps, client.IntervalDays); err != nil {
		return card
	}
	card.Due = client.Due.UTC()
	card.IntervalDays = client.IntervalDays
	card.Fsrs = append(json.RawMessage(nil), client.Fsrs...)
	return card
}

func reviewForProblem(cards []ReviewCardDTO, problemID string) *ReviewCardDTO {
	for i := range cards {
		if cards[i].ProblemID == problemID {
			card := cards[i]
			return &card
		}
	}
	return nil
}

func resolveReviewGrade(
	previous *ReviewCardDTO,
	evidence *reviewGradeEvidence,
	command reviewGradeCommand,
) (ReviewCardDTO, bool, error) {
	if evidence != nil && (command.Reps == evidence.Reps ||
		(!evidence.RatedAt.IsZero() && command.RatedAt.Equal(evidence.RatedAt))) {
		if command.Rating != evidence.Rating {
			return ReviewCardDTO{}, false, ErrReviewGradeConflict
		}
		updatedAt := evidence.RecordedAt.UTC()
		if previous != nil && !previous.UpdatedAt.IsZero() {
			updatedAt = previous.UpdatedAt.UTC()
		}
		if updatedAt.IsZero() {
			updatedAt = command.Now.UTC()
		}
		return ReviewCardDTO{
			ProblemID: command.ProblemID, Due: evidence.Due, IntervalDays: evidence.IntervalDays,
			Reps: evidence.Reps, Fsrs: evidence.Fsrs, UpdatedAt: updatedAt,
		}, true, nil
	}

	if evidence != nil {
		// Durable grade history: one rep per grade, never before its own due.
		if evidence.Due.After(command.Now) {
			return ReviewCardDTO{}, false, ErrReviewGradeNotDue
		}
		// `command.Reps` is advisory, not a precondition. The client updates its
		// local card before POSTing and never reads the result, so one rejected
		// grade (a not-due Reflect rating, a dropped request) left it permanently
		// ahead and every later grade 400'd — the card's grade history froze for
		// good. Seeding from evidence below makes the server assign reps+1, which
		// enforces one-rep-per-grade more strictly than trusting the client's
		// number ever did. The `==` replay branch above still catches re-sends.
		previous = &ReviewCardDTO{
			ProblemID: command.ProblemID, Due: evidence.Due, IntervalDays: evidence.IntervalDays,
			Reps: evidence.Reps, Fsrs: evidence.Fsrs,
		}
	}
	// No evidence but a review_schedule row: `previous` is whatever the mirror
	// PUT or the guest import wrote — the client's own mirrored reps/due, not
	// grade history. Latching this grade against them bricked the card for good,
	// so seed FSRS from the row and let the server assign reps (previous+1).
	// This grade writes evidence, so every grade after it is bounded as before.
	// With neither evidence nor a row the server assigns reps 1 for the same
	// reason: rejecting a client whose local reps ran ahead (an offline card, a
	// dropped first grade) 400'd every later grade and froze the card.
	card, err := scheduledReviewGrade(previous, command.ProblemID, command.Rating, command.Now)
	if err != nil {
		return ReviewCardDTO{}, false, err
	}
	card = adoptClientReviewSchedule(card, command.Client)
	card.UpdatedAt = command.Now
	return card, false, nil
}

func reviewGradeAttempt(
	_ string,
	command reviewGradeCommand,
	card ReviewCardDTO,
) (AttemptDTO, error) {
	id, err := database.NewUUID()
	if err != nil {
		return AttemptDTO{}, err
	}
	grade := map[string]any{
		"rating": command.Rating, "ratedAt": command.RatedAt.Format(time.RFC3339Nano),
		"due": card.Due.UTC().Format(time.RFC3339Nano), "reps": card.Reps,
		"interval": card.IntervalDays, "fsrs": card.Fsrs,
		"policy": "fsrs-grade-v1",
	}
	if command.First {
		grade["first"] = true
	}
	detail, err := json.Marshal(map[string]any{"fsrsGrade": grade})
	if err != nil {
		return AttemptDTO{}, err
	}
	return AttemptDTO{
		ID: id, ProblemID: command.ProblemID,
		Kind: "learning_event", Correct: command.Rating >= 3, Detail: detail, CreatedAt: command.RatedAt,
	}, nil
}

func (h *Handler) writeReviewGradeError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, ErrReviewGradeConflict), errors.Is(err, ErrReviewGradeNotDue):
		httputil.WriteErr(w, http.StatusConflict, err.Error())
	case errors.Is(err, ErrReviewGradeItem):
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
	case errors.Is(err, ErrReviewFirstGradeCap):
		now := time.Now().UTC()
		w.Header().Set("Retry-After", strconv.Itoa(int(utcDay(now).Add(24*time.Hour).Sub(now).Seconds())+1))
		httputil.WriteErr(w, http.StatusTooManyRequests, err.Error())
	default:
		h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
	}
}

// handlePostReviewGrade accepts a single FSRS grade + card snapshot and upserts
// the review card. Each grade is recorded as a learning_event attempt
// (detail.fsrsGrade): the replay and due-check history, and review-rep evidence.
func (h *Handler) handlePostReviewGrade(w http.ResponseWriter, r *http.Request) {
	ownerProfile, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if !h.requireReleaseFeature(w, r, featureflags.Memorization) {
		return
	}
	owner := ownerProfile.ID
	var body fsrsGradeBody
	if !decode(w, r, &body) {
		return
	}
	problemID, valid := requiredLearningItemID(w, body.ProblemID, "problemId")
	if !valid {
		return
	}
	if isMemoryHouseProblemID(problemID) {
		httputil.WriteErr(w, http.StatusBadRequest, "memory-house reviews are not gradable")
		return
	}
	if h.problemLocked(r.Context(), ownerProfile, problemID) {
		writeProblemLocked(w)
		return
	}
	if body.Rating < 1 || body.Rating > 4 {
		httputil.WriteErr(w, http.StatusBadRequest, "rating must be 1–4")
		return
	}
	// Client-sent due/interval/fsrs are advisory only — the server schedules via
	// FSRS. When present, due must still be a valid timestamp so old clients
	// fail loudly on garbage rather than silently succeeding.
	if dueRaw := strings.TrimSpace(body.Due); dueRaw != "" {
		_, err := time.Parse(time.RFC3339, dueRaw)
		if err != nil {
			_, err = time.Parse(time.RFC3339Nano, dueRaw)
			if err != nil {
				httputil.WriteErr(w, http.StatusBadRequest, "due must be RFC3339")
				return
			}
		}
	}
	if err := validateReviewCounters(body.Reps, body.IntervalDays); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	now := time.Now().UTC()
	ratedAt := now
	if raw := strings.TrimSpace(body.RatedAt); raw != "" {
		if t, parseErr := time.Parse(time.RFC3339Nano, raw); parseErr == nil {
			ratedAt = t
		} else if t, parseErr := time.Parse(time.RFC3339, raw); parseErr == nil {
			ratedAt = t
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "ratedAt must be RFC3339")
			return
		}
	}
	var clientSchedule *clientReviewSchedule
	if dueRaw := strings.TrimSpace(body.Due); dueRaw != "" && len(body.Fsrs) > 0 {
		if due, err := time.Parse(time.RFC3339Nano, dueRaw); err == nil {
			clientSchedule = &clientReviewSchedule{
				Due: due, IntervalDays: body.IntervalDays, Reps: body.Reps, Fsrs: body.Fsrs,
			}
		} else if due, err := time.Parse(time.RFC3339, dueRaw); err == nil {
			clientSchedule = &clientReviewSchedule{
				Due: due, IntervalDays: body.IntervalDays, Reps: body.Reps, Fsrs: body.Fsrs,
			}
		}
	}
	command := reviewGradeCommand{
		ProblemID: problemID, Rating: body.Rating, Reps: body.Reps,
		RatedAt: ratedAt, Now: now,
		Client: clientSchedule,
	}
	if store, ok := h.repo.(reviewGradeAtomicStore); ok {
		card, attempt, err := store.ApplyReviewGrade(r.Context(), owner, command)
		if err != nil {
			h.writeReviewGradeError(w, r, err)
			return
		}
		if attempt != nil {
			h.publishAttemptsRecorded(owner, []AttemptDTO{*attempt}, nil)
			h.recordActivityDay(r.Context(), owner, ActivityReview)
		}
		httputil.WriteJSON(w, http.StatusOK, map[string]any{
			"ok": true, "card": card, "rating": body.Rating,
		})
		return
	}

	// Non-database stores retain the split compatibility path. The production
	// repository implements reviewGradeAtomicStore and commits both rows together.
	existing, err := h.repo.ListReviews(r.Context(), owner, maxReviewsPush)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
		return
	}
	previous := reviewForProblem(existing, problemID)
	var (
		card     ReviewCardDTO
		evidence *reviewGradeEvidence
	)
	if evidenceStore, ok := h.repo.(reviewGradeEvidenceStore); ok {
		evidence, err = evidenceStore.LatestReviewGradeEvidence(r.Context(), owner, problemID)
		if err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
			return
		}
		command.RatedAt = boundedReviewGradeRatedAt(command.RatedAt, now, evidence)
	} else {
		command.RatedAt = boundedReviewGradeRatedAt(command.RatedAt, now, nil)
	}
	var replay bool
	card, replay, err = resolveReviewGrade(previous, evidence, command)
	if err != nil {
		h.writeReviewGradeError(w, r, err)
		return
	}
	command.First = evidence == nil
	if replay {
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "card": card, "rating": body.Rating})
		return
	}
	// Insert attempt evidence first so a later UpsertReviews failure still leaves
	// grade evidence for replay/XP. (Production uses ApplyReviewGrade atomically.)
	attempt, err := reviewGradeAttempt(owner, command, card)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
		return
	}
	conflicted, err := h.repo.InsertAttempts(r.Context(), owner, []AttemptDTO{attempt})
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
		return
	}
	// The replay check above already absorbed honest retries, so a conflict here
	// means this grade's evidence is stored against different data and was not
	// written. Reporting success would claim a review that does not exist.
	if len(conflicted) > 0 {
		h.writeErr(w, r, ErrAttemptConflict, http.StatusConflict,
			"attempt id conflicts with existing attempt")
		return
	}
	merged, err := h.repo.UpsertReviews(r.Context(), owner, []ReviewCardDTO{card})
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
		return
	}
	h.publishAttemptsRecorded(owner, []AttemptDTO{attempt}, nil)
	h.recordActivityDay(r.Context(), owner, ActivityReview)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"card":   firstReview(merged, card),
		"rating": body.Rating,
	})
}

func firstReview(merged []ReviewCardDTO, fallback ReviewCardDTO) ReviewCardDTO {
	if len(merged) > 0 {
		return merged[0]
	}
	return fallback
}
