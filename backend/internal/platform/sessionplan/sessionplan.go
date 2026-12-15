// Package sessionplan holds the pure study-session wire DTOs shared between
// learning, prep, and app composition without domain-to-domain imports.
package sessionplan

type SessionReasonCode string

const (
	SessionReasonWarmup        SessionReasonCode = "warmup"
	SessionReasonOverdueReview SessionReasonCode = "overdue_review"
	SessionReasonWeakSkill     SessionReasonCode = "weak_skill"
	SessionReasonCoverage      SessionReasonCode = "coverage"
	SessionReasonStretch       SessionReasonCode = "stretch"
)

type SessionWarning string

const (
	SessionWarningBudgetClamped   SessionWarning = "budget_clamped"
	SessionWarningFocusUnknown    SessionWarning = "focus_unknown"
	SessionWarningRelaxedRecent   SessionWarning = "relaxed_recent"
	SessionWarningRelaxedLocked   SessionWarning = "relaxed_locked"
	SessionWarningRelaxedMastered SessionWarning = "relaxed_mastered"
	SessionWarningFocusRelaxed    SessionWarning = "focus_relaxed"
	SessionWarningUnderfilled     SessionWarning = "underfilled"
	SessionWarningOverflow        SessionWarning = "overflow"
	SessionWarningPoolExhausted   SessionWarning = "pool_exhausted"
)

type SessionRequest struct {
	BudgetMinutes   int      `json:"budgetMinutes"`
	FocusCategories []string `json:"focusCategories,omitempty"`
	Seed            string   `json:"seed"`
	Now             int64    `json:"now"`
}

type SessionCandidate struct {
	ItemID           string   `json:"itemId"`
	CategoryID       string   `json:"categoryId"`
	Difficulty       string   `json:"difficulty,omitempty"`
	EstimatedMinutes *float64 `json:"estimatedMinutes,omitempty"`
	SkillIDs         []string `json:"skillIds"`
	PrereqItemIDs    []string `json:"prereqItemIds"`
	SortOrder        int      `json:"sortOrder"`
}

type SessionItemProgress struct {
	Attempts      int    `json:"attempts"`
	Mastered      bool   `json:"mastered"`
	LastAttemptAt *int64 `json:"lastAttemptAt,omitempty"`
	LastCorrect   *bool  `json:"lastCorrect,omitempty"`
}

type SessionSignals struct {
	DueReviewItemIDs []string                       `json:"dueReviewItemIds"`
	MasteryBySkill   map[string]int                 `json:"masteryBySkill"`
	ProgressByItem   map[string]SessionItemProgress `json:"progressByItem"`
}

type SessionDraftItem struct {
	ItemID           string            `json:"itemId"`
	CategoryID       string            `json:"categoryId"`
	Difficulty       string            `json:"difficulty"`
	EstimatedMinutes int               `json:"estimatedMinutes"`
	Reason           SessionReasonCode `json:"reason"`
}

type SessionCategoryCoverage struct {
	CategoryID string `json:"categoryId"`
	Count      int    `json:"count"`
}

type SessionDraft struct {
	PolicyVersion    string                    `json:"policyVersion"`
	Seed             string                    `json:"seed"`
	BudgetMinutes    int                       `json:"budgetMinutes"`
	TotalMinutes     int                       `json:"totalMinutes"`
	Items            []SessionDraftItem        `json:"items"`
	CategoryCoverage []SessionCategoryCoverage `json:"categoryCoverage"`
	Warnings         []SessionWarning          `json:"warnings"`
}
