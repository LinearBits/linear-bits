package learning

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// gradeAttemptCooldown is the minimum spacing between graded attempts at one
// checkpoint for one learner; it doubles after repeated failures
// (checkpointGradeCooldown). The grader answers pass/fail only: a response
// that counted correct answers let a caller hill-climb the answer key one
// changed answer at a time.
const gradeAttemptCooldown = 5 * time.Second

// checkpointScoringPassFail tells clients the response carries no score:
// correct/pct are total/100 on a pass and 0 on a fail.
const checkpointScoringPassFail = "pass_fail"

// checkpointChangedMessage is the 409 body for an attempt made against a
// checkpoint that is no longer the one the learner was shown.
const checkpointChangedMessage = "This checkpoint changed. Reopen it before submitting your answers."

// checkpointGradeLocker serializes grade read-modify-write for one checkpoint.
type checkpointGradeLocker interface {
	WithCheckpointGradeLock(ctx context.Context, ownerID, checkpointID string, fn func(ctx context.Context) error) error
}

// gradeThrottle enforces gradeAttemptCooldown per (profile, checkpoint). A
// plain mutex is enough here: the cooldown is 5s, the critical section is a
// fast map scan/write (not the grading work itself), and the map already
// stays bounded by self-pruning expired entries on every write — sharding
// this would trade a real, proportionate fix for speculative contention that
// has no evidence of actually happening.
type gradeThrottle struct {
	mu   sync.Mutex
	last map[string]time.Time
}

func (t *gradeThrottle) allow(key string, now time.Time, cooldown time.Duration) bool {
	if cooldown <= 0 {
		return true
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.last == nil {
		t.last = map[string]time.Time{}
	}
	// Drop expired entries on write: the map then stays bounded by the learners
	// grading within one cooldown window instead of growing one permanent entry
	// per (profile, checkpoint) ever graded.
	for k, at := range t.last {
		if now.Sub(at) >= cooldown {
			delete(t.last, k)
		}
	}
	if at, ok := t.last[key]; ok && now.Sub(at) < cooldown {
		return false
	}
	t.last[key] = now
	return true
}

func (t *gradeThrottle) record(key string, now time.Time) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.last == nil {
		t.last = map[string]time.Time{}
	}
	t.last[key] = now
}

// CheckpointGradeKey is the minimal answer-key surface learning needs for grading.
type CheckpointGradeKey struct {
	ID                      string
	PassPct                 int
	ContentVersion          string
	CorrectChoiceByQuestion map[string]string
	QuestionIDs             []string
	// DrawQuestionIDs is the server-selected draw for this learner. A learner
	// may answer either the whole bank or exactly this draw. Empty when there is none.
	DrawQuestionIDs []string
	// ChoiceIDsByQuestion lists every choice id the checkpoint offers per
	// question. When present, an answer outside it is refused as stale rather
	// than graded. Keys that predate it (nil) skip the check.
	ChoiceIDsByQuestion map[string][]string
}

// ErrCheckpointLocked means the checkpoint is paywalled for this learner.
var ErrCheckpointLocked = errors.New("checkpoint locked")

// CheckpointGradeKeyLoader loads published checkpoint keys (implemented by content).
type CheckpointGradeKeyLoader interface {
	LoadPublishedGradeKey(ctx context.Context, p *identitykit.Profile, id string) (*CheckpointGradeKey, error)
}

func (h *Handler) SetCheckpointGradeKeyLoader(loader CheckpointGradeKeyLoader) {
	h.checkpointKeys = loader
}

func (h *Handler) registerTrustRoutes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Free())
	free.HandleFunc("POST /api/learning/grade-checkpoint", h.learnGated(h.handleGradeCheckpoint))
}

type gradeCheckpointBody struct {
	CheckpointID           string            `json:"checkpointId"`
	Answers                map[string]string `json:"answers"` // questionId → choiceId
	ExpectedContentVersion *string           `json:"expectedContentVersion,omitempty"`
}

type gradeCheckpointResponse struct {
	CheckpointID   string  `json:"checkpointId"`
	Correct        int     `json:"correct"`
	Total          int     `json:"total"`
	Pct            int     `json:"pct"`
	Passed         bool    `json:"passed"`
	BestPct        int     `json:"bestPct"`
	Attempts       int     `json:"attempts"`
	PassedAt       *string `json:"passedAt,omitempty"`
	ContentVersion string  `json:"contentVersion,omitempty"`
	Saved          bool    `json:"saved"`
	Scoring        string  `json:"scoring"`
}

// passFailScore is what an attempt reveals: everything on a pass, nothing on a
// fail.
func passFailScore(passed bool, total int) (correct, pct int) {
	if passed {
		return total, 100
	}
	return 0, 0
}

// checkpointPassVersionStore records the checkpoint version a graded pass was
// made at, so credentials sign the version actually passed.
type checkpointPassVersionStore interface {
	RecordCheckpointPassVersion(ctx context.Context, ownerID, checkpointID, version string) error
}

// claimGradeAttempt takes this attempt's slot in the shared cooldown (or the
// per-process one for stores without it) and reports the wait when refused.
func (h *Handler) claimGradeAttempt(ctx context.Context, key string, now time.Time) (bool, time.Duration, error) {
	if h.gradeCooldown <= 0 {
		return true, 0, nil
	}
	if store, ok := h.repo.(checkpointGradeThrottleStore); ok {
		return store.ClaimCheckpointGrade(ctx, key, now, h.gradeCooldown)
	}
	if !h.gradeAttempts.allow(key, now, h.gradeCooldown) {
		return false, h.gradeCooldown, nil
	}
	return true, 0, nil
}

// recordGradeAttempt sets the next slot from the attempt's outcome. A failure
// to record leaves the claim's cooldown in place, so it is logged, not fatal.
func (h *Handler) recordGradeAttempt(r *http.Request, key string, passed bool, now time.Time) {
	if h.gradeCooldown <= 0 {
		return
	}
	if store, ok := h.repo.(checkpointGradeThrottleStore); ok {
		if err := store.RecordCheckpointGrade(r.Context(), key, passed, now, h.gradeCooldown); err != nil {
			slog.WarnContext(r.Context(), "learning: checkpoint grade cooldown not recorded", "error", err)
		}
		return
	}
	h.gradeAttempts.record(key, now)
}

func (h *Handler) handleGradeCheckpoint(w http.ResponseWriter, r *http.Request) {
	var p *identitykit.Profile
	if entitlement.FreeLearningPolicy(r.Context(), h.engine) {
		p = h.optionalViewer(r)
	} else {
		var ok bool
		p, ok = h.ownerProfile(w, r)
		if !ok {
			return
		}
	}
	// A guest's cooldown is keyed on the caller's IP. r.RemoteAddr carries the
	// ephemeral port, so every new connection minted a fresh key and the
	// cooldown never applied; behind the edge proxies it is not the caller at all.
	owner := "practice:" + clientip.From(r)
	if p != nil && !p.IsAnonymous {
		owner = p.ID
	}
	if h.checkpointKeys == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "grading unavailable")
		return
	}
	var body gradeCheckpointBody
	if !decode(w, r, &body) {
		return
	}
	checkpointID, valid := requiredLearningID(w, body.CheckpointID, "checkpointId")
	if !valid {
		return
	}
	key, err := h.checkpointKeys.LoadPublishedGradeKey(r.Context(), p, checkpointID)
	if err != nil {
		if errors.Is(err, ErrCheckpointLocked) {
			httputil.WriteErr(w, http.StatusPaymentRequired, "upgrade required")
			return
		}
		h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
		return
	}
	if key == nil || len(key.QuestionIDs) == 0 {
		httputil.WriteErr(w, http.StatusNotFound, "checkpoint not found")
		return
	}
	if body.ExpectedContentVersion != nil && *body.ExpectedContentVersion != key.ContentVersion {
		httputil.WriteErr(w, http.StatusConflict, checkpointChangedMessage)
		return
	}
	// Grade whole attempts only. A partial submission is what makes a checkpoint
	// brute-forceable: the response names which question ids were right, so one
	// question per request walks the key without ever failing the checkpoint.
	//
	// A checkpoint with a draw is judged on the whole bank or on the draw, whichever
	// the learner answered completely. The server fixes the draw for this learner,
	// so the caller cannot choose an easier subset.
	basis := gradingBasis(key, body.Answers)
	for _, qid := range basis {
		if _, answered := body.Answers[qid]; !answered {
			httputil.WriteErr(w, http.StatusBadRequest, "answer every question before submitting")
			return
		}
	}
	// The version check protects clients that send a version. An id the
	// checkpoint does not offer is another proof of a stale payload (for one,
	// the positional ids served before choice ids became opaque): refuse it before
	// the cooldown and every write, because grading it would count an attempt
	// and erase credit the learner already earned.
	if attemptNamesUnofferedChoice(key, body.Answers) {
		httputil.WriteErr(w, http.StatusConflict, checkpointChangedMessage)
		return
	}
	throttleKey := owner + "\x00" + checkpointID
	gradeNow := time.Now()
	allowed, wait, err := h.claimGradeAttempt(r.Context(), throttleKey, gradeNow)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "grading unavailable")
		return
	}
	if !allowed {
		w.Header().Set("Retry-After", strconv.Itoa(int(wait.Round(time.Second).Seconds())+1))
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many checkpoint attempts, try again shortly")
		return
	}
	if !h.canSavePersonalization(r.Context(), p) {
		correct := 0
		for _, qid := range basis {
			if strings.TrimSpace(body.Answers[qid]) == key.CorrectChoiceByQuestion[qid] {
				correct++
			}
		}
		pct := 0
		if len(basis) > 0 {
			pct = correct * 100 / len(basis)
		}
		passed := pct >= key.PassPct
		h.recordGradeAttempt(r, throttleKey, passed, gradeNow)
		h.recordLearnerActivity(r.Context(), p, ActivityCheckpoint)
		shownCorrect, shownPct := passFailScore(passed, len(basis))
		httputil.WriteJSON(w, http.StatusOK, gradeCheckpointResponse{
			CheckpointID: checkpointID, Correct: shownCorrect, Total: len(basis),
			Pct: shownPct, Passed: passed, BestPct: shownPct, Attempts: 1,
			ContentVersion: key.ContentVersion, Saved: false, Scoring: checkpointScoringPassFail,
		})
		return
	}

	// Carry-over credit across attempts comes from stored server state, never from
	// the request: a client-supplied list of "already correct" question IDs let a
	// caller pass any checkpoint without answering a single question.
	var (
		merged   []AssessmentResultDTO
		retained []string
		total    int
		correct  int
		pct      int
		passed   bool
		passedAt *time.Time
	)
	gradeRMW := func(ctx context.Context) error {
		priorAttempts := 0
		correctSet := map[string]struct{}{}
		existing, getErr := h.repo.GetAssessmentForGrade(ctx, owner, checkpointID)
		if getErr != nil {
			return getErr
		}
		if existing != nil {
			priorAttempts = existing.Attempts
			for _, id := range existing.CorrectQuestionIds {
				if id = strings.TrimSpace(id); id != "" {
					correctSet[id] = struct{}{}
				}
			}
		}
		for _, qid := range basis {
			want := key.CorrectChoiceByQuestion[qid]
			got := strings.TrimSpace(body.Answers[qid])
			if got != "" && got == want {
				correctSet[qid] = struct{}{}
			} else if _, inAttempt := body.Answers[qid]; inAttempt {
				delete(correctSet, qid)
			}
		}
		valid := map[string]struct{}{}
		for _, id := range basis {
			valid[id] = struct{}{}
		}
		retained = nil
		for id := range correctSet {
			if _, ok := valid[id]; ok {
				retained = append(retained, id)
			}
		}
		total = len(basis)
		correct = len(retained)
		pct = 0
		if total > 0 {
			pct = (correct * 100) / total
		}
		passed = pct >= key.PassPct
		now := time.Now().UTC()
		passedAt = nil
		if passed {
			passedAt = &now
		}
		attempts := priorAttempts + 1
		// The stored best score is pass/fail too: GET /api/assessments returns it.
		_, storedPct := passFailScore(passed, total)
		var upsertErr error
		merged, upsertErr = h.repo.UpsertAssessments(ctx, owner, []AssessmentResultDTO{{
			CheckpointID:       checkpointID,
			BestPct:            storedPct,
			Attempts:           attempts,
			PassedAt:           passedAt,
			UpdatedAt:          now,
			CorrectQuestionIds: retained,
		}})
		if upsertErr != nil || !passed || key.ContentVersion == "" {
			return upsertErr
		}
		if store, ok := h.repo.(checkpointPassVersionStore); ok {
			return store.RecordCheckpointPassVersion(ctx, owner, checkpointID, key.ContentVersion)
		}
		return nil
	}
	if locker, ok := h.repo.(checkpointGradeLocker); ok {
		if err := locker.WithCheckpointGradeLock(r.Context(), owner, checkpointID, gradeRMW); err != nil {
			h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
			return
		}
	} else if err := gradeRMW(r.Context()); err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "grade failed")
		return
	}
	h.recordGradeAttempt(r, throttleKey, passed, gradeNow)
	h.recordActivityDay(r.Context(), owner, ActivityCheckpoint)
	correct, pct = passFailScore(passed, total)
	bestPct, attempts := pct, 1
	var passedAtOut *string
	if len(merged) > 0 {
		_, bestPct = passFailScore(merged[0].PassedAt != nil, total)
		attempts = merged[0].Attempts
		if merged[0].PassedAt != nil {
			s := merged[0].PassedAt.UTC().Format(time.RFC3339Nano)
			passedAtOut = &s
		}
	} else if passedAt != nil {
		s := passedAt.UTC().Format(time.RFC3339Nano)
		passedAtOut = &s
	}

	httputil.WriteJSON(w, http.StatusOK, gradeCheckpointResponse{
		CheckpointID:   checkpointID,
		Correct:        correct,
		Total:          total,
		Pct:            pct,
		Passed:         passed,
		BestPct:        bestPct,
		Attempts:       attempts,
		PassedAt:       passedAtOut,
		ContentVersion: key.ContentVersion,
		Saved:          true,
		Scoring:        checkpointScoringPassFail,
	})
}

// gradingBasis is the set of questions an attempt is judged on: the whole bank,
// unless the checkpoint has a draw and the attempt did not answer every question.
// In that case the draw is the basis, and an incomplete draw is refused by the
// caller like an incomplete bank.
func gradingBasis(key *CheckpointGradeKey, answers map[string]string) []string {
	if len(key.DrawQuestionIDs) == 0 {
		return key.QuestionIDs
	}
	for _, qid := range key.QuestionIDs {
		if _, answered := answers[qid]; !answered {
			return key.DrawQuestionIDs
		}
	}
	return key.QuestionIDs
}

// attemptNamesUnofferedChoice reports whether an answer names a choice id the
// checkpoint does not offer for that question. A key that carries no offered ids
// cannot tell, and an empty answer is a skipped question rather than a stale one.
func attemptNamesUnofferedChoice(key *CheckpointGradeKey, answers map[string]string) bool {
	if len(key.ChoiceIDsByQuestion) == 0 {
		return false
	}
	for _, qid := range key.QuestionIDs {
		offered, known := key.ChoiceIDsByQuestion[qid]
		if !known {
			continue
		}
		if got := strings.TrimSpace(answers[qid]); got != "" && !slices.Contains(offered, got) {
			return true
		}
	}
	return false
}

var errRunCatalogUnavailable = errors.New("run catalog validation unavailable")

// publishedProblemForRun reports whether problemID is a published, non-archived
// catalog problem at contentVersion. Grounding is part of the trust boundary:
// without it a valid runner signature for an invented id must not mint progress.
func (h *Handler) publishedProblemForRun(ctx context.Context, problemID, version string) (bool, error) {
	state, _, err := h.runProblemVersion(ctx, problemID, version)
	return state == runProblemCurrent, err
}
