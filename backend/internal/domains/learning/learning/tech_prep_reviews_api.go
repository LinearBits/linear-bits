package learning

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxTechPrepReviewRows  = 3000
	maxTechPrepReviewMerge = 200
	// techPrepGradeReplayWindow is how long a repeated grade counts as a re-send
	// of the last one instead of a second review.
	techPrepGradeReplayWindow = 2 * time.Minute
)

// ErrTechPrepReviewLimit: the learner already schedules maxTechPrepReviewRows questions.
var ErrTechPrepReviewLimit = errors.New("too many scheduled questions")

// TechPrepReviewDTO is the FSRS schedule of one encyclopedia question.
type TechPrepReviewDTO struct {
	QuestionID   string          `json:"questionId"`
	SkillID      string          `json:"skillId"`
	Due          time.Time       `json:"due"`
	IntervalDays int             `json:"intervalDays"`
	Reps         int             `json:"reps"`
	LastRating   int             `json:"lastRating"`
	Fsrs         json.RawMessage `json:"fsrs"`
	UpdatedAt    time.Time       `json:"updatedAt"`
}

// TechPrepReviewResponse wraps one graded question.
type TechPrepReviewResponse struct {
	Review TechPrepReviewDTO `json:"review"`
}

// TechPrepReviewsResponse wraps the learner's whole question schedule.
type TechPrepReviewsResponse struct {
	Reviews []TechPrepReviewDTO `json:"reviews"`
}

type techPrepReviewGrade struct {
	QuestionID string
	SkillID    string
	Rating     int
	// Reps is how many reviews the client had recorded before this one.
	Reps int
	Now  time.Time
}

// TechPrepReviewStore persists question schedules.
type TechPrepReviewStore interface {
	ApplyTechPrepReviewGrade(ctx context.Context, ownerID string, grade techPrepReviewGrade) (TechPrepReviewDTO, error)
	// MergeTechPrepReviews keeps, for each question, the card with more reviews
	// and returns the merged schedule.
	MergeTechPrepReviews(ctx context.Context, ownerID string, cards []TechPrepReviewDTO) ([]TechPrepReviewDTO, error)
}

func (h *Handler) techPrepReviewStore(w http.ResponseWriter) (TechPrepReviewStore, bool) {
	return storeOrUnavailable[TechPrepReviewStore](h, w, "tech prep review store unavailable")
}

func validTechPrepRating(rating int) bool { return rating >= 1 && rating <= 4 }

// nextTechPrepReview schedules one grade from the stored card. The second result
// is false when the grade repeats the last one and nothing changes.
func nextTechPrepReview(previous *TechPrepReviewDTO, grade techPrepReviewGrade) (TechPrepReviewDTO, bool, error) {
	now := grade.Now.UTC()
	var card *ReviewCardDTO
	if previous != nil {
		if grade.Reps < previous.Reps && grade.Rating == previous.LastRating &&
			now.Sub(previous.UpdatedAt) < techPrepGradeReplayWindow {
			return *previous, false, nil
		}
		card = &ReviewCardDTO{
			ProblemID: previous.QuestionID, Due: previous.Due, IntervalDays: previous.IntervalDays,
			Reps: previous.Reps, Fsrs: previous.Fsrs,
		}
	}
	scheduled, err := scheduledReviewGrade(card, grade.QuestionID, grade.Rating, now)
	if err != nil {
		return TechPrepReviewDTO{}, false, err
	}
	return TechPrepReviewDTO{
		QuestionID: grade.QuestionID, SkillID: grade.SkillID, Due: scheduled.Due,
		IntervalDays: scheduled.IntervalDays, Reps: scheduled.Reps,
		LastRating: grade.Rating, Fsrs: scheduled.Fsrs, UpdatedAt: now,
	}, true, nil
}

func (h *Handler) handleGradeTechPrepReview(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.techPrepReviewStore(w)
	if !ok {
		return
	}
	var body struct {
		SkillID    string `json:"skillId"`
		QuestionID string `json:"questionId"`
		Rating     int    `json:"rating"`
		Reps       int    `json:"reps"`
	}
	if !decode(w, r, &body) {
		return
	}
	skillID, okSkill := validTechPrepID(body.SkillID, maxTechPrepSkillID)
	questionID, okQ := validTechPrepID(body.QuestionID, maxTechPrepQuestionIDLen)
	if !okSkill || !okQ {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid skillId or questionId")
		return
	}
	if !validTechPrepRating(body.Rating) || validateReviewCounters(body.Reps, 0) != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid rating or reps")
		return
	}
	saved, err := store.ApplyTechPrepReviewGrade(r.Context(), owner, techPrepReviewGrade{
		QuestionID: questionID, SkillID: skillID, Rating: body.Rating, Reps: body.Reps, Now: h.clock(),
	})
	if errors.Is(err, ErrTechPrepReviewLimit) {
		httputil.WriteErr(w, http.StatusConflict, "too many scheduled questions")
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "question review save failed")
		return
	}
	h.recordActivityDay(r.Context(), owner, ActivityReview)
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
	httputil.WriteJSON(w, http.StatusOK, TechPrepReviewResponse{Review: saved})
}

// handlePutTechPrepReviews adds the question schedule a learner built on a
// device before their work was saved to the account.
func (h *Handler) handlePutTechPrepReviews(w http.ResponseWriter, r *http.Request) {
	owner, ok := h.owner(w, r)
	if !ok {
		return
	}
	store, ok := h.techPrepReviewStore(w)
	if !ok {
		return
	}
	var body struct {
		Reviews []struct {
			SkillID    string          `json:"skillId"`
			QuestionID string          `json:"questionId"`
			LastRating int             `json:"lastRating"`
			Fsrs       json.RawMessage `json:"fsrs"`
		} `json:"reviews"`
	}
	if !decode(w, r, &body) {
		return
	}
	if len(body.Reviews) > maxTechPrepReviewMerge {
		httputil.WriteErr(w, http.StatusBadRequest, "too many reviews")
		return
	}
	now := h.clock().UTC()
	cards := make([]TechPrepReviewDTO, 0, len(body.Reviews))
	seen := make(map[string]struct{}, len(body.Reviews))
	for _, row := range body.Reviews {
		skillID, okSkill := validTechPrepID(row.SkillID, maxTechPrepSkillID)
		questionID, okQ := validTechPrepID(row.QuestionID, maxTechPrepQuestionIDLen)
		stored, err := decodeMemoryFSRSCard(row.Fsrs)
		if !okSkill || !okQ || !validTechPrepRating(row.LastRating) || err != nil ||
			stored.Reps < 1 || stored.LastReview.After(now.Add(reviewGradeClockSkew)) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid review")
			return
		}
		if _, dup := seen[questionID]; dup {
			continue
		}
		seen[questionID] = struct{}{}
		card, err := memoryReviewFromFSRS(ReviewCardDTO{ProblemID: questionID}, stored, now)
		if err != nil || validateReviewCounters(card.Reps, card.IntervalDays) != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid review")
			return
		}
		cards = append(cards, TechPrepReviewDTO{
			QuestionID: questionID, SkillID: skillID, Due: card.Due, IntervalDays: card.IntervalDays,
			Reps: card.Reps, LastRating: row.LastRating, Fsrs: card.Fsrs, UpdatedAt: now,
		})
	}
	merged, err := store.MergeTechPrepReviews(r.Context(), owner, cards)
	if errors.Is(err, ErrTechPrepReviewLimit) {
		httputil.WriteErr(w, http.StatusConflict, "too many scheduled questions")
		return
	}
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "question review sync failed")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
	httputil.WriteJSON(w, http.StatusOK, TechPrepReviewsResponse{Reviews: merged})
}
