//go:build no_learn

package app

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app/internalapi"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/admin/retention"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	hostmcp "github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/internal/platform/runtimeconfig"
	"github.com/LinearBits/linear-bits/shared/aispend"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/learncontract/httpport"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/padml"
)

type serviceLearnFields struct {
	fedLearn *httpport.BridgeClient
}

func (l *serviceLearnFields) ProblemCanvasPrivacy() problemCanvasPrivacy { return nil }

func openLearnForService(
	_ context.Context,
	_ *database.DB,
	_ config.Config,
	_ *auth.Handler,
	_ *entitlement.Engine,
	_ *aispend.Guard,
	_ *mail.Service,
	_ *domainevents.Bus,
	_ *profile.Repository,
	_ *padml.Client,
	_ *featureflags.Service,
	_ *lateContentHooks,
	_ *runtimeconfig.Reader,
	_ storage.Storage,
	lateValueSummary *lateBillingValueSummary,
	fed *internalapi.Federation,
) (serviceLearnFields, error) {
	var client *httpport.BridgeClient
	if fed != nil {
		client = fed.Learn
	}
	if lateValueSummary != nil {
		lateValueSummary.source = remoteLearnValueSummary{client: client}
	}
	return serviceLearnFields{fedLearn: client}, nil
}

type remoteLearnValueSummary struct {
	client *httpport.BridgeClient
}

func (r remoteLearnValueSummary) QueryBillingValueMetrics(ctx context.Context, profileID string) (billing.BillingValueMetrics, error) {
	if r.client == nil || profileID == "" {
		return billing.BillingValueMetrics{}, nil
	}
	summary, err := r.client.ValueSummary(ctx, profileID)
	if err != nil {
		return billing.BillingValueMetrics{}, err
	}
	return billing.BillingValueMetrics{
		SolvedProblems: summary.SolvedCount,
		DueReviews:     summary.ReviewCount,
	}, nil
}

func (s *Service) initInventoryLearn()                                {}
func (s *Service) learnCoreModules(_ string) []coreModule              { return nil }
func (s *Service) waitLearnNotifications()                            {}
func (s *Service) StartContentEmbeddingWorker(_ context.Context)      {}
func (s *Service) learnRetentionTargets() []retention.Target          { return nil }
func learnAdminOpts(_ *serviceLearnFields) []admin.HandlerOption      { return nil }
func notificationEmailPrefs() notificationemail.PreferenceSource      { return nil }
func configureLearnAIMCP(_ *serviceLearnFields, _ *hostmcp.Service)   {}
func anomalySourceForLearn(_ *serviceLearnFields, _ *padml.Client) opsalert.AnomalySource {
	return nil
}

func openEngagementLearnWorkers(
	_ *database.DB,
	_ *serviceLearnFields,
	_ *mail.Service,
	_ featureflags.Gate,
	_ *lateAuthHooks,
	_ *profile.Repository,
	_ *auth.Handler,
	_ *padml.Client,
) bool {
	return false
}

func newWiredSearchRepoForService(db *database.DB, _ *serviceLearnFields) *search.Repository {
	return search.NewRepository(db, search.WithOwnerSearchers(newSearchOwnerSearchers(db)))
}

type fedCatalogCoursesAdapter struct{ client *httpport.BridgeClient }

func (a fedCatalogCoursesAdapter) LearnCatalogCourses(ctx context.Context, courseIDs []string) ([]erp.LearnCatalogCourse, error) {
	rows, err := a.client.CatalogCourses(ctx, courseIDs)
	if err != nil {
		return nil, err
	}
	out := make([]erp.LearnCatalogCourse, len(rows))
	for i, r := range rows {
		out[i] = erp.LearnCatalogCourse{
			ID: r.ID, Title: r.Title, Summary: r.Summary,
			TopicCount: r.TopicCount, ItemCount: r.ItemCount, EstimatedHours: r.EstimatedHours,
		}
	}
	return out, nil
}

func wireLearnInternalAPI(learn *serviceLearnFields, fed *internalapi.Federation, buildCfg *internalapi.BuildConfig, _ *InternalCoreDeps) {
	if buildCfg == nil {
		return
	}
	var client *httpport.BridgeClient
	if learn != nil && learn.fedLearn != nil {
		client = learn.fedLearn
	} else if fed != nil && fed.Learn != nil {
		client = fed.Learn
	}
	if client != nil {
		buildCfg.CatalogCourses = fedCatalogCoursesAdapter{client: client}
	}
}

func wireCrossModuleForService(
	db *database.DB,
	peopleAuth identitykit.Authenticator,
	searchRepo search.Store,
	searchAuth identitykit.Authenticator,
	flags featureflags.Gate,
	learn *serviceLearnFields,
	jobsHub *jobsBridge,
	erpHandler *erpbridge.Handler,
	events *domainevents.Bus,
	fed *internalapi.Federation,
) (*people.Handler, *search.Handler) {
	var learnSource people.LearnSource
	if learn != nil && learn.fedLearn != nil {
		learnSource = internalapi.PeopleLearnSource{Flags: flags, Client: learn.fedLearn}
	} else if fed != nil && fed.Learn != nil {
		learnSource = internalapi.PeopleLearnSource{Flags: flags, Client: fed.Learn}
	}
	return wireCrossModuleWithLearnSource(db, peopleAuth, searchRepo, searchAuth, flags, learnSource, jobsHub, erpHandler, events, fed)
}

func validateEmbeddedCatalogs() error {
	if _, err := newPrivacyRegistry(); err != nil {
		return fmt.Errorf("embedded account-data privacy plan: %w", err)
	}
	return nil
}

func logUnavailableOptionalCatalogs(_ *slog.Logger) {}

func validateCredentialSigningSecret(_ config.Config) error { return nil }

func inspectFreePracticeContract(_ context.Context, _ *pgxpool.Pool) (database.FreePracticeContractStatus, error) {
	return database.FreePracticeContractStatus{Current: true}, nil
}

func requiredReadinessSeedNames() []string { return nil }

func appSeedProbes() database.SeedProbes {
	var countJobtrace database.SeedRowCountProbe
	if jobcontract.HasCompanyCountProbe() {
		countJobtrace = jobcontract.CountJobtraceCompanies
	}
	return database.SeedProbes{
		CountJobtraceCompanies: countJobtrace,
	}
}

func jobsLearnPortsForSubsystem(_ *serviceLearnFields) (jobcontract.LearningEvidenceReader, jobcontract.SkillPrepProvider) {
	return nil, nil
}

func AdminOwnershipWithMedia(db *database.DB, mediaStore storage.Storage) admin.HandlerOption {
	h1 := admin.WithH1Ports(newAdminH1Ports(db, mediaStore))
	return func(h *admin.Handler) { h1(h) }
}

func AdminReferralOwnership(db *database.DB) admin.ReferralRewardWorkerOption {
	return admin.WithReferralOwnershipPorts(adminProfileAdapter{db: db}, adminBillingAdapter{db: db})
}

func adminH1RewardBalancesByIDs(_ context.Context, _ *database.DB, _ []string) (map[string]struct{ XP, Level int }, error) {
	return map[string]struct{ XP, Level int }{}, nil
}

func adminH1LockLearnerXP(_ context.Context, _ pgx.Tx, _ pgtype.UUID) (int, error) {
	return 0, nil
}

func adminH1AdjustLearnerXPTx(_ context.Context, _ pgx.Tx, _ pgtype.UUID, _ int) (int, error) {
	return 0, nil
}

func adminH1LearnerRewardBalance(_ context.Context, _ *database.DB, _ pgtype.UUID) (int, error) {
	return 0, nil
}

func eraseLearnQuestionInvitationsByEmail(_ context.Context, _ profile.Execer, _ string) error {
	return nil
}

func loadProfileRewardBalances(_ context.Context, _ *database.DB, _ []string) (map[string]profile.RewardBalance, error) {
	return map[string]profile.RewardBalance{}, nil
}

type noopERPEnrollmentPort struct{}

func (noopERPEnrollmentPort) ProgressOf(context.Context, string, string) (*erpbridge.LearnProgress, error) {
	return nil, nil
}
func (noopERPEnrollmentPort) ProgressChangedAfter(context.Context, []string, time.Time, string, string, int) ([]erpbridge.LearnProgress, error) {
	return nil, nil
}
func (noopERPEnrollmentPort) ProgressFor(context.Context, []string, []string) ([]erpbridge.LearnProgress, error) {
	return nil, nil
}

type noopERPCatalogPort struct{}

func (noopERPCatalogPort) LearnCatalogCourses(context.Context, []string) ([]erp.LearnCatalogCourse, error) {
	return nil, nil
}
func (noopERPCatalogPort) CourseTitlesByIDs(context.Context, []string) (map[string]string, error) {
	return map[string]string{}, nil
}

type noopERPCredentialPort struct{}

func (noopERPCredentialPort) CredentialByID(context.Context, string) (*erpbridge.CredentialRow, error) {
	return nil, nil
}
func (noopERPCredentialPort) CredentialsForProfilesPage(context.Context, []string, time.Time, string, int) ([]erpbridge.CredentialRow, error) {
	return nil, nil
}

func attachERPBridgeLearnPorts(_ *database.DB, ports *erpbridge.OwnershipPorts) {
	ports.Enrollments = noopERPEnrollmentPort{}
	ports.Catalog = noopERPCatalogPort{}
	ports.Credentials = noopERPCredentialPort{}
}

func searchLearnCoursesFn(_ *database.DB) func(context.Context, string, string, string, int, bool) ([]search.Hit, error) {
	return func(context.Context, string, string, string, int, bool) ([]search.Hit, error) {
		return nil, nil
	}
}

func searchLearnItemsFn(_ *database.DB) func(context.Context, string, string, string, int, bool) ([]search.Hit, error) {
	return func(context.Context, string, string, string, int, bool) ([]search.Hit, error) {
		return nil, nil
	}
}

func attachEngagementLearnPorts(_ *database.DB, ports *engagement.OwnershipPorts) {
	ports.Content = noopEngContentPort{}
	ports.Learning = noopEngLearningPort{}
	ports.Prep = noopEngPrepPort{}
	ports.Reminders = noopEngRemindersPort{}
}

type noopEngContentPort struct{}

func (noopEngContentPort) ProblemIDsByTag(context.Context, string) ([]string, error) { return nil, nil }
func (noopEngContentPort) ProblemTagsForProblems(context.Context, []string, []string) (map[string][]string, error) {
	return map[string][]string{}, nil
}
func (noopEngContentPort) PublishedMemoryRoomIDs(context.Context, string, string) ([]string, error) {
	return nil, nil
}

type noopEngLearningPort struct{}

func (noopEngLearningPort) ActivityDaysInRange(context.Context, time.Time, time.Time) ([]engagement.ActivityDay, error) {
	return nil, nil
}
func (noopEngLearningPort) CohortActivityDays(context.Context, time.Time, time.Time) ([]engagement.ActivityDay, error) {
	return nil, nil
}
func (noopEngLearningPort) ActivityProfileIDsAfter(context.Context, []string, []time.Time, time.Time) (map[string]bool, error) {
	return map[string]bool{}, nil
}
func (noopEngLearningPort) VerifiedSolves(context.Context, []string, time.Time, time.Time, string) ([]engagement.VerifiedSolve, error) {
	return nil, nil
}
func (noopEngLearningPort) SubmissionStatsByProblem(context.Context, []string, time.Time, time.Time, string, []string, bool) (map[string]engagement.SubmissionStats, error) {
	return map[string]engagement.SubmissionStats{}, nil
}
func (noopEngLearningPort) SubmissionCountsBefore(_ context.Context, _ time.Time, profileIDs, _ []string, _ []time.Time) ([]int, error) {
	return make([]int, len(profileIDs)), nil
}
func (noopEngLearningPort) SubmissionFollowedOpeners(_ context.Context, _ time.Time, profileIDs, _ []string, _ []time.Time) ([]bool, error) {
	return make([]bool, len(profileIDs)), nil
}

type noopEngPrepPort struct{}

func (noopEngPrepPort) ListPublishedTemplates(context.Context) ([]engagement.PlanTemplate, error) {
	return nil, nil
}
func (noopEngPrepPort) ListPrepPlans(context.Context, time.Time, string) ([]engagement.PrepPlanRow, error) {
	return nil, nil
}

type noopEngRemindersPort struct{}

func (noopEngRemindersPort) ListProductUpdatePreferences(context.Context, *string, int) ([]engagement.ProductUpdatePref, error) {
	return nil, nil
}
func (noopEngRemindersPort) CountEmailSubscribers(context.Context, []string) (int, int, int, error) {
	return 0, 0, 0, nil
}
func (noopEngRemindersPort) ListPreferenceTransitions(context.Context, time.Time, time.Time) ([]engagement.EmailPreferenceTransition, error) {
	return nil, nil
}
