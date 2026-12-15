package content

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"golang.org/x/time/rate"
)

// POST /api/content/problems/{id}/quiz/answer grades one practice-quiz pick
// on the server. The public problem payload has no answer keys
// (public_redact.go), so a client cannot score a pick itself; it sends the
// pick here and gets the verdict, the right choice and the explanation. The
// problem is loaded through the same paywall as the problem page
// (gatedContentProblem), so a locked problem's quiz cannot be graded.
//
// A graded answer is recorded as a quiz attempt for a learner whose plan
// saves practice (the attempts route's personalization flag), through
// PracticeAnswerRecorder. Signed-in viewers only, rate limited per learner.

// ProblemQuizAnswerRequest is the body of POST /api/content/problems/{id}/quiz/answer.
type ProblemQuizAnswerRequest struct {
	QuestionID string `json:"questionId"`
	ChoiceID   string `json:"choiceId"`
	// AttemptID is the client's id for the attempt row (16-128 characters),
	// so a retried answer is recorded once. Generated when absent.
	AttemptID string `json:"attemptId,omitempty"`
	// DurationMs is how long the learner took, clamped to an hour.
	DurationMs *int `json:"durationMs,omitempty"`
}

// ProblemQuizAnswerResponse is the verdict for one pick.
type ProblemQuizAnswerResponse struct {
	ProblemID       string `json:"problemId"`
	QuestionID      string `json:"questionId"`
	ChoiceID        string `json:"choiceId"`
	Correct         bool   `json:"correct"`
	CorrectChoiceID string `json:"correctChoiceId"`
	Explanation     string `json:"explanation,omitempty"`
	// Recorded is true when the answer was stored as a quiz attempt.
	Recorded bool `json:"recorded"`
}

// PracticeAnswer is one graded practice-quiz pick to record as an attempt.
type PracticeAnswer struct {
	AttemptID  string
	ProblemID  string
	Correct    bool
	Prompt     string
	Picked     string
	Answer     string
	DurationMs *int
	At         time.Time
}

// PracticeAnswerRecorder stores a graded practice answer as the learner's quiz
// attempt (and the day's learning activity). internal/app composes it from
// learning's ledger, like SolutionViewRecorder. recorded is false when the
// attempt id was already stored for different data.
type PracticeAnswerRecorder interface {
	RecordPracticeAnswer(ctx context.Context, profileID string, answer PracticeAnswer) (recorded bool, err error)
}

const (
	problemQuizAnswersPerWindow = 120
	problemQuizAnswerWindow     = 10 * time.Minute
	problemQuizLimiterMax       = 16384
	problemQuizAttemptIDMin     = 16
	problemQuizAttemptIDMax     = 128
	problemQuizDetailMax        = 300
)

// quizAnswerLimiter is a per-learner token bucket; stale entries are swept and
// once the table is full unseen learners share one bucket.
type quizAnswerLimiter struct {
	mu        sync.Mutex
	entries   map[string]*quizAnswerLimiterEntry
	overflow  *rate.Limiter
	lastSweep time.Time
}

type quizAnswerLimiterEntry struct {
	lim      *rate.Limiter
	lastSeen time.Time
}

func newQuizAnswerLimiter() *quizAnswerLimiter {
	return &quizAnswerLimiter{
		entries:  make(map[string]*quizAnswerLimiterEntry),
		overflow: rate.NewLimiter(quizAnswerRate(), problemQuizAnswersPerWindow),
	}
}

func quizAnswerRate() rate.Limit {
	return rate.Every(problemQuizAnswerWindow / problemQuizAnswersPerWindow)
}

func (l *quizAnswerLimiter) allow(key string, now time.Time) bool {
	if l == nil {
		return true
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	if now.Sub(l.lastSweep) >= problemQuizAnswerWindow {
		for k, e := range l.entries {
			if now.Sub(e.lastSeen) >= 2*problemQuizAnswerWindow {
				delete(l.entries, k)
			}
		}
		l.lastSweep = now
	}
	entry, ok := l.entries[key]
	if !ok {
		if len(l.entries) >= problemQuizLimiterMax {
			return l.overflow.AllowN(now, 1)
		}
		entry = &quizAnswerLimiterEntry{lim: rate.NewLimiter(quizAnswerRate(), problemQuizAnswersPerWindow)}
		l.entries[key] = entry
	}
	entry.lastSeen = now
	return entry.lim.AllowN(now, 1)
}

const problemQuizChangedMessage = "This quiz changed. Reload the problem before answering."

// registerAnswerRoutes registers the two practice-answer routes. The quiz
// limiter lives with the route, so each registered handler starts clean.
func (h *Handler) registerAnswerRoutes(mux httproute.Router) {
	mux.HandleFunc("POST /api/content/checkpoints/{id}/answer", h.handleContentCheckpointAnswer)
	limiter := newQuizAnswerLimiter()
	mux.HandleFunc("POST /api/content/problems/{id}/quiz/answer", func(w http.ResponseWriter, r *http.Request) {
		h.handleProblemQuizAnswer(w, r, limiter)
	})
}

func (h *Handler) handleProblemQuizAnswer(w http.ResponseWriter, r *http.Request, limiter *quizAnswerLimiter) {
	setPersonalizedContentCacheHeaders(w)
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	viewer := h.profileOrNil(r)
	if viewer == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	var body ProblemQuizAnswerRequest
	if !decodeProblemQuizAnswer(w, r, &body) {
		return
	}
	questionID := strings.TrimSpace(body.QuestionID)
	choiceID := strings.TrimSpace(body.ChoiceID)
	attemptID := strings.TrimSpace(body.AttemptID)
	if questionID == "" || choiceID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "questionId and choiceId are required")
		return
	}
	if len(questionID) > checkpointAnswerMaxField || len(choiceID) > checkpointAnswerMaxField ||
		(attemptID != "" && (len(attemptID) < problemQuizAttemptIDMin || len(attemptID) > problemQuizAttemptIDMax ||
			strings.ContainsAny(attemptID, " \t\r\n\x00"))) {
		httputil.WriteErr(w, http.StatusBadRequest, "answer fields are invalid")
		return
	}
	now := time.Now().UTC()
	if !limiter.allow(viewer.ID, now) {
		w.Header().Set("Retry-After", "60")
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many quiz answers; slow down")
		return
	}
	p, refs, err := h.gatedContentProblem(r, id, false)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if p == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if p.Locked {
		httputil.WriteJSON(w, http.StatusPaymentRequired, problemQuizLockedResponse{
			Error: "upgrade required", Locked: true, Unlock: p.Unlock,
		})
		return
	}
	question, picked, correct, known := problemQuizPick(p.Quiz, questionID, choiceID)
	if !known {
		httputil.WriteErr(w, http.StatusConflict, problemQuizChangedMessage)
		return
	}
	problemID := refs.canonicalID
	if problemID == "" {
		problemID = p.ID
	}
	out := ProblemQuizAnswerResponse{
		ProblemID: problemID, QuestionID: questionID, ChoiceID: choiceID,
		Correct: picked.ID == correct.ID, CorrectChoiceID: correct.ID, Explanation: question.Explain,
	}
	if recorder, ok := h.repo.(PracticeAnswerRecorder); ok && h.viewerSavesPractice(r.Context(), viewer) {
		answer := PracticeAnswer{
			AttemptID: attemptID, ProblemID: problemID, Correct: out.Correct,
			Prompt: clipRunes(question.Prompt, problemQuizDetailMax),
			Picked: clipRunes(picked.Label, problemQuizDetailMax),
			Answer: clipRunes(correct.Label, problemQuizDetailMax),
			At:     now,
		}
		if body.DurationMs != nil {
			ms := min(max(*body.DurationMs, 0), 3_600_000)
			answer.DurationMs = &ms
		}
		recorded, err := recorder.RecordPracticeAnswer(r.Context(), viewer.ID, answer)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "quiz answer could not be recorded")
			return
		}
		out.Recorded = recorded
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

type problemQuizLockedResponse struct {
	Error  string                    `json:"error"`
	Locked bool                      `json:"locked"`
	Unlock entitlementkit.UnlockHint `json:"unlock"`
}

// viewerSavesPractice reports whether the viewer's plan keeps practice
// history (POST /api/progress/attempts requires the same flag).
func (h *Handler) viewerSavesPractice(ctx context.Context, viewer *identitykit.Profile) bool {
	opts := resolveOpts(viewer)
	if entitlementkit.Bypass(opts) {
		return true
	}
	res := h.resolveAccount(ctx, opts)
	return res != nil && res.HasFlag(entitlementkit.FlagPersonalization)
}

// problemQuizPick finds a live question and the picked and correct choices.
// known is false when the quiz does not offer them (or has no key).
func problemQuizPick(quiz []ContentQuestion, questionID, choiceID string) (question ContentQuestion, picked, correct ContentChoice, known bool) {
	for _, q := range quiz {
		if q.ID != questionID || q.Archived {
			continue
		}
		var havePick, haveKey bool
		for _, choice := range q.Choices {
			if choice.ID != "" && choice.ID == choiceID {
				picked, havePick = choice, true
			}
			if choice.IsCorrect && !haveKey {
				correct, haveKey = choice, true
			}
		}
		return q, picked, correct, havePick && haveKey && correct.ID != ""
	}
	return ContentQuestion{}, ContentChoice{}, ContentChoice{}, false
}

func clipRunes(s string, n int) string {
	s = strings.TrimSpace(s)
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}

func decodeProblemQuizAnswer(w http.ResponseWriter, r *http.Request, dst *ProblemQuizAnswerRequest) bool {
	r.Body = http.MaxBytesReader(w, r.Body, checkpointAnswerMaxBody)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	err := decoder.Decode(dst)
	if err == nil {
		if trailing := decoder.Decode(&struct{}{}); !errors.Is(trailing, io.EOF) {
			err = errors.New("trailing json")
		}
	}
	if err == nil {
		return true
	}
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		return false
	}
	httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
	return false
}
