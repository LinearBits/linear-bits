package app

import (
	"context"
	"log/slog"

	"github.com/LinearBits/linear-bits/internal/app/mailrecipients"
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
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/freeaccess"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/padml"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

type engagementAdminBundle struct {
	statusCounter           *observability.StatusCounter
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
	origins         config.Origins
	db              *database.DB
	authSvc         *auth.Handler
	lateAuth        *lateAuthHooks
	profileRepo     *profile.Repository
	billingRepo     *billing.Repository
	billingHandler  *billing.Handler
	jobsHub         *jobsBridge
	prepRepo        *prep.Repository
	prepHandler     *prep.Handler
	flagService     *featureflags.Service
	entEngine       *entitlement.Engine
	freeAccessSvc   *freeaccess.Service
	contentRepo     *content.Repository
	contentHandler  *content.Handler
	lateContent     *lateContentHooks
	learningHandler *learning.Handler
	learningRepo    *learning.Repository
	padClient       *padml.Client
	aiGuard         *aispend.Guard
	opsNotifier     *opsalert.Notifier
	mailSvc         *mail.Service
	mediaStore      storage.Storage
	storedFiles     admin.StoredFilePurger
	erpOperations   erpcontract.OperationsPort // nil without a mounted ERP
	adminOpts       []admin.HandlerOption
}

func openEngagementAndAdmin(deps engagementAdminDeps) *engagementAdminBundle {
	adminOpts := append([]admin.HandlerOption{
		admin.WithMCPTokenRevoker(hostmcp.RevokeAllForProfileTx),
		admin.WithFeatureFlagService(deps.flagService),
		admin.WithPlanTemplatesInvalidator(deps.prepHandler),
		admin.WithClosureBilling(deps.billingHandler),
		admin.WithStoredFilePurger(deps.storedFiles),
		admin.WithRegionalPriceValidator(deps.billingHandler),
		admin.WithEntitlementEngine(deps.entEngine),
		admin.WithFreeAccessService(deps.freeAccessSvc),
		admin.WithFreeLibraryFilter(deps.contentHandler),
		admin.WithCatalogCacheInvalidator(deps.contentHandler),
		admin.WithRunAttestationConfigured(deps.learningHandler.RunAttestationV2Configured()),
		admin.WithMailStatus(deps.mailSvc),
		admin.WithPlatformReportMailer(platformReportMailAdapter{svc: deps.mailSvc}),
		AdminOwnershipWithMedia(deps.db, deps.mediaStore),
	}, deps.adminOpts...)
	if deps.jobsHub.Mounted() {
		adminOpts = append(adminOpts, admin.WithJobsMetrics(deps.jobsHub))
	}
	platformHandler := admin.NewHandler(deps.db, deps.profileRepo, deps.billingRepo, deps.jobsHub.CreditsLedger(), deps.authSvc, adminOpts...)
	telemetry.SetDBSink(platformHandler.RecordDomainTelemetryLog)
	telemetry.SetStructuredLoggingCheck(func(ctx context.Context) bool {
		return platformHandler.AnalyticsIntegrationEnabled(ctx, "structured_logging")
	})
	if deps.lateContent != nil {
		deps.lateContent.freeSolutionLanguages = platformHandler.FreeSolutionLanguages
	}
	youtubeStudioHandler := youtubestudio.NewHandler(
		deps.db, deps.profileRepo, deps.authSvc,
		youtubestudio.WithEntitlementEngine(deps.entEngine),
		youtubestudio.WithStudioAISpend(deps.aiGuard, aiMeterAdapter{guard: deps.aiGuard, source: "youtube-studio"}),
	)

	var (
		notificationEmailWorker *notificationemail.Worker
		reviewDigestWorker      *reminders.ReviewDigestWorker
		reminderHandler         *reminders.ReminderHandler
		onboardingDripWorker    *learndrip.Worker
		progressSummaryWorker   *reminders.ProgressSummaryWorker
		dripUnsubscribeHandler  *reminders.DripUnsubscribeHandler
	)
	referralRewardWorker := admin.NewReferralRewardWorker(
		deps.db.Pool(), deps.mailSvc,
		AdminReferralOwnership(deps.db),
		admin.WithOnReward(func(profileID string) {
			deps.authSvc.InvalidateAuthCache(profileID)
			deps.entEngine.InvalidateResolveCache(profileID)
		}),
	)
	if deps.mailSvc.Available() {
		notifyPool, bypassErr := deps.db.BypassPool(context.Background())
		if bypassErr != nil || notifyPool == nil {
			slog.Warn("notification mail runs without the RLS bypass pool; other tenants' rows stay queued", "error", bypassErr)
			notifyPool = deps.db.Pool()
		}
		notificationEmailWorker = notificationemail.NewWorker(
			notifyPool, deps.mailSvc, reminders.Preferences{},
			notificationemail.WithRecipientPort(mailrecipients.Port{}),
		)
		onboardingDripWorker = learndrip.NewWorker(
			deps.db.Pool(),
			dripMailAdapter{svc: deps.mailSvc},
			DripOwnership(deps.db, deps.profileRepo)...,
		)
		if onboardingDripWorker != nil {
			if deps.lateAuth != nil {
				deps.lateAuth.onboardingDrip = onboardingDripWorker.Start
			}
			dripUnsubscribeHandler = reminders.NewDripUnsubscribeHandler(onboardingDripWorker)
		}
		remProfiles, remAuth, remLearning := ReminderOwnership(deps.db, deps.profileRepo)
		reviewDigestWorker = reminders.NewReviewDigestWorker(
			deps.db.Pool(),
			deps.mailSvc.AppBaseURL(),
			reminders.WithWorkerFeatureGate(deps.flagService),
			reminders.WithFreePracticeItemLoader(deps.prepRepo.CanonicalFreePracticeItemIDsIfPublished),
			reminders.WithDigestPorts(remProfiles, remAuth, deps.contentRepo, remLearning),
		)
		progressSummaryWorker = reminders.NewProgressSummaryWorker(
			deps.db.Pool(),
			deps.mailSvc.AppBaseURL(),
			reminders.WithProgressSummaryPorts(remProfiles, remAuth, remLearning),
		)
		reviewDigestWorker.ConfigureStudyTime(deps.padClient, deps.learningRepo)
		reminderHandler = reminders.NewReminderHandler(
			reminders.NewReminderRepository(deps.db, reminders.WithReminderProfilePort(remProfiles)),
			deps.authSvc,
			reminders.WithFeatureGate(deps.flagService),
		)
	}
	engagementEmailHandler := reminders.NewEngagementEmailHandler(
		deps.db.Pool(), deps.authSvc, progressSummaryWorker != nil,
	)
	engagementHandler := engagement.NewHandler(
		deps.db, deps.authSvc,
		engagement.WithIntegrations(platformHandler),
		engagement.WithReportConfig(platformHandler),
		engagement.WithPlatformReportMailer(platformReportMailAdapter{svc: deps.mailSvc}),
		engagement.WithFeedbackDigestOrigin(deps.origins.AppURL, deps.origins.PublicAppURL),
		engagement.WithProductUpdateOrigins(deps.origins.AppURL, deps.origins.APIPublicURL),
		engagement.WithProductUpdateDeliveryReady(progressSummaryWorker != nil && notificationEmailWorker != nil),
		engagement.WithOwnershipPorts(newEngagementOwnershipPorts(deps.db)),
	)

	backendErrors := clienterror.NewBackendReporter(clienterror.NewRepository(deps.db))
	observability.SetErrorSink(backendErrors.Capture)

	opsOpts := []opsalert.WorkerOption{
		opsalert.WithErrorCollectorHealth(backendErrors.Dropped),
		opsalert.WithWebhookBacklog(opsAlertWebhookBacklogAdapter{db: deps.db}),
		opsalert.WithErrorReportSource(opsAlertErrorReportSource(deps.db)),
		opsalert.WithERP(deps.erpOperations),
	}
	if scanner := learning.NewMLAnomalyScanner(deps.learningRepo, deps.padClient); scanner != nil {
		opsOpts = append(opsOpts, opsalert.WithAnomalySource(mlAnomalySource{scanner: scanner}))
	}
	// One counter per Service: the transport counts 5xx into it and the ops
	// alert worker reads the window, so two Services in a process never mix.
	statusCounter := &observability.StatusCounter{}
	opsWorker := opsalert.NewWorkerFromEnv(deps.opsNotifier, statusCounter, deps.db.Pool(), opsOpts...)

	return &engagementAdminBundle{
		statusCounter:           statusCounter,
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
		clientErrorHandler:      clienterror.NewHandler(clienterror.NewRepository(deps.db, clienterror.WithSourceMapStorage(deps.mediaStore)), deps.authSvc),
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
