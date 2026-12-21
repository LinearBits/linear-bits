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

func openEngagementAndAdmin(
	db *database.DB,
	authSvc *auth.Handler,
	profileRepo *profile.Repository,
	billingRepo *billing.Repository,
	billingHandler *billing.Handler,
	jobsHub *jobsBridge,
	prepHandler *prep.Handler,
	flagService *featureflags.Service,
	entEngine *entitlement.Engine,
	freeAccessSvc *freeaccess.Service,
	contentHandler *content.Handler,
	learningHandler *learning.Handler,
	learningRepo *learning.Repository,
	padClient *padml.Client,
	aiGuard *aispend.Guard,
	opsNotifier *opsalert.Notifier,
	mailSvc *mail.Service,
	adminOpts ...admin.HandlerOption,
) *engagementAdminBundle {
	adminOpts = append([]admin.HandlerOption{
		admin.WithMCPTokenRevoker(hostmcp.RevokeAllForProfileTx),
		admin.WithFeatureFlagService(flagService),
	}, adminOpts...)
	platformHandler := admin.NewHandler(db, profileRepo, billingRepo, jobsHub.CreditsLedger(), authSvc, adminOpts...)
	telemetry.SetDBSink(platformHandler.RecordDomainTelemetryLog)
	telemetry.SetStructuredLoggingCheck(func(ctx context.Context) bool {
		return platformHandler.AnalyticsIntegrationEnabled(ctx, "structured_logging")
	})
	platformHandler.SetPlanTemplatesInvalidator(prepHandler)
	platformHandler.SetFeatureFlagService(flagService)
	platformHandler.SetClosureBilling(billingHandler)
	platformHandler.SetStoredFilePurger(jobsHub)
	platformHandler.SetRegionalPriceValidator(billingHandler)
	platformHandler.SetEntitlementEngine(entEngine)
	platformHandler.SetFreeAccessService(freeAccessSvc)
	platformHandler.SetFreeLibraryFilter(contentHandler)
	platformHandler.SetCatalogCacheInvalidator(contentHandler)
	contentHandler.SetFreeSolutionLanguages(platformHandler.FreeSolutionLanguages)
	platformHandler.SetRunAttestationConfigured(learningHandler.RunAttestationV2Configured())
	platformHandler.SetMailStatus(mailSvc)
	platformHandler.SetPlatformReportMailer(platformReportMailAdapter{svc: mailSvc})
	wireJobsCrossModule(jobsHub, billingHandler, platformHandler)
	engagementHandler := engagement.NewHandler(db, authSvc)
	engagementHandler.SetIntegrations(platformHandler)
	engagementHandler.SetReportConfig(platformHandler)
	engagementHandler.SetPlatformReportMailer(platformReportMailAdapter{svc: mailSvc})
	youtubeStudioHandler := youtubestudio.NewHandler(db, profileRepo, authSvc)
	youtubeStudioHandler.SetEntitlementEngine(entEngine)
	youtubeStudioHandler.SetStudioAISpend(aiGuard, aiMeterAdapter{guard: aiGuard, source: "youtube-studio"})

	var (
		notificationEmailWorker *notificationemail.Worker
		reviewDigestWorker      *reminders.ReviewDigestWorker
		reminderHandler         *reminders.ReminderHandler
		onboardingDripWorker    *learndrip.Worker
		progressSummaryWorker   *reminders.ProgressSummaryWorker
		dripUnsubscribeHandler  *reminders.DripUnsubscribeHandler
	)
	referralRewardWorker := admin.NewReferralRewardWorker(db.Pool(), mailSvc)
	referralRewardWorker.SetOnReward(func(profileID string) {
		authSvc.InvalidateAuthCache(profileID)
		entEngine.InvalidateResolveCache(profileID)
	})
	if mailSvc.Available() {
		notifyPool, bypassErr := db.BypassPool(context.Background())
		if bypassErr != nil || notifyPool == nil {
			slog.Warn("notification mail runs without the RLS bypass pool; other tenants' rows stay queued", "error", bypassErr)
			notifyPool = db.Pool()
		}
		notificationEmailWorker = notificationemail.NewWorker(notifyPool, mailSvc, reminders.Preferences{})
		onboardingDripWorker = learndrip.NewWorker(db.Pool(), dripMailAdapter{svc: mailSvc})
		if onboardingDripWorker != nil {
			authSvc.SetOnboardingDrip(onboardingDripWorker.Start)
			dripUnsubscribeHandler = reminders.NewDripUnsubscribeHandler(onboardingDripWorker)
		}
		reviewDigestWorker = reminders.NewReviewDigestWorker(db.Pool(), mailSvc.AppBaseURL())
		progressSummaryWorker = reminders.NewProgressSummaryWorker(db.Pool(), mailSvc.AppBaseURL())
		reviewDigestWorker.ConfigureStudyTime(padClient, learningRepo)
		reminderHandler = reminders.NewReminderHandler(
			reminders.NewReminderRepository(db), authSvc,
		)
	}
	engagementEmailHandler := reminders.NewEngagementEmailHandler(
		db.Pool(), authSvc, progressSummaryWorker != nil,
	)
	engagementHandler.SetProductUpdateDeliveryReady(
		progressSummaryWorker != nil && notificationEmailWorker != nil,
	)

	backendErrors := clienterror.NewBackendReporter(clienterror.NewRepository(db))
	observability.SetErrorSink(backendErrors.Capture)

	opsWorker := opsalert.NewWorkerFromEnv(opsNotifier, observability.DefaultStatusCounter, db.Pool())
	opsWorker.SetErrorCollectorHealth(backendErrors.Dropped)
	if scanner := learning.NewMLAnomalyScanner(learningRepo, padClient); scanner != nil {
		opsWorker.SetAnomalySource(mlAnomalySource{scanner: scanner})
	}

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
		clientErrorHandler:      clienterror.NewHandler(clienterror.NewRepository(db), authSvc),
		opsWorker:               opsWorker,
		unwind: func() {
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
