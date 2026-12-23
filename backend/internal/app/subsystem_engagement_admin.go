package app

import (
	"context"
	"log/slog"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/clienterror"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	hostmcp "github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learndrip"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/freeaccess"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/padml"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

type engagementAdminBundle struct {
	platformHandler         *admin.Handler
	engagementHandler       *engagement.Handler
	youtubeStudioHandler    *youtubestudio.Handler
	referralRewardWorker    *admin.ReferralRewardWorker
	notificationEmailWorker *notificationemail.Worker
	onboardingDripWorker    *learndrip.Worker
	dripUnsubscribeHandler  *reminders.DripUnsubscribeHandler
	reviewDigestWorker      *reminders.ReviewDigestWorker
	progressSummaryWorker   *reminders.ProgressSummaryWorker
	reminderHandler         *reminders.ReminderHandler
	engagementEmailHandler  *reminders.EngagementEmailHandler
	backendErrors           *clienterror.BackendReporter
	clientErrorHandler      *clienterror.Handler
	opsWorker               *opsalert.Worker
	unwind                  func()
}

type engagementAdminDeps struct {
	db              *database.DB
	authSvc         *auth.Handler
	lateAuth        *lateAuthHooks
	profileRepo     *profile.Repository
	billingRepo     *billing.Repository
	billingHandler  *billing.Handler
	jobsHub         *jobsBridge
	prepHandler     *prep.Handler
	flagService     *featureflags.Service
	entEngine       *entitlement.Engine
	freeAccessSvc   *freeaccess.Service
	contentHandler  *content.Handler
	lateContent     *lateContentHooks
	learningHandler *learning.Handler
	learningRepo    *learning.Repository
	padClient       *padml.Client
	aiGuard         *aispend.Guard
	opsNotifier     *opsalert.Notifier
	mailSvc         *mail.Service
	adminOpts       []admin.HandlerOption
}

func openEngagementAndAdmin(deps engagementAdminDeps) *engagementAdminBundle {
	adminOpts := append([]admin.HandlerOption{
		admin.WithMCPTokenRevoker(hostmcp.RevokeAllForProfileTx),
		admin.WithFeatureFlagService(deps.flagService),
	}, deps.adminOpts...)
	platformHandler := admin.NewHandler(deps.db, deps.profileRepo, deps.billingRepo, deps.jobsHub.CreditsLedger(), deps.authSvc, adminOpts...)
	telemetry.SetDBSink(platformHandler.RecordDomainTelemetryLog)
	telemetry.SetStructuredLoggingCheck(func(ctx context.Context) bool {
		return platformHandler.AnalyticsIntegrationEnabled(ctx, "structured_logging")
	})
	platformHandler.SetPlanTemplatesInvalidator(deps.prepHandler)
	platformHandler.SetFeatureFlagService(deps.flagService)
	platformHandler.SetClosureBilling(deps.billingHandler)
	platformHandler.SetStoredFilePurger(deps.jobsHub)
	platformHandler.SetRegionalPriceValidator(deps.billingHandler)
	platformHandler.SetEntitlementEngine(deps.entEngine)
	platformHandler.SetFreeAccessService(deps.freeAccessSvc)
	platformHandler.SetFreeLibraryFilter(deps.contentHandler)
	platformHandler.SetCatalogCacheInvalidator(deps.contentHandler)
	if deps.lateContent != nil {
		deps.lateContent.freeSolutionLanguages = platformHandler.FreeSolutionLanguages
	}
	platformHandler.SetRunAttestationConfigured(deps.learningHandler.RunAttestationV2Configured())
	platformHandler.SetMailStatus(deps.mailSvc)
	platformHandler.SetPlatformReportMailer(platformReportMailAdapter{svc: deps.mailSvc})
	wireJobsCrossModule(deps.jobsHub, deps.billingHandler, platformHandler)
	engagementHandler := engagement.NewHandler(deps.db, deps.authSvc)
	engagementHandler.SetIntegrations(platformHandler)
	engagementHandler.SetReportConfig(platformHandler)
	engagementHandler.SetPlatformReportMailer(platformReportMailAdapter{svc: deps.mailSvc})
	youtubeStudioHandler := youtubestudio.NewHandler(deps.db, deps.profileRepo, deps.authSvc)
	youtubeStudioHandler.SetEntitlementEngine(deps.entEngine)
	youtubeStudioHandler.SetStudioAISpend(deps.aiGuard, aiMeterAdapter{guard: deps.aiGuard, source: "youtube-studio"})

	var (
		notificationEmailWorker *notificationemail.Worker
		reviewDigestWorker      *reminders.ReviewDigestWorker
		reminderHandler         *reminders.ReminderHandler
		onboardingDripWorker    *learndrip.Worker
		progressSummaryWorker   *reminders.ProgressSummaryWorker
		dripUnsubscribeHandler  *reminders.DripUnsubscribeHandler
	)
	referralRewardWorker := admin.NewReferralRewardWorker(deps.db.Pool(), deps.mailSvc)
	referralRewardWorker.SetOnReward(func(profileID string) {
		deps.authSvc.InvalidateAuthCache(profileID)
		deps.entEngine.InvalidateResolveCache(profileID)
	})
	if deps.mailSvc.Available() {
		notifyPool, bypassErr := deps.db.BypassPool(context.Background())
		if bypassErr != nil || notifyPool == nil {
			slog.Warn("notification mail runs without the RLS bypass pool; other tenants' rows stay queued", "error", bypassErr)
			notifyPool = deps.db.Pool()
		}
		notificationEmailWorker = notificationemail.NewWorker(notifyPool, deps.mailSvc, reminders.Preferences{})
		onboardingDripWorker = learndrip.NewWorker(deps.db.Pool(), dripMailAdapter{svc: deps.mailSvc})
		if onboardingDripWorker != nil {
			if deps.lateAuth != nil {
				deps.lateAuth.onboardingDrip = onboardingDripWorker.Start
			}
			dripUnsubscribeHandler = reminders.NewDripUnsubscribeHandler(onboardingDripWorker)
		}
		reviewDigestWorker = reminders.NewReviewDigestWorker(deps.db.Pool(), deps.mailSvc.AppBaseURL(), reminders.WithWorkerFeatureGate(deps.flagService))
		progressSummaryWorker = reminders.NewProgressSummaryWorker(deps.db.Pool(), deps.mailSvc.AppBaseURL())
		reviewDigestWorker.ConfigureStudyTime(deps.padClient, deps.learningRepo)
		reminderHandler = reminders.NewReminderHandler(
			reminders.NewReminderRepository(deps.db), deps.authSvc, reminders.WithFeatureGate(deps.flagService),
		)
	}
	engagementEmailHandler := reminders.NewEngagementEmailHandler(
		deps.db.Pool(), deps.authSvc, progressSummaryWorker != nil,
	)
	engagementHandler.SetProductUpdateDeliveryReady(
		progressSummaryWorker != nil && notificationEmailWorker != nil,
	)

	backendErrors := clienterror.NewBackendReporter(clienterror.NewRepository(deps.db))
	observability.SetErrorSink(backendErrors.Capture)

	opsOpts := []opsalert.WorkerOption{
		opsalert.WithErrorCollectorHealth(backendErrors.Dropped),
	}
	if scanner := learning.NewMLAnomalyScanner(deps.learningRepo, deps.padClient); scanner != nil {
		opsOpts = append(opsOpts, opsalert.WithAnomalySource(mlAnomalySource{scanner: scanner}))
	}
	opsWorker := opsalert.NewWorkerFromEnv(deps.opsNotifier, observability.DefaultStatusCounter, deps.db.Pool(), opsOpts...)

	return &engagementAdminBundle{
		platformHandler:         platformHandler,
		engagementHandler:       engagementHandler,
		youtubeStudioHandler:    youtubeStudioHandler,
		referralRewardWorker:    referralRewardWorker,
		notificationEmailWorker: notificationEmailWorker,
		onboardingDripWorker:    onboardingDripWorker,
		dripUnsubscribeHandler:  dripUnsubscribeHandler,
		reviewDigestWorker:      reviewDigestWorker,
		progressSummaryWorker:   progressSummaryWorker,
		reminderHandler:         reminderHandler,
		engagementEmailHandler:  engagementEmailHandler,
		backendErrors:           backendErrors,
		clientErrorHandler:      clienterror.NewHandler(clienterror.NewRepository(deps.db), deps.authSvc),
		opsWorker:               opsWorker,
		unwind: func() {
			telemetry.SetDBSink(nil)
			telemetry.SetStructuredLoggingCheck(nil)
			observability.SetErrorSink(nil)
			backendErrors.Close()
		},
	}
}

// BootstrapPlatformAdmin ensures the configured admin account exists.
func (s *Service) BootstrapPlatformAdmin(ctx context.Context) {
	if s == nil || !s.Enabled() {
		return
	}
	auth.BootstrapPlatformAdmin(ctx, profile.NewRepository(s.db, s.privacyPlan))
}

// BootstrapSeededTestUsers creates the reserved QA accounts in non-production.
func (s *Service) BootstrapSeededTestUsers(ctx context.Context) {
	if s == nil || !s.Enabled() {
		return
	}
	auth.BootstrapSeededTestUsers(ctx, profile.NewRepository(s.db, s.privacyPlan))
}

// SetLessonMediaStorage uses the same store as the public media routes.
func (s *Service) SetLessonMediaStorage(store admin.LessonMediaStorage) {
	if s != nil && s.platform != nil {
		s.platform.SetLessonMediaStorage(store)
	}
}
