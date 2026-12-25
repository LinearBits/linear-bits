package engagement

import (
	"context"
	"fmt"
	"time"
)

// Exported aliases for unexported report DTOs so composition-root adapters
// wire owner ports cleanly without duplicating field definitions.
type (
	EngagementScheduling     = engagementScheduling
	EngagementSessionMetrics = engagementSessionMetrics
	FeedbackCount            = feedbackCount
	FeedbackRecord           = feedbackRecord
	FeedbackIssue            = feedbackIssue
)

// ProfileMeta holds profile attributes engagement reports join on.
type ProfileMeta struct {
	IsTest      bool
	IsAnonymous bool
	PlanID      string
	CreatedAt   time.Time
}

// SignupStats holds non-test, non-anonymous signup counts for a report window.
type SignupStats struct {
	RegisteredUsers  int
	NewUsers         int
	PreviousNewUsers int
}

// NewProfile holds a non-test, non-anonymous profile created inside the window.
type NewProfile struct {
	ID        string
	CreatedAt time.Time
}

// CohortProfile holds a cohort member's creation time and UTC cohort week.
type CohortProfile struct {
	ID        string
	CreatedAt time.Time
	Week      string
}

// EmailEligibility holds verification attributes for email metrics and campaign fanout.
type EmailEligibility struct {
	ID            string
	Email         string
	EmailVerified bool
}

// ProfilePort reads identity.users through identity/profile.
type ProfilePort interface {
	TestProfileIDs(ctx context.Context) ([]string, error)
	MetaByIDs(ctx context.Context, ids []string) (map[string]ProfileMeta, error)
	SignupStats(ctx context.Context, from, to, prevFrom time.Time) (SignupStats, error)
	CountInactiveBefore(ctx context.Context, cutoff time.Time, activeIDs []string) (int, error)
	ListNewProfiles(ctx context.Context, from, to time.Time) ([]NewProfile, error)
	DailySignups(ctx context.Context, from, to time.Time) (map[string]int, error)
	ListCohortProfiles(ctx context.Context, since, to time.Time) ([]CohortProfile, error)
	ActiveEmailEligibilityByIDs(ctx context.Context, ids []string) (map[string]EmailEligibility, error)
	ListEmailAccountsForMetrics(ctx context.Context) ([]EmailEligibility, error)
}

// AuthIdentityPort reads identity.auth_identities through identity/auth.
type AuthIdentityPort interface {
	VerifiedEmailIdentitiesByPairs(ctx context.Context, profileIDs, emails []string) (map[string]bool, error)
}

// PlanCatalogEntry holds a plan ID and its entitled feature keys.
type PlanCatalogEntry struct {
	ID       string
	Features []string
}

// BillingPort reads billing.plan_catalog through commerce/billing.
type BillingPort interface {
	ListPlanCatalogFeatures(ctx context.Context) ([]PlanCatalogEntry, error)
}

// SchedulingPort reads collab.appointments through career/calendly.
type SchedulingPort interface {
	SchedulingStats(ctx context.Context, testProfileIDs []string, from, to, now time.Time) (engagementScheduling, error)
}

// SessionMetricRow holds study or interview session aggregates from career/interview.
type SessionMetricRow struct {
	Purpose string
	Metrics engagementSessionMetrics
}

// InterviewPort reads collab.interview_sessions and interview_participants through career/interview.
type InterviewPort interface {
	SessionMetrics(ctx context.Context, testProfileIDs []string, from, to time.Time) ([]SessionMetricRow, error)
}

// FeedbackFilter scopes product_feedback ticket queries through enterprise/feedback.
type FeedbackFilter struct {
	From         time.Time
	To           time.Time
	PreviousFrom time.Time
	ProblemID    string
	PlanID       string
	Pattern      string
}

// FeedbackTotals holds summary counts from enterprise/feedback.
type FeedbackTotals struct {
	Total         int
	PreviousTotal int
	Critical      int
	Unresolved    int
}

// FeedbackPort reads platform.feedback_tickets through enterprise/feedback.
type FeedbackPort interface {
	Totals(ctx context.Context, f FeedbackFilter) (FeedbackTotals, error)
	Kinds(ctx context.Context, f FeedbackFilter) ([]feedbackCount, error)
	Records(ctx context.Context, f FeedbackFilter) ([]feedbackRecord, error)
	Issues(ctx context.Context, f FeedbackFilter) ([]feedbackIssue, error)
	DailyCounts(ctx context.Context, from, to time.Time) (map[string]int, error)
}

// ContentPort reads learn.problem_tags, memory_room_specs, and items through learning/content.
type ContentPort interface {
	ProblemIDsByTag(ctx context.Context, tagID string) ([]string, error)
	ProblemTagsForProblems(ctx context.Context, problemIDs, tagFilter []string) (map[string][]string, error)
	PublishedMemoryRoomIDs(ctx context.Context, problemID, tagID string) ([]string, error)
}

// ActivityDay holds one learning_activity_days row from learning/learning.
type ActivityDay struct {
	ProfileID string
	Day       string
	Kind      string
	FirstAt   time.Time
}

// VerifiedSolve holds one consumed learning_run_challenges row from learning/learning.
type VerifiedSolve struct {
	ProfileID  string
	ProblemID  string
	ConsumedAt time.Time
}

// SubmissionStats holds per-problem submission counts from learning/learning.
type SubmissionStats struct {
	Attempts       int
	ReportedPasses int
	Failed         int
}

// LearningPort reads learning_activity_days, learning_run_challenges, and
// problem_submissions through learning/learning.
type LearningPort interface {
	ActivityDaysInRange(ctx context.Context, from, to time.Time) ([]ActivityDay, error)
	CohortActivityDays(ctx context.Context, minDay, to time.Time) ([]ActivityDay, error)
	ActivityProfileIDsAfter(ctx context.Context, profileIDs []string, afterTimes []time.Time, to time.Time) (map[string]bool, error)
	VerifiedSolves(ctx context.Context, testProfileIDs []string, from, to time.Time, problemID string) ([]VerifiedSolve, error)
	SubmissionStatsByProblem(ctx context.Context, testProfileIDs []string, from, to time.Time, problemID string, allowedProblemIDs []string, filterByAllowed bool) (map[string]SubmissionStats, error)
	SubmissionCountsBefore(ctx context.Context, from time.Time, profileIDs, problemIDs []string, solvedAts []time.Time) ([]int, error)
	SubmissionFollowedOpeners(ctx context.Context, to time.Time, profileIDs, problemIDs []string, firstOpens []time.Time) ([]bool, error)
}

// PlanTemplate holds published template metadata from learning/prep.
type PlanTemplate struct {
	ID    string
	Title string
}

// PrepPlanRow holds a template-derived prep plan rollup from learning/prep.
type PrepPlanRow struct {
	ID               string
	OwnerProfileID   string
	SourceTemplateID string
	CreatedAt        time.Time
	UpdatedAt        time.Time
	ItemIDs          []string
	ItemCount        int
	CompletedItems   int
}

// PrepPort reads learn.plan_templates, prep_plans, and prep_plan_items through learning/prep.
type PrepPort interface {
	ListPublishedTemplates(ctx context.Context) ([]PlanTemplate, error)
	ListPrepPlans(ctx context.Context, to time.Time, planIDFilter string) ([]PrepPlanRow, error)
}

// ProductUpdatePref holds an opted-in learner preference row from learning/reminders.
type ProductUpdatePref struct {
	ProfileID        string
	UnsubscribeToken string
	Timezone         string
}

// EmailPreferenceTransition holds per-profile, per-category transition counts.
type EmailPreferenceTransition struct {
	ProfileID    string
	Category     string
	OptIns       int
	OptOuts      int
	Unsubscribes int
}

// RemindersPort reads learning email preference tables through learning/reminders.
type RemindersPort interface {
	ListProductUpdatePreferences(ctx context.Context, cursor *string, limit int) ([]ProductUpdatePref, error)
	CountEmailSubscribers(ctx context.Context, eligibleProfileIDs []string) (productUpdates, progressSummary, reviewDigest int, err error)
	ListPreferenceTransitions(ctx context.Context, from, to time.Time) ([]EmailPreferenceTransition, error)
}

// CampaignDeliveryCounts holds queued and delivered counts per campaign dedupe key.
type CampaignDeliveryCounts struct {
	Recipients int
	Delivered  int
}

// EventDeliveryMetrics holds delivery counts per event within a report window.
type EventDeliveryMetrics struct {
	Delivered  int
	Failed     int
	Suppressed int
}

// OutboxStatsPort reads platform.notification_email_outbox through platform/notificationemail.
type OutboxStatsPort interface {
	ProductUpdateCampaignStats(ctx context.Context, dedupeKeys []string) (map[string]CampaignDeliveryCounts, error)
	DeliveryMetricsByEvent(ctx context.Context, events []string, from, to time.Time) (map[string]EventDeliveryMetrics, error)
}

// OwnershipPorts groups all cross-domain single-owner ports used by engagement.
type OwnershipPorts struct {
	Profiles   ProfilePort
	Auth       AuthIdentityPort
	Billing    BillingPort
	Scheduling SchedulingPort
	Interviews InterviewPort
	Feedback   FeedbackPort
	Content    ContentPort
	Learning   LearningPort
	Prep       PrepPort
	Reminders  RemindersPort
	Outbox     OutboxStatsPort
}

// WithOwnershipPorts wires cross-domain single-owner ports into Handler.
func WithOwnershipPorts(ports OwnershipPorts) HandlerOption {
	return func(h *Handler) { h.ports = ports }
}

func (h *Handler) requirePort(name string, ok bool) error {
	if h == nil || !ok {
		return fmt.Errorf("engagement port %s is not configured", name)
	}
	return nil
}

func (h *Handler) loadTestProfileIDs(ctx context.Context) ([]string, map[string]bool, error) {
	if err := h.requirePort("profiles", h.ports.Profiles != nil); err != nil {
		return nil, nil, err
	}
	ids, err := h.ports.Profiles.TestProfileIDs(ctx)
	if err != nil {
		return nil, nil, err
	}
	set := make(map[string]bool, len(ids))
	for _, id := range ids {
		set[id] = true
	}
	return ids, set, nil
}

func (h *Handler) loadProfileMetaMap(ctx context.Context, idSets ...map[string]bool) (map[string]ProfileMeta, error) {
	if err := h.requirePort("profiles", h.ports.Profiles != nil); err != nil {
		return nil, err
	}
	seen := map[string]bool{}
	ids := []string{}
	for _, s := range idSets {
		for id := range s {
			if id != "" && !seen[id] {
				seen[id] = true
				ids = append(ids, id)
			}
		}
	}
	return h.ports.Profiles.MetaByIDs(ctx, ids)
}

func (h *Handler) loadPatternProblemIDs(ctx context.Context, pattern string) ([]string, error) {
	if pattern == "" {
		return []string{}, nil
	}
	if err := h.requirePort("content", h.ports.Content != nil); err != nil {
		return nil, err
	}
	return h.ports.Content.ProblemIDsByTag(ctx, pattern)
}

func toSet(ids []string) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = true
	}
	return out
}

func toKeys(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k, ok := range m {
		if ok {
			out = append(out, k)
		}
	}
	return out
}

func filterOutTestProfileIDs(ids map[string]bool, meta map[string]ProfileMeta) map[string]bool {
	out := make(map[string]bool, len(ids))
	for id := range ids {
		if m, ok := meta[id]; ok && !m.IsTest && !m.IsAnonymous {
			out[id] = true
		}
	}
	return out
}
