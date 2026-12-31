//go:build !no_learn

package app

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func attachEngagementLearnPorts(db *database.DB, ports *engagement.OwnershipPorts) {
	ports.Content = engContentAdapter{db: db}
	ports.Learning = engLearningAdapter{db: db}
	ports.Prep = engPrepAdapter{db: db}
	ports.Reminders = engRemindersAdapter{db: db}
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
