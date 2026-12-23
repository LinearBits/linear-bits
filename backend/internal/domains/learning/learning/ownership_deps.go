package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// ItemVersionCourseInfo holds content_version and course_id for a catalog item.
type ItemVersionCourseInfo struct {
	ContentVersion string
	CourseID       string
}

// MemoryRoomSpecInfo holds indexed room metadata read from domains/learning/content.
type MemoryRoomSpecInfo struct {
	CreatedAt    time.Time
	UpdatedAt    time.Time
	SourceDigest string
}

// CourseEvidenceItemMeta holds live required catalog item metadata for course evidence.
type CourseEvidenceItemMeta struct {
	CourseID       string
	ItemID         string
	Kind           string
	ContentVersion string
	PassPct        int
	ProblemKey     string
	PluginKey      string
}

// RewardTopicProblemsMeta describes a live topic's published problem items.
type RewardTopicProblemsMeta struct {
	TopicID string
	Items   []RewardTopicProblemMeta
}

// RewardTopicProblemMeta holds item ID, problem key, and content version.
type RewardTopicProblemMeta struct {
	ItemID         string
	ProblemKey     string
	ContentVersion string
}

// CatalogEmbeddingSource holds raw catalog text fields for embedding generation.
type CatalogEmbeddingSource struct {
	ID         string
	Title      string
	Summary    string
	Objectives []string
	Skills     []string
	Version    string
}

// CatalogEmbeddingWrite carries one optimistic-locked embedding update.
type CatalogEmbeddingWrite struct {
	ItemID    string
	Version   string
	Embedding []float64
}

// DailyPoolCandidate holds a live published problem item with placement IDs.
type DailyPoolCandidate struct {
	ItemID    string
	ProblemID string
	TopicID   string
	CourseID  string
}

// CatalogPort reads catalog metadata and embeddings owned by domains/learning/content.
type CatalogPort interface {
	ProblemAliasIDsByItems(ctx context.Context, itemIDs []string) (map[string][]string, error)
	ProblemActiveAliasIDs(ctx context.Context, ref string) ([]string, error)
	ProblemItemIDsByRef(ctx context.Context, problemID, itemID string) ([]string, error)
	ItemVersionsAndCourses(ctx context.Context, itemIDs []string) (map[string]ItemVersionCourseInfo, error)
	PublishedReadingIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error)
	PublishedReadingIDsAll(ctx context.Context, q database.DBTX) ([]string, error)
	PublishedCatalogItemIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error)
	ReviewGradeEligibleProblem(ctx context.Context, problemID string) (bool, error)
	ProblemRevision(ctx context.Context, problemID string) (string, error)
	MemoryRoomSpecMetadata(ctx context.Context, itemID string) (*MemoryRoomSpecInfo, error)
	KnownProblemPlugins(ctx context.Context, ids []string) (map[string]bool, error)
	PrimaryTagsByProblemIDs(ctx context.Context, problemIDs []string) (map[string]string, error)
	PrereqEdges(ctx context.Context) ([]PrereqEdge, error)
	PublishedProblemItemMap(ctx context.Context) (map[string]string, error)
	TypeAlongItemRequirements(ctx context.Context, itemIDs []string) (map[string]bool, error)
	CourseEvidenceCatalogItems(ctx context.Context, q database.DBTX, courseID string) ([]CourseEvidenceItemMeta, error)
	ItemToProblemMap(ctx context.Context, q database.DBTX) (map[string]string, error)
	RewardTopicProblemsList(ctx context.Context, q database.DBTX) ([]RewardTopicProblemsMeta, error)
	DailyCandidatePool(ctx context.Context, useCurated bool, curated []string, perTopic int) ([]DailyPoolCandidate, error)
	LiveProblemPlacements(ctx context.Context, problemIDs []string) (map[string][]string, error)
	ListEmbeddingSourceRows(ctx context.Context, limit int, activeModel string) ([]CatalogEmbeddingSource, error)
	MarkEmbeddingSkipped(ctx context.Context, ids, versions []string) (int64, error)
	ListEmbeddedItemRows(ctx context.Context, limit int, retiredPattern string) ([]ItemEmbedded, error)
	PublishedEmbeddingItemIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error)
	SaveItemEmbedding(ctx context.Context, write CatalogEmbeddingWrite, model string) (bool, error)
	SaveItemEmbeddingsBatch(ctx context.Context, writes []CatalogEmbeddingWrite, model string) ([]bool, bool, error)
}

// CoachingProfileInfo holds narrow profile projections for coaching flows.
type CoachingProfileInfo struct {
	ID          string
	DisplayName string
	IsAnonymous bool
}

// MLProfileInfo holds profile metadata for ML gateway scoring.
type MLProfileInfo struct {
	ID          string
	DisplayName string
	Email       string
	CreatedAt   time.Time
	IsAnonymous bool
	IsTest      bool
	IsAdmin     bool
	AdminRole   string
}

// WalletProfileInfo holds profile eligibility fields for wallet-low emails.
type WalletProfileInfo struct {
	Email           string
	EmailVerifiedAt *time.Time
	IsAnonymous     bool
	AccountStatus   string
}

// ProfilePort reads and locks profile state owned by domains/identity/profile.
type ProfilePort interface {
	LockProfileIDTx(ctx context.Context, tx pgx.Tx, id string) (bool, error)
	RewardBalance(ctx context.Context, q database.DBTX, id string) (xp int, level int, err error)
	AddProfileXPTx(ctx context.Context, tx pgx.Tx, id string, delta int) error
	ListEligibleEducators(ctx context.Context, learnerID string, limit int) ([]CoachingProfileInfo, error)
	EligibleEducator(ctx context.Context, educatorID string) (CoachingProfileInfo, bool, error)
	NonAnonymousProfileExists(ctx context.Context, id string) (bool, error)
	CoachingProfilesByIDs(ctx context.Context, ids []string) (map[string]CoachingProfileInfo, error)
	MLProfileRowsByIDs(ctx context.Context, ids []string) (map[string]MLProfileInfo, error)
	MLRecentCreatedProfiles(ctx context.Context, since, asOf time.Time) (map[string]time.Time, error)
	MLDailySignupCounts(ctx context.Context, from, to time.Time) (map[string]float64, error)
	WalletProfileByID(ctx context.Context, id string) (*WalletProfileInfo, error)
}

// AuthIdentityPort verifies email ownership against domains/identity/auth.
type AuthIdentityPort interface {
	HasVerifiedEmailIdentity(ctx context.Context, profileID, email string) (bool, error)
}

// DripPreferencePort checks and provisions unsubscribe tokens via domains/learning/learndrip.
type DripPreferencePort interface {
	EnsureUnsubscribeToken(ctx context.Context, profileID, proposedToken string) (string, bool, error)
}

// FeedbackMetricsPort reads product feedback counts owned by domains/enterprise/feedback.
type FeedbackMetricsPort interface {
	DailyProductFeedbackCounts(ctx context.Context, from, to time.Time) (map[string]float64, error)
	ProductFeedbackCountsByProfiles(ctx context.Context, profileIDs []string, since, asOf time.Time) (map[string]int, error)
}

// BillingMLSignal holds billing ML features computed by domains/commerce/billing.
type BillingMLSignal struct {
	IsYearly          int
	CancelAtPeriodEnd int
	SubscriptionState string
}

// BillingPort abstracts reads of billing.* tables owned by domains/commerce/billing.
type BillingPort interface {
	PaywalledRefs(ctx context.Context, itemIDs, topicIDs, courseIDs, problemIDs []string) (map[string]bool, error)
	MLAccountBillingSignals(ctx context.Context, profileIDs []string, asOf time.Time) (map[string]BillingMLSignal, error)
	MLPayingCohortCandidateIDs(ctx context.Context, asOf time.Time, limit int) ([]string, error)
}

// ClientErrorMetricsPort reads daily error counts owned by domains/admin/clienterror.
type ClientErrorMetricsPort interface {
	DailyCounts(ctx context.Context, from, to time.Time) (map[string]float64, error)
}

// WithCatalogPort wires catalog ownership ports into Repository.
func WithCatalogPort(port CatalogPort) RepositoryOption {
	return func(r *Repository) { r.catalog = port }
}

// WithProfilePort wires profile ownership ports into Repository.
func WithProfilePort(port ProfilePort) RepositoryOption {
	return func(r *Repository) { r.profiles = port }
}

// WithAuthIdentityPort wires auth identity checks into Repository.
func WithAuthIdentityPort(port AuthIdentityPort) RepositoryOption {
	return func(r *Repository) { r.authIdentities = port }
}

// WithDripPreferencePort wires drip preference helpers into Repository.
func WithDripPreferencePort(port DripPreferencePort) RepositoryOption {
	return func(r *Repository) { r.dripPrefs = port }
}

// WithFeedbackMetricsPort wires feedback metrics into Repository.
func WithFeedbackMetricsPort(port FeedbackMetricsPort) RepositoryOption {
	return func(r *Repository) { r.feedbackMetrics = port }
}

// WithClientErrorMetricsPort wires client error metrics into Repository.
func WithClientErrorMetricsPort(port ClientErrorMetricsPort) RepositoryOption {
	return func(r *Repository) { r.clientErrorMetrics = port }
}

// WithBillingPort wires billing ownership ports into Repository.
func WithBillingPort(port BillingPort) RepositoryOption {
	return func(r *Repository) { r.billing = port }
}
