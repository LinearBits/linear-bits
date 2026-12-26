package app

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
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
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

func newEngagementOwnershipPorts(db *database.DB) engagement.OwnershipPorts {
	return engagement.OwnershipPorts{
		Profiles:   engProfileAdapter{db: db},
		Auth:       engAuthAdapter{db: db},
		Billing:    engBillingAdapter{db: db},
		Scheduling: engSchedulingAdapter{db: db},
		Interviews: engInterviewAdapter{db: db},
		Feedback:   engFeedbackAdapter{db: db},
		Content:    engContentAdapter{db: db},
		Learning:   engLearningAdapter{db: db},
		Prep:       engPrepAdapter{db: db},
		Reminders:  engRemindersAdapter{db: db},
		Outbox:     engOutboxAdapter{db: db},
	}
}

type engProfileAdapter struct{ db *database.DB }

func (a engProfileAdapter) TestProfileIDs(ctx context.Context) ([]string, error) {
	return profile.EngagementTestProfileIDs(ctx, a.db.Pool())
}

func (a engProfileAdapter) MetaByIDs(ctx context.Context, ids []string) (map[string]engagement.ProfileMeta, error) {
	rows, err := profile.EngagementProfileMetaByIDs(ctx, a.db.Pool(), ids)
	if err != nil {
		return nil, err
	}
	plans, err := billing.AccountPlanIDsByIDs(ctx, a.db.Pool(), ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]engagement.ProfileMeta, len(rows))
	for id, m := range rows {
		out[id] = engagement.ProfileMeta{
			IsTest: m.IsTest, IsAnonymous: m.IsAnonymous, PlanID: plans[id], CreatedAt: m.CreatedAt,
		}
	}
	return out, nil
}

func (a engProfileAdapter) SignupStats(ctx context.Context, from, to, prevFrom time.Time) (engagement.SignupStats, error) {
	st, err := profile.QueryEngagementSignupStats(ctx, a.db.Pool(), from, to, prevFrom)
	return engagement.SignupStats{
		RegisteredUsers: st.RegisteredUsers, NewUsers: st.NewUsers, PreviousNewUsers: st.PreviousNewUsers,
	}, err
}

func (a engProfileAdapter) CountInactiveBefore(ctx context.Context, cutoff time.Time, activeIDs []string) (int, error) {
	return profile.CountInactiveNonTestProfilesBefore(ctx, a.db.Pool(), cutoff, activeIDs)
}

func (a engProfileAdapter) ListNewProfiles(ctx context.Context, from, to time.Time) ([]engagement.NewProfile, error) {
	rows, err := profile.ListNewNonTestProfiles(ctx, a.db.Pool(), from, to)
	if err != nil {
		return nil, err
	}
	out := make([]engagement.NewProfile, len(rows))
	for i, r := range rows {
		out[i] = engagement.NewProfile{ID: r.ID, CreatedAt: r.CreatedAt}
	}
	return out, nil
}

func (a engProfileAdapter) DailySignups(ctx context.Context, from, to time.Time) (map[string]int, error) {
	return profile.DailyNonTestSignups(ctx, a.db.Pool(), from, to)
}

func (a engProfileAdapter) ListCohortProfiles(ctx context.Context, since, to time.Time) ([]engagement.CohortProfile, error) {
	rows, err := profile.ListCohortProfiles(ctx, a.db.Pool(), since, to)
	if err != nil {
		return nil, err
	}
	out := make([]engagement.CohortProfile, len(rows))
	for i, r := range rows {
		out[i] = engagement.CohortProfile{ID: r.ID, CreatedAt: r.CreatedAt, Week: r.Week}
	}
	return out, nil
}

func (a engProfileAdapter) ActiveEmailEligibilityByIDs(ctx context.Context, ids []string) (map[string]engagement.EmailEligibility, error) {
	rows, err := profile.ActiveEmailEligibilityByIDs(ctx, a.db.Pool(), ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]engagement.EmailEligibility, len(rows))
	for id, r := range rows {
		out[id] = engagement.EmailEligibility{ID: r.ID, Email: r.Email, EmailVerified: r.EmailVerified}
	}
	return out, nil
}

func (a engProfileAdapter) ListEmailAccountsForMetrics(ctx context.Context) ([]engagement.EmailEligibility, error) {
	rows, err := profile.ListEmailAccountsForMetrics(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]engagement.EmailEligibility, len(rows))
	for i, r := range rows {
		out[i] = engagement.EmailEligibility{ID: r.ID, Email: r.Email, EmailVerified: r.EmailVerified}
	}
	return out, nil
}

type engAuthAdapter struct{ db *database.DB }

func (a engAuthAdapter) VerifiedEmailIdentitiesByPairs(ctx context.Context, profileIDs, emails []string) (map[string]bool, error) {
	return auth.VerifiedEmailIdentitiesByPairs(ctx, a.db.Pool(), profileIDs, emails)
}

type engBillingAdapter struct{ db *database.DB }

func (a engBillingAdapter) ListPlanCatalogFeatures(ctx context.Context) ([]engagement.PlanCatalogEntry, error) {
	rows, err := billing.ListPlanCatalogFeatures(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]engagement.PlanCatalogEntry, len(rows))
	for i, r := range rows {
		out[i] = engagement.PlanCatalogEntry{ID: r.ID, Features: r.Features}
	}
	return out, nil
}

type engSchedulingAdapter struct{ db *database.DB }

func (a engSchedulingAdapter) SchedulingStats(ctx context.Context, testProfileIDs []string, from, to, now time.Time) (engagement.EngagementScheduling, error) {
	st, err := calendly.EngagementSchedulingStats(ctx, a.db.Pool(), testProfileIDs, from, to, now)
	return engagement.EngagementScheduling{
		BookingsCreated: st.BookingsCreated, BookingsCompleted: st.BookingsCompleted,
		BookingsDue: st.BookingsDue, BookingsCanceled: st.BookingsCanceled,
		NoShows: st.NoShows, UpcomingConfirmed: st.UpcomingConfirmed,
		UniqueKnownBookers: st.UniqueKnownBookers, ReturningKnownBookers: st.ReturningKnownBookers,
	}, err
}

type engInterviewAdapter struct{ db *database.DB }

func (a engInterviewAdapter) SessionMetrics(ctx context.Context, testProfileIDs []string, from, to time.Time) ([]engagement.SessionMetricRow, error) {
	rows, err := interview.EngagementSessionMetricsQuery(ctx, a.db.Pool(), testProfileIDs, from, to)
	if err != nil {
		return nil, err
	}
	out := make([]engagement.SessionMetricRow, len(rows))
	for i, r := range rows {
		out[i] = engagement.SessionMetricRow{
			Purpose: r.Purpose,
			Metrics: engagement.EngagementSessionMetrics{
				Created: r.Created, Ended: r.Ended, SessionsJoined: r.SessionsJoined,
				UniqueParticipants: r.UniqueParticipants, SessionsWithTwoOrMore: r.SessionsWithTwoOrMore,
				RepeatParticipants: r.RepeatParticipants, AverageEndedMinutes: r.AverageEndedMinutes,
			},
		}
	}
	return out, nil
}

type engFeedbackAdapter struct{ db *database.DB }

func toFeedbackFilter(f engagement.FeedbackFilter) feedback.EngagementFeedbackFilter {
	return feedback.EngagementFeedbackFilter{
		From: f.From, To: f.To, PreviousFrom: f.PreviousFrom,
		ProblemID: f.ProblemID, PlanID: f.PlanID, Pattern: f.Pattern,
	}
}

func (a engFeedbackAdapter) Totals(ctx context.Context, f engagement.FeedbackFilter) (engagement.FeedbackTotals, error) {
	t, err := feedback.EngagementFeedbackTotalsQuery(ctx, a.db.Pool(), toFeedbackFilter(f))
	return engagement.FeedbackTotals{
		Total: t.Total, PreviousTotal: t.PreviousTotal, Critical: t.Critical, Unresolved: t.Unresolved,
	}, err
}

func (a engFeedbackAdapter) Kinds(ctx context.Context, f engagement.FeedbackFilter) ([]engagement.FeedbackCount, error) {
	rows, err := feedback.EngagementFeedbackKindsQuery(ctx, a.db.Pool(), toFeedbackFilter(f))
	if err != nil {
		return nil, err
	}
	out := make([]engagement.FeedbackCount, len(rows))
	for i, r := range rows {
		out[i] = engagement.FeedbackCount{Label: r.Label, Count: r.Count}
	}
	return out, nil
}

func (a engFeedbackAdapter) Records(ctx context.Context, f engagement.FeedbackFilter) ([]engagement.FeedbackRecord, error) {
	rows, err := feedback.EngagementFeedbackRecordsQuery(ctx, a.db.Pool(), toFeedbackFilter(f))
	if err != nil {
		return nil, err
	}
	out := make([]engagement.FeedbackRecord, len(rows))
	for i, r := range rows {
		out[i] = engagement.FeedbackRecord{
			ID: r.ID, Reference: r.Reference, Kind: r.Kind, Severity: r.Severity, Status: r.Status,
			TargetType: r.TargetType, TargetID: r.TargetID, TargetLabel: r.TargetLabel,
			Subject: r.Subject, Message: r.Message, Tags: r.Tags, CreatedAt: r.CreatedAt,
		}
	}
	return out, nil
}

func (a engFeedbackAdapter) Issues(ctx context.Context, f engagement.FeedbackFilter) ([]engagement.FeedbackIssue, error) {
	rows, err := feedback.EngagementFeedbackIssuesQuery(ctx, a.db.Pool(), toFeedbackFilter(f))
	if err != nil {
		return nil, err
	}
	out := make([]engagement.FeedbackIssue, len(rows))
	for i, r := range rows {
		out[i] = engagement.FeedbackIssue{
			ID: r.ID, Reference: r.Reference, Kind: r.Kind, Severity: r.Severity,
			Status: r.Status, Target: r.Target, Reports: r.Reports,
		}
	}
	return out, nil
}

func (a engFeedbackAdapter) DailyCounts(ctx context.Context, from, to time.Time) (map[string]int, error) {
	return feedback.EngagementDailyFeedbackCounts(ctx, a.db.Pool(), from, to)
}

type engContentAdapter struct{ db *database.DB }

func (a engContentAdapter) ProblemIDsByTag(ctx context.Context, tagID string) ([]string, error) {
	return content.ProblemIDsByTag(ctx, a.db.Pool(), tagID)
}

func (a engContentAdapter) ProblemTagsForProblems(ctx context.Context, problemIDs, tagFilter []string) (map[string][]string, error) {
	return content.ProblemTagsForProblems(ctx, a.db.Pool(), problemIDs, tagFilter)
}

func (a engContentAdapter) PublishedMemoryRoomIDs(ctx context.Context, problemID, tagID string) ([]string, error) {
	return content.PublishedMemoryRoomIDs(ctx, a.db.Pool(), problemID, tagID)
}

type engLearningAdapter struct{ db *database.DB }

func (a engLearningAdapter) ActivityDaysInRange(ctx context.Context, from, to time.Time) ([]engagement.ActivityDay, error) {
	rows, err := learning.EngagementActivityDaysInRange(ctx, a.db.Pool(), from, to)
	if err != nil {
		return nil, err
	}
	out := make([]engagement.ActivityDay, len(rows))
	for i, r := range rows {
		out[i] = engagement.ActivityDay{ProfileID: r.ProfileID, Day: r.Day, Kind: r.Kind, FirstAt: r.FirstAt}
	}
	return out, nil
}

func (a engLearningAdapter) CohortActivityDays(ctx context.Context, minDay, to time.Time) ([]engagement.ActivityDay, error) {
	rows, err := learning.EngagementCohortActivityDays(ctx, a.db.Pool(), minDay, to)
	if err != nil {
		return nil, err
	}
	out := make([]engagement.ActivityDay, len(rows))
	for i, r := range rows {
		out[i] = engagement.ActivityDay{ProfileID: r.ProfileID, Day: r.Day, Kind: r.Kind, FirstAt: r.FirstAt}
	}
	return out, nil
}

func (a engLearningAdapter) ActivityProfileIDsAfter(ctx context.Context, profileIDs []string, afterTimes []time.Time, to time.Time) (map[string]bool, error) {
	return learning.EngagementActivityProfileIDsAfter(ctx, a.db.Pool(), profileIDs, afterTimes, to)
}

func (a engLearningAdapter) VerifiedSolves(ctx context.Context, testProfileIDs []string, from, to time.Time, problemID string) ([]engagement.VerifiedSolve, error) {
	rows, err := learning.EngagementVerifiedSolves(ctx, a.db.Pool(), testProfileIDs, from, to, problemID)
	if err != nil {
		return nil, err
	}
	out := make([]engagement.VerifiedSolve, len(rows))
	for i, r := range rows {
		out[i] = engagement.VerifiedSolve{ProfileID: r.ProfileID, ProblemID: r.ProblemID, ConsumedAt: r.ConsumedAt}
	}
	return out, nil
}

func (a engLearningAdapter) SubmissionStatsByProblem(ctx context.Context, testProfileIDs []string, from, to time.Time, problemID string, allowedProblemIDs []string, filterByAllowed bool) (map[string]engagement.SubmissionStats, error) {
	rows, err := learning.EngagementSubmissionStatsByProblem(ctx, a.db.Pool(), testProfileIDs, from, to, problemID, allowedProblemIDs, filterByAllowed)
	if err != nil {
		return nil, err
	}
	out := make(map[string]engagement.SubmissionStats, len(rows))
	for k, v := range rows {
		out[k] = engagement.SubmissionStats{Attempts: v.Attempts, ReportedPasses: v.ReportedPasses, Failed: v.Failed}
	}
	return out, nil
}

func (a engLearningAdapter) SubmissionCountsBefore(ctx context.Context, from time.Time, profileIDs, problemIDs []string, solvedAts []time.Time) ([]int, error) {
	return learning.EngagementSubmissionCountsBefore(ctx, a.db.Pool(), from, profileIDs, problemIDs, solvedAts)
}

func (a engLearningAdapter) SubmissionFollowedOpeners(ctx context.Context, to time.Time, profileIDs, problemIDs []string, firstOpens []time.Time) ([]bool, error) {
	return learning.EngagementSubmissionFollowedOpeners(ctx, a.db.Pool(), to, profileIDs, problemIDs, firstOpens)
}

type engPrepAdapter struct{ db *database.DB }

func (a engPrepAdapter) ListPublishedTemplates(ctx context.Context) ([]engagement.PlanTemplate, error) {
	rows, err := prep.ListPublishedPlanTemplates(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]engagement.PlanTemplate, len(rows))
	for i, r := range rows {
		out[i] = engagement.PlanTemplate{ID: r.ID, Title: r.Title}
	}
	return out, nil
}

func (a engPrepAdapter) ListPrepPlans(ctx context.Context, to time.Time, planIDFilter string) ([]engagement.PrepPlanRow, error) {
	rows, err := prep.ListEngagementPrepPlans(ctx, a.db.Pool(), to, planIDFilter)
	if err != nil {
		return nil, err
	}
	out := make([]engagement.PrepPlanRow, len(rows))
	for i, r := range rows {
		out[i] = engagement.PrepPlanRow{
			ID: r.ID, OwnerProfileID: r.OwnerProfileID, SourceTemplateID: r.SourceTemplateID,
			CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt, ItemIDs: r.ItemIDs,
			ItemCount: r.ItemCount, CompletedItems: r.CompletedItems,
		}
	}
	return out, nil
}

type engRemindersAdapter struct{ db *database.DB }

func (a engRemindersAdapter) ListProductUpdatePreferences(ctx context.Context, cursor *string, limit int) ([]engagement.ProductUpdatePref, error) {
	rows, err := reminders.ListProductUpdatePreferences(ctx, a.db.Pool(), cursor, limit)
	if err != nil {
		return nil, err
	}
	out := make([]engagement.ProductUpdatePref, len(rows))
	for i, r := range rows {
		out[i] = engagement.ProductUpdatePref{
			ProfileID: r.ProfileID, UnsubscribeToken: r.UnsubscribeToken, Timezone: r.Timezone,
		}
	}
	return out, nil
}

func (a engRemindersAdapter) CountEmailSubscribers(ctx context.Context, eligibleProfileIDs []string) (int, int, int, error) {
	return reminders.CountEngagementEmailSubscribers(ctx, a.db.Pool(), eligibleProfileIDs)
}

func (a engRemindersAdapter) ListPreferenceTransitions(ctx context.Context, from, to time.Time) ([]engagement.EmailPreferenceTransition, error) {
	rows, err := reminders.ListEmailPreferenceTransitions(ctx, a.db.Pool(), from, to)
	if err != nil {
		return nil, err
	}
	out := make([]engagement.EmailPreferenceTransition, len(rows))
	for i, r := range rows {
		out[i] = engagement.EmailPreferenceTransition{
			ProfileID: r.ProfileID, Category: r.Category,
			OptIns: r.OptIns, OptOuts: r.OptOuts, Unsubscribes: r.Unsubscribes,
		}
	}
	return out, nil
}

type engOutboxAdapter struct{ db *database.DB }

func (a engOutboxAdapter) ProductUpdateCampaignStats(ctx context.Context, dedupeKeys []string) (map[string]engagement.CampaignDeliveryCounts, error) {
	rows, err := notificationemail.ProductUpdateCampaignStats(ctx, a.db.Pool(), dedupeKeys)
	if err != nil {
		return nil, err
	}
	out := make(map[string]engagement.CampaignDeliveryCounts, len(rows))
	for k, v := range rows {
		out[k] = engagement.CampaignDeliveryCounts{Recipients: v.Recipients, Delivered: v.Delivered}
	}
	return out, nil
}

func (a engOutboxAdapter) DeliveryMetricsByEvent(ctx context.Context, events []string, from, to time.Time) (map[string]engagement.EventDeliveryMetrics, error) {
	rows, err := notificationemail.DeliveryMetricsByEvent(ctx, a.db.Pool(), events, from, to)
	if err != nil {
		return nil, err
	}
	out := make(map[string]engagement.EventDeliveryMetrics, len(rows))
	for k, v := range rows {
		out[k] = engagement.EventDeliveryMetrics{Delivered: v.Delivered, Failed: v.Failed, Suppressed: v.Suppressed}
	}
	return out, nil
}
