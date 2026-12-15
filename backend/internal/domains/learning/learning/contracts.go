package learning

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

const LearningContractVersion = 1

type Assignment struct {
	ContractVersion int        `json:"contractVersion"`
	ID              string     `json:"id"`
	LearnerID       string     `json:"learnerId"`
	Title           string     `json:"title"`
	ItemIDs         []string   `json:"itemIds"`
	AssignedAt      time.Time  `json:"assignedAt"`
	DueAt           *time.Time `json:"dueAt,omitempty"`
	Status          string     `json:"status"`
	CreatedBy       string     `json:"createdBy"`
	CreatedByName   string     `json:"createdByName,omitempty"`
	UpdatedAt       time.Time  `json:"updatedAt"`
}

type LearnerSharing struct {
	EducatorID   string     `json:"educatorId"`
	EducatorName string     `json:"educatorName,omitempty"`
	GrantedAt    *time.Time `json:"grantedAt,omitempty"`
	UpdatedAt    *time.Time `json:"updatedAt,omitempty"`
	Scopes       []string   `json:"scopes"`
}

type CoachingPeer struct {
	ID            string   `json:"id"`
	DisplayName   string   `json:"displayName"`
	SharingScopes []string `json:"sharingScopes,omitempty"`
}

type LearnerSkillSnapshot struct {
	SkillID         string     `json:"skillId"`
	MasteryPct      int        `json:"masteryPct"`
	EvidenceCount   int        `json:"evidenceCount"`
	LastPracticedAt *time.Time `json:"lastPracticedAt,omitempty"`
}

// LearnerSnapshot contains only explicitly shared progress aggregates. Notes,
// source code, mistakes, and reflection text are intentionally not represented.
type LearnerSnapshot struct {
	ContractVersion  int                    `json:"contractVersion"`
	LearnerID        string                 `json:"learnerId"`
	LearnerName      string                 `json:"learnerName"`
	GeneratedAt      time.Time              `json:"generatedAt"`
	Sharing          LearnerSharing         `json:"sharing"`
	CompletedItemIDs []string               `json:"completedItemIds"`
	ReviewBacklog    int                    `json:"reviewBacklog"`
	Skills           []LearnerSkillSnapshot `json:"skills"`
	EvidenceTimeline []LearningEvidence     `json:"evidenceTimeline"`
}

type LearningEvidence struct {
	ID         string     `json:"id"`
	Kind       string     `json:"kind"`
	ItemID     string     `json:"itemId"`
	OccurredAt time.Time  `json:"occurredAt"`
	ScorePct   *int       `json:"scorePct,omitempty"`
	Mastered   *bool      `json:"mastered,omitempty"`
	DueAt      *time.Time `json:"dueAt,omitempty"`
}

type CoachingNote struct {
	ContractVersion int       `json:"contractVersion"`
	ID              string    `json:"id"`
	LearnerID       string    `json:"learnerId"`
	EducatorID      string    `json:"educatorId"`
	Body            string    `json:"body"`
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"updatedAt"`
}

type EducatorLearnerDetail struct {
	ContractVersion         int              `json:"contractVersion"`
	Learner                 CoachingPeer     `json:"learner"`
	Sharing                 LearnerSharing   `json:"sharing"`
	Assignments             []Assignment     `json:"assignments"`
	AssignmentsNextCursor   string           `json:"assignmentsNextCursor,omitempty"`
	Snapshot                *LearnerSnapshot `json:"snapshot,omitempty"`
	CoachingNotes           []CoachingNote   `json:"coachingNotes"`
	CoachingNotesNextCursor string           `json:"coachingNotesNextCursor,omitempty"`
}

type LearningEvent struct {
	ContractVersion int       `json:"contractVersion"`
	EventID         string    `json:"eventId"`
	SessionID       string    `json:"sessionId"`
	OccurredAt      time.Time `json:"occurredAt"`
	ItemID          string    `json:"itemId"`
	SkillIDs        []string  `json:"skillIds"`
	Source          string    `json:"source"`
	ContentVersion  string    `json:"contentVersion"`
	// Required on learning_event attempts — never omit false (omitempty dropped
	// it and the API answered 400 "correct is required" on non-success events).
	Correct                *bool    `json:"correct"`
	ScorePct               *float64 `json:"scorePct,omitempty"`
	DurationMs             *int     `json:"durationMs,omitempty"`
	Confidence             *int     `json:"confidence,omitempty"`
	HintCount              *int     `json:"hintCount,omitempty"`
	HintLevelReached       *int     `json:"hintLevelReached,omitempty"`
	TestRunCount           *int     `json:"testRunCount,omitempty"`
	IdleMs                 *int     `json:"idleMs,omitempty"`
	RecommendationID       string   `json:"recommendationId,omitempty"`
	RecommendationAction   string   `json:"recommendationAction,omitempty"`
	RecommendationFeedback string   `json:"recommendationFeedback,omitempty"`
	PolicyVersion          string   `json:"policyVersion"`
}

type learningEventDetail struct {
	LearningEvent LearningEvent `json:"learningEvent"`
}

// maxLearningEventStringLen bounds the free-form ids copied verbatim into the
// canonical detail jsonb.
const maxLearningEventStringLen = 200

var learningEventSources = map[string]bool{
	"lesson": true, "practice": true, "quiz": true, "run": true,
	"reflect": true, "review": true, "checkpoint": true, "recommendation": true,
}

var recommendationFeedbackValues = map[string]bool{
	"helpful": true, "not_helpful": true, "too_easy": true, "too_hard": true,
}

var recommendationActionValues = map[string]bool{
	"impression": true, "started": true, "dismissed": true, "feedback": true,
}

func normalizeLearningEventAttempt(attempt AttemptDTO) (AttemptDTO, error) {
	var detail learningEventDetail
	if err := json.Unmarshal(attempt.Detail, &detail); err != nil {
		return AttemptDTO{}, errors.New("invalid learning event detail")
	}
	event := detail.LearningEvent
	if event.ContractVersion != LearningContractVersion {
		return AttemptDTO{}, errors.New("unsupported learning event version")
	}
	if strings.TrimSpace(event.EventID) == "" || event.EventID != attempt.ID {
		return AttemptDTO{}, errors.New("learning event id mismatch")
	}
	if _, err := database.ParseUUID(event.EventID); err != nil {
		return AttemptDTO{}, errors.New("learning event id must be a UUID")
	}
	// attempt.ProblemID arrives canonicalised (normalizeAttempt), so the event
	// is compared, and stored, under the same canonical item id.
	if strings.TrimSpace(event.ItemID) == "" || canonicalItemID(event.ItemID) != attempt.ProblemID {
		return AttemptDTO{}, errors.New("learning event item mismatch")
	}
	event.ItemID = attempt.ProblemID
	if strings.TrimSpace(event.SessionID) == "" || event.OccurredAt.IsZero() ||
		strings.TrimSpace(event.ContentVersion) == "" || strings.TrimSpace(event.PolicyVersion) == "" {
		return AttemptDTO{}, errors.New("learning event is missing required fields")
	}
	for _, field := range []string{event.SessionID, event.ContentVersion, event.PolicyVersion, event.RecommendationID} {
		if len(field) > maxLearningEventStringLen {
			return AttemptDTO{}, errors.New("learning event field too long")
		}
	}
	if !learningEventSources[event.Source] {
		return AttemptDTO{}, fmt.Errorf("unsupported learning event source %q", event.Source)
	}
	if len(event.SkillIDs) > 50 {
		return AttemptDTO{}, errors.New("too many learning event skills")
	}
	for _, skillID := range event.SkillIDs {
		if id := strings.TrimSpace(skillID); id == "" || len(id) > 200 {
			return AttemptDTO{}, errors.New("invalid learning event skill")
		}
	}
	if event.ScorePct != nil && (*event.ScorePct < 0 || *event.ScorePct > 100) {
		return AttemptDTO{}, errors.New("invalid learning event score")
	}
	if event.DurationMs != nil && (*event.DurationMs < 0 || *event.DurationMs > maxAttemptDuration) {
		return AttemptDTO{}, errors.New("invalid learning event duration")
	}
	if event.Confidence != nil && (*event.Confidence < 1 || *event.Confidence > 5) {
		return AttemptDTO{}, errors.New("invalid learning event confidence")
	}
	if event.HintCount != nil && (*event.HintCount < 0 || *event.HintCount > 100) {
		return AttemptDTO{}, errors.New("invalid learning event hint count")
	}
	if event.HintLevelReached != nil && (*event.HintLevelReached < 0 || *event.HintLevelReached > 3) {
		return AttemptDTO{}, errors.New("invalid learning event hint level")
	}
	if event.TestRunCount != nil && (*event.TestRunCount < 0 || *event.TestRunCount > 10_000) {
		return AttemptDTO{}, errors.New("invalid learning event test run count")
	}
	if event.IdleMs != nil && (*event.IdleMs < 0 || *event.IdleMs > 24*60*60*1000) {
		return AttemptDTO{}, errors.New("invalid learning event idle time")
	}
	if event.RecommendationFeedback != "" && !recommendationFeedbackValues[event.RecommendationFeedback] {
		return AttemptDTO{}, errors.New("invalid recommendation feedback")
	}
	if event.RecommendationAction != "" && !recommendationActionValues[event.RecommendationAction] {
		return AttemptDTO{}, errors.New("invalid recommendation action")
	}

	if event.Correct == nil {
		return AttemptDTO{}, errors.New("learning event correct is required")
	}
	// Bound client clocks: far-future is pulled back to now (one fast device
	// clock used to 400 the whole queued batch); far-past falls back to ingest
	// time so forged history cannot reorder FSRS.
	now := time.Now().UTC()
	occurred := event.OccurredAt.UTC()
	if occurred.After(now.Add(maxSyncClockSkew)) {
		occurred = now
	}
	if occurred.Before(now.Add(-maxEventOccurredPast)) {
		occurred = now
	}
	event.OccurredAt = occurred
	canonical, err := json.Marshal(learningEventDetail{LearningEvent: event})
	if err != nil {
		return AttemptDTO{}, err
	}
	attempt.Detail = canonical
	attempt.DurationMs = event.DurationMs
	attempt.Correct = *event.Correct
	return attempt, nil
}

type RecommendationReasonCode string

// Server-emitted recommendation reason codes. Guest/local fallbacks may still
// use other strings; the API only produces the two below.
const (
	RecommendationOverdueReview RecommendationReasonCode = "overdue_review"
	RecommendationWeakSkill     RecommendationReasonCode = "weak_skill"
	// RecommendationCoverage is the session-generator PadML rank key
	// ("coverage:"+itemId) used by SessionPolicyLearned.
	RecommendationCoverage RecommendationReasonCode = "coverage"
)

type LearningRecommendation struct {
	ContractVersion int                      `json:"contractVersion"`
	ID              string                   `json:"id"`
	ItemID          string                   `json:"itemId"`
	Title           string                   `json:"title"`
	ReasonCode      RecommendationReasonCode `json:"reasonCode"`
	Reason          string                   `json:"reason"`
	PolicyVersion   string                   `json:"policyVersion"`
	Dismissible     bool                     `json:"dismissible"`
	FeedbackOptions []string                 `json:"feedbackOptions"`
}
