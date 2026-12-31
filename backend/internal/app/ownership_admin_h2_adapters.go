//go:build !no_learn

package app

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learndrip"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/orbit"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/domains/learning/problemcanvas"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func newAdminH2Ports(db *database.DB) admin.H2Ports {
	return admin.H2Ports{
		ResourceTables: map[string]string{
			"courses":                   content.AdminTableCourses,
			"topics":                    content.AdminTableTopics,
			"story_regions":             content.AdminTableStoryRegions,
			"problems":                  content.AdminTableProblems,
			"items":                     content.AdminTableItems,
			"solutions":                 content.AdminTableSolutions,
			"tags":                      content.AdminTableTags,
			"quiz_questions":            content.AdminTableQuizQuestions,
			"quiz_choices":              content.AdminTableQuizChoices,
			"tech_skill_categories":     techskills.AdminTableCategories,
			"tech_skills":               techskills.AdminTableSkills,
			"games":                     games.AdminTableGames,
			"daily_challenges":          games.AdminTableDailyChallenges,
			"rooms":                     games.AdminTableRooms,
			"matches":                   games.AdminTableMatches,
			"achievements":              learning.AdminTableAchievements,
			"learning_daily_challenges": learning.AdminTableLearningDailyChallenges,
			"problem_attempts":          learning.AdminTableProblemAttempts,
			"study_events":              learning.AdminTableStudyEvents,
			"problem_submissions":       learning.AdminTableProblemSubmissions,
			"problem_stats":             learning.AdminTableProblemStats,
			"prep_plans":                prep.AdminTablePrepPlans,
			"plan_templates":            prep.AdminTablePlanTemplates,
			"plan_template_items":       prep.AdminTablePlanTemplateItems,
			"credentials":               credential.AdminTableCredentials,
		},
		Content:       adminContentAdapter{db: db},
		Credential:    adminCredentialAdapter{db: db},
		LearnDrip:     adminLearnDripAdapter{db: db},
		Learning:      adminLearningAdapter{db: db},
		Orbit:         adminOrbitAdapter{db: db},
		Prep:          adminPrepAdapter{db: db},
		ProblemCanvas: adminProblemCanvasAdapter{db: db},
		Reminders:     adminReminderAdapter{db: db},
	}
}

type adminContentAdapter struct{ db *database.DB }

func (adminContentAdapter) UnknownCourseIDsTx(ctx context.Context, tx pgx.Tx, ids []string) ([]string, error) {
	return content.UnknownCourseIDsTx(ctx, tx, ids)
}

func (adminContentAdapter) UnknownProblemIDsTx(ctx context.Context, tx pgx.Tx, ids []string) ([]string, error) {
	return content.UnknownProblemIDsTx(ctx, tx, ids)
}

func (a adminContentAdapter) ListContentAccessCourses(ctx context.Context) ([]admin.H2ContentCourse, error) {
	rows, err := content.ListContentAccessCourses(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]admin.H2ContentCourse, len(rows))
	for i, r := range rows {
		out[i] = admin.H2ContentCourse{ID: r.ID, Title: r.Title, Family: r.Family, Group: r.Group, SortOrder: r.SortOrder}
	}
	return out, nil
}

func (a adminContentAdapter) ListContentAccessProblemPlacements(ctx context.Context) ([]admin.H2ProblemPlacement, error) {
	rows, err := content.ListContentAccessProblemPlacements(ctx, a.db.Pool())
	if err != nil {
		return nil, err
	}
	out := make([]admin.H2ProblemPlacement, len(rows))
	for i, r := range rows {
		out[i] = admin.H2ProblemPlacement{
			ProblemID: r.ProblemID, ProblemTitle: r.ProblemTitle, ProblemDifficulty: r.ProblemDifficulty,
			ItemID: r.ItemID, CourseID: r.CourseID, CourseTitle: r.CourseTitle,
			TopicID: r.TopicID, TopicTitle: r.TopicTitle, EffectiveDifficulty: r.EffectiveDifficulty,
		}
	}
	return out, nil
}

func (a adminContentAdapter) CountResolvedFreeSet(ctx context.Context, ids []string) (int, error) {
	return content.CountResolvedFreeSet(ctx, a.db.Pool(), ids)
}

func (a adminContentAdapter) QueryDashboardCatalogCounts(ctx context.Context) (int, int, int, error) {
	return content.QueryDashboardCatalogCounts(ctx, a.db.Pool())
}

func (a adminContentAdapter) LookupPlanTemplateItems(ctx context.Context, tx pgx.Tx, itemIDs []string) (map[string]admin.H2TemplateItemInfo, error) {
	var q interface {
		Query(context.Context, string, ...any) (pgx.Rows, error)
	} = a.db.Pool()
	if tx != nil {
		q = tx
	}
	raw, err := content.LookupAdminPlanTemplateItems(ctx, q, itemIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string]admin.H2TemplateItemInfo, len(raw))
	for k, v := range raw {
		out[k] = admin.H2TemplateItemInfo{
			ItemID: v.ItemID, Resolved: v.Resolved, Title: v.Title,
			Kind: v.Kind, Difficulty: v.Difficulty, EstimatedMinutes: v.EstimatedMinutes,
		}
	}
	return out, nil
}

type adminCredentialAdapter struct{ db *database.DB }

func (a adminCredentialAdapter) CountForProfileIfExists(ctx context.Context, uid pgtype.UUID) (*int, error) {
	return credential.CountForProfileIfExists(ctx, a.db.Pool(), uid)
}

type adminProblemCanvasAdapter struct{ db *database.DB }

func (a adminProblemCanvasAdapter) CountForProfileIfExists(ctx context.Context, uid pgtype.UUID) (*int, error) {
	return problemcanvas.CountForProfileIfExists(ctx, a.db.Pool(), uid)
}

type adminReminderAdapter struct{ db *database.DB }

func (a adminReminderAdapter) GetPreferenceForProfile(ctx context.Context, uid pgtype.UUID) (admin.H2ReminderPrefView, bool, bool, error) {
	v, found, avail, err := reminders.GetAdminPreferenceForProfile(ctx, a.db.Pool(), uid)
	return admin.H2ReminderPrefView{
		OptedIn: v.OptedIn, Cadence: v.Cadence, Timezone: v.Timezone,
		QuietHoursStart: v.QuietHoursStart, QuietHoursEnd: v.QuietHoursEnd,
		OptedInAt: v.OptedInAt, OptedOutAt: v.OptedOutAt, UpdatedAt: v.UpdatedAt,
	}, found, avail, err
}

type adminLearnDripAdapter struct{ db *database.DB }

func (a adminLearnDripAdapter) LifecycleMailCounts7d(ctx context.Context) (map[string]int64, error) {
	return learndrip.LifecycleMailCounts7d(ctx, a.db.Pool())
}

func (a adminLearnDripAdapter) GetDripPreferenceForProfile(ctx context.Context, uid pgtype.UUID) (*time.Time, time.Time, bool, bool, error) {
	return learndrip.GetAdminDripPreferenceForProfile(ctx, a.db.Pool(), uid)
}

func (a adminLearnDripAdapter) ListRecentLifecycleMailForProfile(ctx context.Context, uid pgtype.UUID, limit int) ([]admin.H2LifecycleMailRow, bool, error) {
	rows, avail, err := learndrip.ListRecentLifecycleMailForProfile(ctx, a.db.Pool(), uid, limit)
	if err != nil {
		return nil, avail, err
	}
	out := make([]admin.H2LifecycleMailRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H2LifecycleMailRow{Kind: r.Kind, SentAt: r.SentAt}
	}
	return out, avail, nil
}

type adminOrbitAdapter struct{ db *database.DB }

func toAdminOrbitComment(r orbit.AdminCommentRow) admin.H2OrbitCommentRow {
	return admin.H2OrbitCommentRow{
		ID: r.ID, EntityType: r.EntityType, EntityID: r.EntityID, ProfileID: r.ProfileID,
		Reaction: r.Reaction, Body: r.Body, CreatedAt: r.CreatedAt, EditedAt: r.EditedAt,
		DeletedAt: r.DeletedAt, DeletedByProfileID: r.DeletedByProfileID,
	}
}

func (a adminOrbitAdapter) HasCommentsTable(ctx context.Context) (bool, error) {
	return orbit.HasOrbitCommentsTable(ctx, a.db.Pool())
}

func (a adminOrbitAdapter) HasReactionsTable(ctx context.Context) (bool, error) {
	return orbit.HasOrbitReactionsTable(ctx, a.db.Pool())
}

func (a adminOrbitAdapter) ListComments(ctx context.Context, f admin.H2OrbitCommentFilter, limit, offset int, count bool) ([]admin.H2OrbitCommentRow, int, error) {
	rows, total, err := orbit.ListAdminComments(ctx, a.db.Pool(), orbit.AdminCommentFilter{
		Like: f.Like, EntityType: f.EntityType, Status: f.Status, ProfileID: f.ProfileID,
	}, limit, offset, count)
	if err != nil {
		return nil, 0, err
	}
	out := make([]admin.H2OrbitCommentRow, len(rows))
	for i, r := range rows {
		out[i] = toAdminOrbitComment(r)
	}
	return out, total, nil
}

func (a adminOrbitAdapter) GetCommentByID(ctx context.Context, id string) (admin.H2OrbitCommentRow, bool, error) {
	r, found, err := orbit.GetAdminCommentByID(ctx, a.db.Pool(), id)
	return toAdminOrbitComment(r), found, err
}

func (a adminOrbitAdapter) ListThread(ctx context.Context, entityType, entityID string, limit int) ([]admin.H2OrbitCommentRow, error) {
	rows, err := orbit.ListAdminThread(ctx, a.db.Pool(), entityType, entityID, limit)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H2OrbitCommentRow, len(rows))
	for i, r := range rows {
		out[i] = toAdminOrbitComment(r)
	}
	return out, nil
}

func (adminOrbitAdapter) LockCommentTx(ctx context.Context, tx pgx.Tx, id string) (admin.H2OrbitCommentRow, bool, error) {
	r, found, err := orbit.LockAdminCommentTx(ctx, tx, id)
	return toAdminOrbitComment(r), found, err
}

func (adminOrbitAdapter) SoftDeleteCommentTx(ctx context.Context, tx pgx.Tx, id, actorID string) (admin.H2OrbitCommentRow, error) {
	r, err := orbit.SoftDeleteAdminCommentTx(ctx, tx, id, actorID)
	return toAdminOrbitComment(r), err
}

func (adminOrbitAdapter) RestoreCommentTx(ctx context.Context, tx pgx.Tx, id string) (admin.H2OrbitCommentRow, error) {
	r, err := orbit.RestoreAdminCommentTx(ctx, tx, id)
	return toAdminOrbitComment(r), err
}

func (a adminOrbitAdapter) QueryOverview(ctx context.Context, topLimit int) (admin.H2OrbitCommentStats, int64, int64, []admin.H2OrbitTopEntity, error) {
	cs, ot, o7, top, err := orbit.QueryAdminOverview(ctx, a.db.Pool(), topLimit)
	if err != nil {
		return admin.H2OrbitCommentStats{}, 0, 0, nil, err
	}
	outTop := make([]admin.H2OrbitTopEntity, len(top))
	for i, t := range top {
		outTop[i] = admin.H2OrbitTopEntity{EntityType: t.EntityType, EntityID: t.EntityID, Comments: t.Comments, Reactions: t.Reactions}
	}
	return admin.H2OrbitCommentStats{Total: cs.Total, Live: cs.Live, Deleted: cs.Deleted, Last7d: cs.Last7d, Last30d: cs.Last30d}, ot, o7, outTop, nil
}

func (a adminOrbitAdapter) ListReactions(ctx context.Context, entityType, like, sort string, page, size int) ([]admin.H2ReactionRow, int, error) {
	rows, total, err := orbit.ListAdminReactions(ctx, a.db.Pool(), entityType, like, sort, page, size)
	if err != nil {
		return nil, 0, err
	}
	out := make([]admin.H2ReactionRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H2ReactionRow{EntityType: r.EntityType, EntityID: r.EntityID, Counts: r.Counts, Total: r.Total, LastAt: r.LastAt}
	}
	return out, total, nil
}

type adminPrepAdapter struct{ db *database.DB }

func (a adminPrepAdapter) querier(tx pgx.Tx) prep.AdminPlanTemplateQuerier {
	if tx != nil {
		return tx
	}
	return a.db.Pool()
}

func toAdminPlanTemplate(p *prep.AdminPlanTemplate) *admin.H2PlanTemplate {
	if p == nil {
		return nil
	}
	items := make([]admin.H2PlanTemplateItem, len(p.Items))
	for i, it := range p.Items {
		items[i] = admin.H2PlanTemplateItem{
			ItemID: it.ItemID, Position: it.Position, Resolved: it.Resolved,
			Title: it.Title, Kind: it.Kind, Difficulty: it.Difficulty, EstimatedMinutes: it.EstimatedMinutes,
		}
	}
	return &admin.H2PlanTemplate{
		ID: p.ID, Title: p.Title, Tagline: p.Tagline, Icon: p.Icon, Accent: p.Accent,
		TargetMinutes: p.TargetMinutes, SortOrder: p.SortOrder, IsFreeSet: p.IsFreeSet,
		PublishedAt: p.PublishedAt, ArchivedAt: p.ArchivedAt, CreatedAt: p.CreatedAt,
		UpdatedAt: p.UpdatedAt, Version: p.Version, ReferencedPlanCount: p.ReferencedPlanCount,
		Stats: admin.H2PlanTemplateStats{
			ItemCount: p.Stats.ItemCount, ResolvedCount: p.Stats.ResolvedCount,
			UnresolvedCount: p.Stats.UnresolvedCount, EstimatedMinutes: p.Stats.EstimatedMinutes,
			Easy: p.Stats.Easy, Medium: p.Stats.Medium, Hard: p.Stats.Hard,
		},
		Items: items, UnresolvedItemIDs: p.UnresolvedItemIDs,
	}
}

func toPrepTemplateInput(in admin.H2PlanTemplateInput) prep.AdminPlanTemplateInput {
	return prep.AdminPlanTemplateInput{
		ID: in.ID, Title: in.Title, Tagline: in.Tagline, Icon: in.Icon,
		Accent: in.Accent, TargetMinutes: in.TargetMinutes, SortOrder: in.SortOrder,
	}
}

func (a adminPrepAdapter) ListPlanTemplates(ctx context.Context, tx pgx.Tx, likePattern, status string) ([]admin.H2PlanTemplate, error) {
	rows, err := prep.ListAdminPlanTemplates(ctx, a.querier(tx), likePattern, status)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H2PlanTemplate, len(rows))
	for i := range rows {
		out[i] = *toAdminPlanTemplate(&rows[i])
	}
	return out, nil
}

func (a adminPrepAdapter) ListPlanTemplateItemIDs(ctx context.Context, tx pgx.Tx, templateIDs []string) (map[string][]admin.H2PlanTemplateItem, error) {
	raw, err := prep.ListAdminPlanTemplateItemIDs(ctx, a.querier(tx), templateIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string][]admin.H2PlanTemplateItem, len(raw))
	for tid, items := range raw {
		conv := make([]admin.H2PlanTemplateItem, len(items))
		for i, it := range items {
			conv[i] = admin.H2PlanTemplateItem{ItemID: it.ItemID, Position: it.Position}
		}
		out[tid] = conv
	}
	return out, nil
}

func (a adminPrepAdapter) LoadPlanTemplate(ctx context.Context, tx pgx.Tx, id string) (*admin.H2PlanTemplate, error) {
	p, err := prep.LoadAdminPlanTemplate(ctx, a.querier(tx), id)
	return toAdminPlanTemplate(p), err
}

func (adminPrepAdapter) LockPlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) (int64, error) {
	return prep.LockAdminPlanTemplateTx(ctx, tx, id)
}

func (adminPrepAdapter) CreatePlanTemplateTx(ctx context.Context, tx pgx.Tx, in admin.H2PlanTemplateInput) error {
	return prep.CreateAdminPlanTemplateTx(ctx, tx, toPrepTemplateInput(in))
}

func (adminPrepAdapter) UpdatePlanTemplateTx(ctx context.Context, tx pgx.Tx, id string, in admin.H2PlanTemplateInput) error {
	return prep.UpdateAdminPlanTemplateTx(ctx, tx, id, toPrepTemplateInput(in))
}

func (adminPrepAdapter) ReplacePlanTemplateItemsTx(ctx context.Context, tx pgx.Tx, id string, itemIDs []string) error {
	return prep.ReplaceAdminPlanTemplateItemsTx(ctx, tx, id, itemIDs)
}

func (adminPrepAdapter) PublishPlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error {
	return prep.PublishAdminPlanTemplateTx(ctx, tx, id)
}

func (adminPrepAdapter) ArchivePlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error {
	return prep.ArchiveAdminPlanTemplateTx(ctx, tx, id)
}

func (adminPrepAdapter) RestorePlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error {
	return prep.RestoreAdminPlanTemplateTx(ctx, tx, id)
}

func (adminPrepAdapter) DeletePlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error {
	return prep.DeleteAdminPlanTemplateTx(ctx, tx, id)
}

func (adminPrepAdapter) LockAllPlanTemplatesForReorderTx(ctx context.Context, tx pgx.Tx) ([]admin.H2PlanTemplateOrderRow, error) {
	rows, err := prep.LockAllAdminPlanTemplatesForReorderTx(ctx, tx)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H2PlanTemplateOrderRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H2PlanTemplateOrderRow{ID: r.ID, Version: r.Version, SortOrder: r.SortOrder}
	}
	return out, nil
}

func (adminPrepAdapter) ReorderPlanTemplatesTx(ctx context.Context, tx pgx.Tx, orderedIDs []string) error {
	return prep.ReorderAdminPlanTemplatesTx(ctx, tx, orderedIDs)
}

func (a adminPrepAdapter) CountPlansForProfileIfExists(ctx context.Context, uid pgtype.UUID) (*int, error) {
	return prep.CountPlansForProfileIfExists(ctx, a.db.Pool(), uid)
}

func (a adminPrepAdapter) CountPlansForExport(ctx context.Context, uid pgtype.UUID) (int64, error) {
	return prep.CountPlansForExport(ctx, a.db.Pool(), uid)
}

type adminLearningAdapter struct{ db *database.DB }

func (a adminLearningAdapter) QueryAcquisitionCohorts(ctx context.Context, memberIDs []string, memberCreated []time.Time) ([]admin.H2AcquisitionRow, error) {
	rows, err := learning.QueryAcquisitionCohorts(ctx, a.db.Pool(), memberIDs, memberCreated)
	if err != nil {
		return nil, err
	}
	out := make([]admin.H2AcquisitionRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H2AcquisitionRow{
			ProfileID: r.ProfileID, ActivatedAt: r.ActivatedAt,
			RetainedD1: r.RetainedD1, RetainedD7: r.RetainedD7, RetainedD30: r.RetainedD30,
		}
	}
	return out, nil
}

func (a adminLearningAdapter) QueryAcquisitionPaidD30(ctx context.Context, fpIDs []string, fpTimes []time.Time) (int, int, error) {
	return learning.QueryAcquisitionPaidD30(ctx, a.db.Pool(), fpIDs, fpTimes)
}

func (a adminLearningAdapter) QueryAcquisitionActivityDays(ctx context.Context, memberIDs []string) (int, int, int, int, int, error) {
	return learning.QueryAcquisitionActivityDays(ctx, a.db.Pool(), memberIDs)
}

func (a adminLearningAdapter) CountFunnelActivated(ctx context.Context, signupIDs []string, signupTimes []time.Time) (int, error) {
	return learning.CountFunnelActivated(ctx, a.db.Pool(), signupIDs, signupTimes)
}

func (a adminLearningAdapter) CountDashboardAchievements(ctx context.Context) (int, error) {
	return learning.CountDashboardAchievements(ctx, a.db.Pool())
}

func (a adminLearningAdapter) QueryDailyReportActivity(ctx context.Context, start, end time.Time, testIDs []string) (admin.H2DailyReportActivity, error) {
	r, err := learning.QueryDailyReportActivity(ctx, a.db.Pool(), start, end, testIDs)
	return admin.H2DailyReportActivity{
		ActiveLearners: r.ActiveLearners, Submissions: r.Submissions,
		LearnerReportedAcceptedSubmissions: r.LearnerReportedAcceptedSubmissions,
		PracticeAttempts:                   r.PracticeAttempts, CorrectAttempts: r.CorrectAttempts,
	}, err
}

func (a adminLearningAdapter) QueryProblemStatsRefreshState(ctx context.Context) (bool, *time.Time, *time.Time, error) {
	return learning.QueryProblemStatsRefreshState(ctx, a.db.Pool())
}

func (a adminLearningAdapter) QueryContentReactionStats(ctx context.Context) (bool, int64, int64, error) {
	return learning.QueryContentReactionStats(ctx, a.db.Pool())
}

func (a adminLearningAdapter) ListContentReactions(ctx context.Context, entityType, like, sort string, page, size int) (bool, []admin.H2ReactionRow, int, error) {
	avail, rows, total, err := learning.ListAdminContentReactions(ctx, a.db.Pool(), entityType, like, sort, page, size)
	if err != nil || !avail {
		return avail, nil, 0, err
	}
	out := make([]admin.H2ReactionRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H2ReactionRow{EntityType: r.EntityType, EntityID: r.EntityID, Counts: r.Counts, Total: r.Total, LastAt: r.LastAt}
	}
	return true, out, total, nil
}

func (a adminLearningAdapter) ActivatedProfileIDs(ctx context.Context, profileIDs []string) (map[string]bool, error) {
	return learning.ActivatedProfileIDs(ctx, a.db.Pool(), profileIDs)
}

func (a adminLearningAdapter) GetProblemProgress(ctx context.Context, uid pgtype.UUID) (bool, int, int, *time.Time, error) {
	return learning.GetAdminProblemProgress(ctx, a.db.Pool(), uid)
}

func (a adminLearningAdapter) ListActivityDays(ctx context.Context, uid pgtype.UUID) (bool, []time.Time, error) {
	return learning.ListAdminActivityDays(ctx, a.db.Pool(), uid)
}

func (a adminLearningAdapter) ListCourseEnrollments(ctx context.Context, uid pgtype.UUID, limit int) (bool, []admin.H2EnrollmentRow, error) {
	avail, rows, err := learning.ListAdminCourseEnrollments(ctx, a.db.Pool(), uid, limit)
	if err != nil || !avail {
		return avail, nil, err
	}
	out := make([]admin.H2EnrollmentRow, len(rows))
	for i, r := range rows {
		out[i] = admin.H2EnrollmentRow{CourseID: r.CourseID, Completed: r.Completed, Progress: r.Progress, EnrolledAt: r.EnrolledAt, UpdatedAt: r.UpdatedAt}
	}
	return true, out, nil
}

func (a adminLearningAdapter) GetReviewScheduleCounts(ctx context.Context, uid pgtype.UUID) (bool, int, int, error) {
	return learning.GetAdminReviewScheduleCounts(ctx, a.db.Pool(), uid)
}

func (a adminLearningAdapter) CountLearningTablesIfExists(ctx context.Context, uid pgtype.UUID) (map[string]*int, error) {
	return learning.CountAdminLearningTablesIfExists(ctx, a.db.Pool(), uid)
}

func (a adminLearningAdapter) CountUserExportLearningRows(ctx context.Context, uid pgtype.UUID) (int64, error) {
	return learning.CountUserExportLearningRows(ctx, a.db.Pool(), uid)
}
