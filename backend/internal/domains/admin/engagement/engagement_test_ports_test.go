//go:build integration && !no_learn

package engagement

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

func testOwnershipPorts(pool *pgxpool.Pool) OwnershipPorts {
	return OwnershipPorts{
		Profiles:   testProfileAdapter{pool},
		Auth:       testAuthAdapter{pool},
		Billing:    testBillingAdapter{pool},
		Scheduling: testSchedulingAdapter{pool},
		Interviews: testInterviewAdapter{pool},
		Feedback:   testFeedbackAdapter{pool},
		Content:    testContentAdapter{pool},
		Learning:   testLearningAdapter{pool},
		Prep:       testPrepAdapter{pool},
		Reminders:  testRemindersAdapter{pool},
		Outbox:     testOutboxAdapter{pool},
	}
}

type testProfileAdapter struct{ pool *pgxpool.Pool }

func (a testProfileAdapter) TestProfileIDs(ctx context.Context) ([]string, error) {
	return profile.EngagementTestProfileIDs(ctx, a.pool)
}
func (a testProfileAdapter) MetaByIDs(ctx context.Context, ids []string) (map[string]ProfileMeta, error) {
	rows, err := profile.EngagementProfileMetaByIDs(ctx, a.pool, ids)
	if err != nil {
		return nil, err
	}
	plans, err := billing.AccountPlanIDsByIDs(ctx, a.pool, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]ProfileMeta, len(rows))
	for id, m := range rows {
		out[id] = ProfileMeta{IsTest: m.IsTest, IsAnonymous: m.IsAnonymous, PlanID: plans[id], CreatedAt: m.CreatedAt}
	}
	return out, nil
}
func (a testProfileAdapter) SignupStats(ctx context.Context, from, to, prevFrom time.Time) (SignupStats, error) {
	st, err := profile.QueryEngagementSignupStats(ctx, a.pool, from, to, prevFrom)
	return SignupStats{RegisteredUsers: st.RegisteredUsers, NewUsers: st.NewUsers, PreviousNewUsers: st.PreviousNewUsers}, err
}
func (a testProfileAdapter) CountInactiveBefore(ctx context.Context, cutoff time.Time, activeIDs []string) (int, error) {
	return profile.CountInactiveNonTestProfilesBefore(ctx, a.pool, cutoff, activeIDs)
}
func (a testProfileAdapter) ListNewProfiles(ctx context.Context, from, to time.Time) ([]NewProfile, error) {
	rows, err := profile.ListNewNonTestProfiles(ctx, a.pool, from, to)
	out := make([]NewProfile, len(rows))
	for i, r := range rows {
		out[i] = NewProfile{ID: r.ID, CreatedAt: r.CreatedAt}
	}
	return out, err
}
func (a testProfileAdapter) DailySignups(ctx context.Context, from, to time.Time) (map[string]int, error) {
	return profile.DailyNonTestSignups(ctx, a.pool, from, to)
}
func (a testProfileAdapter) ListCohortProfiles(ctx context.Context, since, to time.Time) ([]CohortProfile, error) {
	rows, err := profile.ListCohortProfiles(ctx, a.pool, since, to)
	out := make([]CohortProfile, len(rows))
	for i, r := range rows {
		out[i] = CohortProfile{ID: r.ID, CreatedAt: r.CreatedAt, Week: r.Week}
	}
	return out, err
}
func (a testProfileAdapter) ActiveEmailEligibilityByIDs(ctx context.Context, ids []string) (map[string]EmailEligibility, error) {
	rows, err := profile.ActiveEmailEligibilityByIDs(ctx, a.pool, ids)
	out := make(map[string]EmailEligibility, len(rows))
	for id, r := range rows {
		out[id] = EmailEligibility{ID: r.ID, Email: r.Email, EmailVerified: r.EmailVerified}
	}
	return out, err
}
func (a testProfileAdapter) ListEmailAccountsForMetrics(ctx context.Context) ([]EmailEligibility, error) {
	rows, err := profile.ListEmailAccountsForMetrics(ctx, a.pool)
	out := make([]EmailEligibility, len(rows))
	for i, r := range rows {
		out[i] = EmailEligibility{ID: r.ID, Email: r.Email, EmailVerified: r.EmailVerified}
	}
	return out, err
}

type testAuthAdapter struct{ pool *pgxpool.Pool }

func (a testAuthAdapter) VerifiedEmailIdentitiesByPairs(ctx context.Context, profileIDs, emails []string) (map[string]bool, error) {
	return auth.VerifiedEmailIdentitiesByPairs(ctx, a.pool, profileIDs, emails)
}

type testBillingAdapter struct{ pool *pgxpool.Pool }

func (a testBillingAdapter) ListPlanCatalogFeatures(ctx context.Context) ([]PlanCatalogEntry, error) {
	rows, err := billing.ListPlanCatalogFeatures(ctx, a.pool)
	out := make([]PlanCatalogEntry, len(rows))
	for i, r := range rows {
		out[i] = PlanCatalogEntry{ID: r.ID, Features: r.Features}
	}
	return out, err
}

type testSchedulingAdapter struct{ pool *pgxpool.Pool }

func (a testSchedulingAdapter) SchedulingStats(ctx context.Context, testProfileIDs []string, from, to, now time.Time) (EngagementScheduling, error) {
	st, err := calendly.EngagementSchedulingStats(ctx, a.pool, testProfileIDs, from, to, now)
	return EngagementScheduling{
		BookingsCreated: st.BookingsCreated, BookingsCompleted: st.BookingsCompleted,
		BookingsDue: st.BookingsDue, BookingsCanceled: st.BookingsCanceled,
		NoShows: st.NoShows, UpcomingConfirmed: st.UpcomingConfirmed,
		UniqueKnownBookers: st.UniqueKnownBookers, ReturningKnownBookers: st.ReturningKnownBookers,
	}, err
}

type testInterviewAdapter struct{ pool *pgxpool.Pool }

func (a testInterviewAdapter) SessionMetrics(ctx context.Context, testProfileIDs []string, from, to time.Time) ([]SessionMetricRow, error) {
	rows, err := interview.EngagementSessionMetricsQuery(ctx, a.pool, testProfileIDs, from, to)
	out := make([]SessionMetricRow, len(rows))
	for i, r := range rows {
		out[i] = SessionMetricRow{Purpose: r.Purpose, Metrics: EngagementSessionMetrics{
			Created: r.Created, Ended: r.Ended, SessionsJoined: r.SessionsJoined,
			UniqueParticipants: r.UniqueParticipants, SessionsWithTwoOrMore: r.SessionsWithTwoOrMore,
			RepeatParticipants: r.RepeatParticipants, AverageEndedMinutes: r.AverageEndedMinutes,
		}}
	}
	return out, err
}

type testFeedbackAdapter struct{ pool *pgxpool.Pool }

func toTestFeedbackFilter(f FeedbackFilter) feedback.EngagementFeedbackFilter {
	return feedback.EngagementFeedbackFilter{From: f.From, To: f.To, PreviousFrom: f.PreviousFrom, ProblemID: f.ProblemID, PlanID: f.PlanID, Pattern: f.Pattern}
}
func (a testFeedbackAdapter) Totals(ctx context.Context, f FeedbackFilter) (FeedbackTotals, error) {
	t, err := feedback.EngagementFeedbackTotalsQuery(ctx, a.pool, toTestFeedbackFilter(f))
	return FeedbackTotals{Total: t.Total, PreviousTotal: t.PreviousTotal, Critical: t.Critical, Unresolved: t.Unresolved}, err
}
func (a testFeedbackAdapter) Kinds(ctx context.Context, f FeedbackFilter) ([]FeedbackCount, error) {
	rows, err := feedback.EngagementFeedbackKindsQuery(ctx, a.pool, toTestFeedbackFilter(f))
	out := make([]FeedbackCount, len(rows))
	for i, r := range rows {
		out[i] = FeedbackCount{Label: r.Label, Count: r.Count}
	}
	return out, err
}
func (a testFeedbackAdapter) Records(ctx context.Context, f FeedbackFilter) ([]FeedbackRecord, error) {
	rows, err := feedback.EngagementFeedbackRecordsQuery(ctx, a.pool, toTestFeedbackFilter(f))
	out := make([]FeedbackRecord, len(rows))
	for i, r := range rows {
		out[i] = FeedbackRecord{ID: r.ID, Reference: r.Reference, Kind: r.Kind, Severity: r.Severity, Status: r.Status, TargetType: r.TargetType, TargetID: r.TargetID, TargetLabel: r.TargetLabel, Subject: r.Subject, Message: r.Message, Tags: r.Tags, CreatedAt: r.CreatedAt}
	}
	return out, err
}
func (a testFeedbackAdapter) Issues(ctx context.Context, f FeedbackFilter) ([]FeedbackIssue, error) {
	rows, err := feedback.EngagementFeedbackIssuesQuery(ctx, a.pool, toTestFeedbackFilter(f))
	out := make([]FeedbackIssue, len(rows))
	for i, r := range rows {
		out[i] = FeedbackIssue{ID: r.ID, Reference: r.Reference, Kind: r.Kind, Severity: r.Severity, Status: r.Status, Target: r.Target, Reports: r.Reports}
	}
	return out, err
}
func (a testFeedbackAdapter) DailyCounts(ctx context.Context, from, to time.Time) (map[string]int, error) {
	return feedback.EngagementDailyFeedbackCounts(ctx, a.pool, from, to)
}

type testContentAdapter struct{ pool *pgxpool.Pool }

func (a testContentAdapter) ProblemIDsByTag(ctx context.Context, tagID string) ([]string, error) {
	return content.ProblemIDsByTag(ctx, a.pool, tagID)
}
func (a testContentAdapter) ProblemTagsForProblems(ctx context.Context, problemIDs, tagFilter []string) (map[string][]string, error) {
	return content.ProblemTagsForProblems(ctx, a.pool, problemIDs, tagFilter)
}
func (a testContentAdapter) PublishedMemoryRoomIDs(ctx context.Context, problemID, tagID string) ([]string, error) {
	return content.PublishedMemoryRoomIDs(ctx, a.pool, problemID, tagID)
}

type testLearningAdapter struct{ pool *pgxpool.Pool }

func (a testLearningAdapter) ActivityDaysInRange(ctx context.Context, from, to time.Time) ([]ActivityDay, error) {
	rows, err := learning.EngagementActivityDaysInRange(ctx, a.pool, from, to)
	out := make([]ActivityDay, len(rows))
	for i, r := range rows {
		out[i] = ActivityDay{ProfileID: r.ProfileID, Day: r.Day, Kind: r.Kind, FirstAt: r.FirstAt}
	}
	return out, err
}
func (a testLearningAdapter) CohortActivityDays(ctx context.Context, minDay, to time.Time) ([]ActivityDay, error) {
	rows, err := learning.EngagementCohortActivityDays(ctx, a.pool, minDay, to)
	out := make([]ActivityDay, len(rows))
	for i, r := range rows {
		out[i] = ActivityDay{ProfileID: r.ProfileID, Day: r.Day, Kind: r.Kind, FirstAt: r.FirstAt}
	}
	return out, err
}
func (a testLearningAdapter) ActivityProfileIDsAfter(ctx context.Context, profileIDs []string, afterTimes []time.Time, to time.Time) (map[string]bool, error) {
	return learning.EngagementActivityProfileIDsAfter(ctx, a.pool, profileIDs, afterTimes, to)
}
func (a testLearningAdapter) VerifiedSolves(ctx context.Context, testProfileIDs []string, from, to time.Time, problemID string) ([]VerifiedSolve, error) {
	rows, err := learning.EngagementVerifiedSolves(ctx, a.pool, testProfileIDs, from, to, problemID)
	out := make([]VerifiedSolve, len(rows))
	for i, r := range rows {
		out[i] = VerifiedSolve{ProfileID: r.ProfileID, ProblemID: r.ProblemID, ConsumedAt: r.ConsumedAt}
	}
	return out, err
}
func (a testLearningAdapter) SubmissionStatsByProblem(ctx context.Context, testProfileIDs []string, from, to time.Time, problemID string, allowedProblemIDs []string, filterByAllowed bool) (map[string]SubmissionStats, error) {
	rows, err := learning.EngagementSubmissionStatsByProblem(ctx, a.pool, testProfileIDs, from, to, problemID, allowedProblemIDs, filterByAllowed)
	out := make(map[string]SubmissionStats, len(rows))
	for k, v := range rows {
		out[k] = SubmissionStats{Attempts: v.Attempts, ReportedPasses: v.ReportedPasses, Failed: v.Failed}
	}
	return out, err
}
func (a testLearningAdapter) SubmissionCountsBefore(ctx context.Context, from time.Time, profileIDs, problemIDs []string, solvedAts []time.Time) ([]int, error) {
	return learning.EngagementSubmissionCountsBefore(ctx, a.pool, from, profileIDs, problemIDs, solvedAts)
}
func (a testLearningAdapter) SubmissionFollowedOpeners(ctx context.Context, to time.Time, profileIDs, problemIDs []string, firstOpens []time.Time) ([]bool, error) {
	return learning.EngagementSubmissionFollowedOpeners(ctx, a.pool, to, profileIDs, problemIDs, firstOpens)
}

type testPrepAdapter struct{ pool *pgxpool.Pool }

func (a testPrepAdapter) ListPublishedTemplates(ctx context.Context) ([]PlanTemplate, error) {
	rows, err := prep.ListPublishedPlanTemplates(ctx, a.pool)
	out := make([]PlanTemplate, len(rows))
	for i, r := range rows {
		out[i] = PlanTemplate{ID: r.ID, Title: r.Title}
	}
	return out, err
}
func (a testPrepAdapter) ListPrepPlans(ctx context.Context, to time.Time, planIDFilter string) ([]PrepPlanRow, error) {
	rows, err := prep.ListEngagementPrepPlans(ctx, a.pool, to, planIDFilter)
	out := make([]PrepPlanRow, len(rows))
	for i, r := range rows {
		out[i] = PrepPlanRow{ID: r.ID, OwnerProfileID: r.OwnerProfileID, SourceTemplateID: r.SourceTemplateID, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt, ItemIDs: r.ItemIDs, ItemCount: r.ItemCount, CompletedItems: r.CompletedItems}
	}
	return out, err
}

type testRemindersAdapter struct{ pool *pgxpool.Pool }

func (a testRemindersAdapter) ListProductUpdatePreferences(ctx context.Context, cursor *string, limit int) ([]ProductUpdatePref, error) {
	rows, err := reminders.ListProductUpdatePreferences(ctx, a.pool, cursor, limit)
	out := make([]ProductUpdatePref, len(rows))
	for i, r := range rows {
		out[i] = ProductUpdatePref{ProfileID: r.ProfileID, UnsubscribeToken: r.UnsubscribeToken, Timezone: r.Timezone}
	}
	return out, err
}
func (a testRemindersAdapter) CountEmailSubscribers(ctx context.Context, eligibleProfileIDs []string) (int, int, int, error) {
	return reminders.CountEngagementEmailSubscribers(ctx, a.pool, eligibleProfileIDs)
}
func (a testRemindersAdapter) ListPreferenceTransitions(ctx context.Context, from, to time.Time) ([]EmailPreferenceTransition, error) {
	rows, err := reminders.ListEmailPreferenceTransitions(ctx, a.pool, from, to)
	out := make([]EmailPreferenceTransition, len(rows))
	for i, r := range rows {
		out[i] = EmailPreferenceTransition{ProfileID: r.ProfileID, Category: r.Category, OptIns: r.OptIns, OptOuts: r.OptOuts, Unsubscribes: r.Unsubscribes}
	}
	return out, err
}

type testOutboxAdapter struct{ pool *pgxpool.Pool }

func (a testOutboxAdapter) ProductUpdateCampaignStats(ctx context.Context, dedupeKeys []string) (map[string]CampaignDeliveryCounts, error) {
	rows, err := notificationemail.ProductUpdateCampaignStats(ctx, a.pool, dedupeKeys)
	out := make(map[string]CampaignDeliveryCounts, len(rows))
	for k, v := range rows {
		out[k] = CampaignDeliveryCounts{Recipients: v.Recipients, Delivered: v.Delivered}
	}
	return out, err
}
func (a testOutboxAdapter) DeliveryMetricsByEvent(ctx context.Context, events []string, from, to time.Time) (map[string]EventDeliveryMetrics, error) {
	rows, err := notificationemail.DeliveryMetricsByEvent(ctx, a.pool, events, from, to)
	out := make(map[string]EventDeliveryMetrics, len(rows))
	for k, v := range rows {
		out[k] = EventDeliveryMetrics{Delivered: v.Delivered, Failed: v.Failed, Suppressed: v.Suppressed}
	}
	return out, err
}
