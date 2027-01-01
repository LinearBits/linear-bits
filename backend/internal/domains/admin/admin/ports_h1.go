package admin

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var errH1PortsUnavailable = errors.New("admin ownership ports unavailable")

// H1Ports bundles the typed single-owner ports used by admin/admin for all
// non-learning cross-owner tables (Wave 4C-7h1). Wired in internal/app.
type H1Ports struct {
	// ResourceTables resolves canonical schema-qualified table names owned by
	// other domains/platform packages for the generic admin resource explorer.
	ResourceTables map[string]string
	Engagement     H1EngagementPort
	ClientErrors   H1ClientErrorPort
	Interviews     H1InterviewPort
	Calendly       H1CalendlyPort
	Feedback       H1FeedbackPort
	Auth           H1AuthPort
	Profiles       H1ProfilePort
	Entitlements   H1EntitlementPort
	Billing        H1BillingPort
}

// WithH1Ports wires Wave 4C-7h1 canonical-owner ports into the admin Handler.
func WithH1Ports(p H1Ports) HandlerOption {
	return func(h *Handler) {
		h.h1 = p
	}
}

func (h *Handler) resolveResourceDef(d resourceDef) resourceDef {
	if d.Table == "" && h.h1.ResourceTables != nil {
		d.Table = h.h1.ResourceTables[d.Name]
	}
	if d.Table == "" && h.h2.ResourceTables != nil {
		d.Table = h.h2.ResourceTables[d.Name]
	}
	return d
}

// H1EngagementPort wraps domains/admin/engagement.
type H1EngagementPort interface {
	QueryEventMetrics(ctx context.Context, queries []H1EventMetricQuery, maxWindowHours int) ([]float64, bool)
}

type H1EventMetricQuery struct {
	MetricKey   string
	WindowHours int
}

// H1ClientErrorPort wraps domains/admin/clienterror.
type H1ClientErrorPort interface {
	ListGroupedReports(ctx context.Context, window string) ([]H1GroupedErrorRow, error)
	ListReportsByFingerprint(ctx context.Context, fingerprint, window string, offset, limit int) ([]H1ClientErrorReport, error)
	HasReportByFingerprint(ctx context.Context, tx pgx.Tx, fingerprint string) (bool, error)
	InsertSourceMapTx(ctx context.Context, tx pgx.Tx, release, asset string, raw []byte) (H1SourceMapResult, error)
	LoadSourceMap(ctx context.Context, release, asset string) ([]byte, error)
	RecentErrorCounts(ctx context.Context, start, end time.Time, testIDs, realIDs []string) (int, int, error)
}

type H1SourceMapResult int

const (
	H1SourceMapInserted H1SourceMapResult = iota
	H1SourceMapIdentical
	H1SourceMapConflict
)

type H1GroupedErrorRow struct {
	Fingerprint   string
	Count         int
	AffectedUsers int
	FirstSeen     time.Time
	LastSeen      time.Time
	Name          string
	Message       string
	Where         string
	App           string
	Release       string
}

type H1ClientErrorReport struct {
	ID         string
	ProfileID  *string
	Name       string
	Message    string
	Stack      string
	Where      string
	URL        string
	Release    string
	App        string
	Tags       json.RawMessage
	Extra      json.RawMessage
	UserAgent  string
	OccurredAt *time.Time
	ReceivedAt time.Time
}

// H1InterviewPort wraps domains/career/interview.
type H1InterviewPort interface {
	LockSessionForUpdate(ctx context.Context, tx pgx.Tx, id string) (status, notes string, found bool, err error)
	UpdateSessionTx(ctx context.Context, tx pgx.Tx, id string, sets []string, args []any) (bool, error)
	ResetGuestAdmissionsTx(ctx context.Context, tx pgx.Tx, sessionID string) error
}

// H1CalendlyPort wraps domains/career/calendly.
type H1CalendlyPort interface {
	OutboxBacklog(ctx context.Context) (H1OutboxBacklog, error)
}

// H1OutboxBacklog summarizes leased outbox queue health.
type H1OutboxBacklog struct {
	Available       bool
	Pending         int64
	Retrying        int64
	DeadLettered7d  int64
	Delivered24h    int64
	OldestPendingAt *time.Time
	LastError       string
}

// H1FeedbackPort wraps domains/enterprise/feedback.
type H1FeedbackPort interface {
	ProductFeedbackStats(ctx context.Context, testProfileIDs []string) (H1FeedbackStats, error)
	CountProductFeedbackBetween(ctx context.Context, start, end time.Time, testProfileIDs []string) (int, error)
}

type H1FeedbackStats struct {
	OpenCount            int
	WaitingOnUs          int
	Unanswered           int
	OldestUnansweredDays *float64
	MedianFirstRespHours *float64
	New24h               int
	UrgentWaiting        int
}

// H1AuthPort wraps domains/identity/auth.
type H1AuthPort interface {
	HasAuthIdentitiesTable(ctx context.Context) (bool, error)
	ListAuthIdentitiesForProfile(ctx context.Context, uid pgtype.UUID) ([]H1AuthIdentityRow, error)
	HasVerifiedAuthIdentityEmail(ctx context.Context, q interface {
		QueryRow(context.Context, string, ...any) pgx.Row
	}, profileID, email string) (bool, error)
	EarliestIdentityCreatedAtMap(ctx context.Context) (map[string]time.Time, error)
	BurnPasswordResetTokensTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error
	HasSessionsTable(ctx context.Context) (bool, error)
	ListSessionBlobsForProfile(ctx context.Context, profileID string, now time.Time) ([]H1SessionBlobRow, error)
	LockSessionForUpdate(ctx context.Context, tx pgx.Tx, token string) (data []byte, expiry time.Time, found bool, err error)
	DeleteSessionTx(ctx context.Context, tx pgx.Tx, token string) error
	GetSiteConfigValue(ctx context.Context, key string) ([]byte, bool, error)
	EnsureAndLockSiteConfigTx(ctx context.Context, tx pgx.Tx, key string, defaultRaw json.RawMessage) ([]byte, error)
	UpdateSiteConfigValueTx(ctx context.Context, tx pgx.Tx, key string, value json.RawMessage) error
}

type H1AuthIdentityRow struct {
	Provider      string
	EmailVerified bool
	PhoneVerified bool
	CreatedAt     time.Time
	UpdatedAt     time.Time
}

type H1SessionBlobRow struct {
	Token  string
	Data   []byte
	Expiry time.Time
}

// H1ProfilePort wraps domains/identity/profile.
type H1ProfilePort interface {
	ListAdminUsers(ctx context.Context, whereSQL, orderBySQL string, args []any, offset, limit int) ([]identitykit.Profile, int, error)
	ListAdminAccessRows(ctx context.Context) ([]H1AdminAccessRow, error)
	AdminAccessForProfile(ctx context.Context, id string) (role string, modulesRaw []byte, err error)
	LockProfileForPatch(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (H1AccountTarget, bool, error)
	UpdateProfilePatchTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, displayName string, isAdmin bool, adminRole string, grantsRaw json.RawMessage, bumpEpoch bool, grantedByID string) error
	ProfileExists(ctx context.Context, uid pgtype.UUID) (bool, error)
	CountActiveFullAdmins(ctx context.Context, q interface {
		QueryRow(context.Context, string, ...any) pgx.Row
	}) (int, error)
	CountOtherActiveFullAdmins(ctx context.Context, tx pgx.Tx, excludeID any) (int, error)
	CountOtherActivePlatformOwners(ctx context.Context, tx pgx.Tx, excludeID any) (int, error)
	GetAccountStatusTarget(ctx context.Context, uid pgtype.UUID) (H1AccountTarget, bool, error)
	LockAccountStatusTarget(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (H1AccountTarget, bool, error)
	MarkAccountSuspendedTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, reason, actorID string) (time.Time, error)
	MarkAccountActiveTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error
	GetAnonymizePrecheck(ctx context.Context, uid any) (H1AccountTarget, bool, error)
	LockAnonymizeTarget(ctx context.Context, tx pgx.Tx, uid any) (H1AccountTarget, bool, error)
	AnonymizeProfileRowTx(ctx context.Context, tx pgx.Tx, uid any, actorID string) error
	GetPasswordResetTarget(ctx context.Context, uid any) (H1AccountTarget, bool, error)
	GetProfileSessionAuth(ctx context.Context, uid any) (epoch int, isAdmin bool, adminRole string, found bool, err error)
	LockProfileSessionAuth(ctx context.Context, tx pgx.Tx, uid any) (epoch int, isAdmin bool, adminRole string, found bool, err error)
	BumpSessionEpochTx(ctx context.Context, tx pgx.Tx, id string) (before, after int, found bool, err error)
	LockProfileForXP(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (xp int, isAdmin bool, adminRole string, found bool, err error)
	AdjustProfileXPTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, delta int) (int, error)
	GetProfileXPAndTerms(ctx context.Context, uid pgtype.UUID) (xp int, termsVersion *string, found bool, err error)
	HasTermsAcceptancesTable(ctx context.Context) (bool, error)
	LatestTermsAcceptance(ctx context.Context, uid pgtype.UUID) (H1LatestTermsRow, error)
	ProfileSummariesByIDs(ctx context.Context, q interface {
		Query(context.Context, string, ...any) (pgx.Rows, error)
	}, ids []string) (map[string]H1ProfileSummary, error)
	FindNonAnonProfileByEmail(ctx context.Context, email string) (id, displayName string, emailVerified, found bool, err error)
	GetProfileEmailLower(ctx context.Context, tx pgx.Tx, profileID string) (email string, emailVerified bool, err error)
	GetProfileBillingState(ctx context.Context, tx pgx.Tx, profileID string) (email, planID, status string, periodEnd *time.Time, err error)
	ApplyCompBillingTx(ctx context.Context, tx pgx.Tx, profileID, planID string, until time.Time) error
	UpdateCompPeriodEndTx(ctx context.Context, tx pgx.Tx, profileID string, newEnd time.Time) error
	EndCompBillingTx(ctx context.Context, tx pgx.Tx, profileID string) error
	BillingProfileAuditSnapshot(ctx context.Context, tx pgx.Tx, profileID string, lock bool) (json.RawMessage, bool, error)
	GetProfileStripeBilling(ctx context.Context, tx pgx.Tx, profileID string) (subID, status string, err error)
	UpdateProfileBillingOverrideTx(ctx context.Context, tx pgx.Tx, profileID, planID, status string, clearPeriodEnd bool, periodEnd *time.Time) error
	ClearProfileBillingTx(ctx context.Context, tx pgx.Tx, profileID string) error
	LockReferrerForRewardTx(ctx context.Context, tx pgx.Tx, referrerID string) (email, displayName string, suspended, found bool, err error)
	ListPastDueProfiles(ctx context.Context) ([]H1ProfileSummary, error)
	ListProfilesForMetrics(ctx context.Context) ([]H1ProfileSummary, error)
	QueryDashboardProfileCounts(ctx context.Context) (H1DashboardProfileCounts, error)
	SearchProfileIDs(ctx context.Context, likePattern string) ([]string, error)
	SuspendedProfileIDs(ctx context.Context, ids []string) (map[string]bool, error)
}
