package admin

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

var errH2PortsUnavailable = errors.New("admin learning ownership ports unavailable")

// H2Ports bundles the typed single-owner ports used by admin/admin for all
// learning cross-owner tables (Wave 4C-7h2). Wired in internal/app.
type H2Ports struct {
	// ResourceTables resolves canonical schema-qualified table names owned by
	// domains/learning/* packages for the generic admin resource explorer.
	ResourceTables map[string]string
	Content        H2ContentPort
	Credential     H2CredentialPort
	LearnDrip      H2LearnDripPort
	Learning       H2LearningPort
	Orbit          H2OrbitPort
	Prep           H2PrepPort
	ProblemCanvas  H2ProblemCanvasPort
	Reminders      H2ReminderPort
}

// WithH2Ports wires Wave 4C-7h2 learning-owner ports into the admin Handler.
func WithH2Ports(p H2Ports) HandlerOption {
	return func(h *Handler) {
		h.h2 = p
	}
}

// H2ContentPort wraps domains/learning/content.
type H2ContentPort interface {
	UnknownCourseIDsTx(ctx context.Context, tx pgx.Tx, ids []string) ([]string, error)
	UnknownProblemIDsTx(ctx context.Context, tx pgx.Tx, ids []string) ([]string, error)
	ListContentAccessCourses(ctx context.Context) ([]H2ContentCourse, error)
	ListContentAccessProblemPlacements(ctx context.Context) ([]H2ProblemPlacement, error)
	CountResolvedFreeSet(ctx context.Context, ids []string) (int, error)
	QueryDashboardCatalogCounts(ctx context.Context) (courses, problems, items int, err error)
	LookupPlanTemplateItems(ctx context.Context, tx pgx.Tx, itemIDs []string) (map[string]H2TemplateItemInfo, error)
}

// H2CredentialPort wraps domains/learning/credential.
type H2CredentialPort interface {
	CountForProfileIfExists(ctx context.Context, uid pgtype.UUID) (*int, error)
}

// H2ProblemCanvasPort wraps domains/learning/problemcanvas.
type H2ProblemCanvasPort interface {
	CountForProfileIfExists(ctx context.Context, uid pgtype.UUID) (*int, error)
}

// H2ReminderPort wraps domains/learning/reminders.
type H2ReminderPort interface {
	GetPreferenceForProfile(ctx context.Context, uid pgtype.UUID) (view H2ReminderPrefView, found, available bool, err error)
}

// H2LearnDripPort wraps domains/learning/learndrip.
type H2LearnDripPort interface {
	LifecycleMailCounts7d(ctx context.Context) (map[string]int64, error)
	GetDripPreferenceForProfile(ctx context.Context, uid pgtype.UUID) (optedOutAt *time.Time, createdAt time.Time, found, available bool, err error)
	ListRecentLifecycleMailForProfile(ctx context.Context, uid pgtype.UUID, limit int) ([]H2LifecycleMailRow, bool, error)
}

// H2OrbitPort wraps domains/learning/orbit.
type H2OrbitPort interface {
	HasCommentsTable(ctx context.Context) (bool, error)
	HasReactionsTable(ctx context.Context) (bool, error)
	ListComments(ctx context.Context, f H2OrbitCommentFilter, limit, offset int, count bool) ([]H2OrbitCommentRow, int, error)
	GetCommentByID(ctx context.Context, id string) (H2OrbitCommentRow, bool, error)
	ListThread(ctx context.Context, entityType, entityID string, limit int) ([]H2OrbitCommentRow, error)
	LockCommentTx(ctx context.Context, tx pgx.Tx, id string) (H2OrbitCommentRow, bool, error)
	SoftDeleteCommentTx(ctx context.Context, tx pgx.Tx, id, actorID string) (H2OrbitCommentRow, error)
	RestoreCommentTx(ctx context.Context, tx pgx.Tx, id string) (H2OrbitCommentRow, error)
	QueryOverview(ctx context.Context, topLimit int) (H2OrbitCommentStats, int64, int64, []H2OrbitTopEntity, error)
	ListReactions(ctx context.Context, entityType, like, sort string, page, size int) ([]H2ReactionRow, int, error)
}

// H2PrepPort wraps domains/learning/prep.
type H2PrepPort interface {
	ListPlanTemplates(ctx context.Context, tx pgx.Tx, likePattern, status string) ([]H2PlanTemplate, error)
	ListPlanTemplateItemIDs(ctx context.Context, tx pgx.Tx, templateIDs []string) (map[string][]H2PlanTemplateItem, error)
	LoadPlanTemplate(ctx context.Context, tx pgx.Tx, id string) (*H2PlanTemplate, error)
	LockPlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) (int64, error)
	CreatePlanTemplateTx(ctx context.Context, tx pgx.Tx, in H2PlanTemplateInput) error
	UpdatePlanTemplateTx(ctx context.Context, tx pgx.Tx, id string, in H2PlanTemplateInput) error
	ReplacePlanTemplateItemsTx(ctx context.Context, tx pgx.Tx, id string, itemIDs []string) error
	PublishPlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error
	ArchivePlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error
	RestorePlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error
	DeletePlanTemplateTx(ctx context.Context, tx pgx.Tx, id string) error
	LockAllPlanTemplatesForReorderTx(ctx context.Context, tx pgx.Tx) ([]H2PlanTemplateOrderRow, error)
	ReorderPlanTemplatesTx(ctx context.Context, tx pgx.Tx, orderedIDs []string) error
	CountPlansForProfileIfExists(ctx context.Context, uid pgtype.UUID) (*int, error)
	CountPlansForExport(ctx context.Context, uid pgtype.UUID) (int64, error)
}

// H2LearningPort wraps domains/learning/learning.
type H2LearningPort interface {
	QueryAcquisitionCohorts(ctx context.Context, memberIDs []string, memberCreated []time.Time) ([]H2AcquisitionRow, error)
	QueryAcquisitionPaidD30(ctx context.Context, fpIDs []string, fpTimes []time.Time) (eligible, retained int, err error)
	QueryAcquisitionActivityDays(ctx context.Context, memberIDs []string) (one, two, threeToFive, sixToTen, elevenPlus int, err error)
	CountFunnelActivated(ctx context.Context, signupIDs []string, signupTimes []time.Time) (int, error)
	CountDashboardAchievements(ctx context.Context) (int, error)
	QueryDailyReportActivity(ctx context.Context, start, end time.Time, testIDs []string) (H2DailyReportActivity, error)
	QueryProblemStatsRefreshState(ctx context.Context) (available bool, watermark, refreshedAt *time.Time, err error)
	QueryContentReactionStats(ctx context.Context) (available bool, total, last7d int64, err error)
	ListContentReactions(ctx context.Context, entityType, like, sort string, page, size int) (available bool, rows []H2ReactionRow, total int, err error)
	ActivatedProfileIDs(ctx context.Context, profileIDs []string) (map[string]bool, error)
	GetProblemProgress(ctx context.Context, uid pgtype.UUID) (available bool, attempted, solved int, lastActivity *time.Time, err error)
	ListActivityDays(ctx context.Context, uid pgtype.UUID) (available bool, days []time.Time, err error)
	ListCourseEnrollments(ctx context.Context, uid pgtype.UUID, limit int) (available bool, items []H2EnrollmentRow, err error)
	GetReviewScheduleCounts(ctx context.Context, uid pgtype.UUID) (available bool, due, scheduled int, err error)
	CountLearningTablesIfExists(ctx context.Context, uid pgtype.UUID) (map[string]*int, error)
	CountUserExportLearningRows(ctx context.Context, uid pgtype.UUID) (int64, error)
}
