package reminders

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// ProfileCandidate holds narrow eligibility fields read from domains/identity/profile.
type ProfileCandidate struct {
	ID              string
	Email           string
	EmailVerifiedAt *time.Time
	IsAnonymous     bool
	IsTest          bool
	AccountStatus   string
	CreatedAt       time.Time
}

// DigestViewer describes full-library access and signup timestamp for a profile.
type DigestViewer struct {
	FullLibrary bool
	CreatedAt   time.Time
	Found       bool
}

// ProfilePort reads and locks profile state owned by domains/identity/profile.
type ProfilePort interface {
	LockProfileIDTx(ctx context.Context, tx pgx.Tx, id string) (bool, error)
	DripProfilesByIDs(ctx context.Context, ids []string) (map[string]ProfileCandidate, error)
	ActiveRecipientEmailsByIDs(ctx context.Context, ids []string) (map[string]string, error)
	ReviewDigestViewerByID(ctx context.Context, profileID string, now time.Time) (DigestViewer, error)
}

// AuthPort verifies email ownership and freeAccess config via domains/identity/auth.
type AuthPort interface {
	VerifiedEmailIdentityProfileIDs(ctx context.Context, emailsByProfile map[string]string) (map[string]bool, error)
	FreeAccessConfigMatches(ctx context.Context, guestTasteCount int) (bool, error)
}

// CatalogPort checks review problem visibility via domains/learning/content.
type CatalogPort interface {
	AccessibleReviewProblemIDs(ctx context.Context, reviewProblemIDs []string, fullLibrary bool, freeIDs []string) (map[string]bool, error)
}

// ReviewScheduleItem is one row from public.review_schedule.
type ReviewScheduleItem struct {
	ProblemID string
	Due       time.Time
}

// LearnerSignals holds learner-owned signal inputs read from domains/learning/learning.
type LearnerSignals struct {
	Reviews             []ReviewScheduleItem
	LastAttemptAt       *time.Time
	LastProgressAt      *time.Time
	HasJudgedSubmission bool
	ActivityStamps      []time.Time
}

// ProgressActivityStat holds aggregated weekly activity counts.
type ProgressActivityStat struct {
	Runs       int
	Recalls    int
	Rooms      int
	ActiveDays int
}

// LearningPort reads learner activity and review signals owned by domains/learning/learning.
type LearningPort interface {
	LoadProgressActivityStats(ctx context.Context, profileIDs []string, weekStart, weekEnd time.Time) (map[string]ProgressActivityStat, error)
	LoadProgressSolveCounts(ctx context.Context, profileIDs []string, weekStart, weekEnd time.Time) (map[string]int, error)
	LoadDigestLearnerSignals(ctx context.Context, profileID string, now time.Time) (LearnerSignals, error)
}

// ReminderRepositoryOption configures cross-domain ports on ReminderRepository.
type ReminderRepositoryOption func(*ReminderRepository)

// WithReminderProfilePort wires profile locking into ReminderRepository.
func WithReminderProfilePort(port ProfilePort) ReminderRepositoryOption {
	return func(r *ReminderRepository) { r.profiles = port }
}

// ProgressSummaryOption configures cross-domain ports on ProgressSummaryWorker.
type ProgressSummaryOption func(*ProgressSummaryWorker)

// WithProgressSummaryPorts wires profile, auth, and learning ports into ProgressSummaryWorker.
func WithProgressSummaryPorts(profiles ProfilePort, auth AuthPort, learning LearningPort) ProgressSummaryOption {
	return func(w *ProgressSummaryWorker) {
		w.profiles = profiles
		w.auth = auth
		w.learning = learning
	}
}

// WithDigestPorts wires profile, auth, catalog, and learning ports into ReviewDigestWorker.
func WithDigestPorts(profiles ProfilePort, auth AuthPort, catalog CatalogPort, learning LearningPort) ReviewDigestOption {
	return func(w *ReviewDigestWorker) {
		if pg, ok := w.store.(*reviewDigestPostgresStore); ok {
			pg.profiles = profiles
			pg.auth = auth
			pg.catalog = catalog
			pg.learning = learning
		}
	}
}
