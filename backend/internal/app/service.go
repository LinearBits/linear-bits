// Package app wires domain subsystems and /api/ext/* extension modules into a
// single deployable API surface.
package app

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/app/internalapi"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/clienterror"
	"github.com/LinearBits/linear-bits/internal/domains/admin/engagement"
	"github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio"
	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/career/company"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/career/resume"
	"github.com/LinearBits/linear-bits/internal/domains/career/voiceclone"
	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/extstorage"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	hostmcp "github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/notifications"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/people"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/certifications"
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
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents/outboxpg"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/internal/platform/runtimeconfig"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/padml"
)

// Service is the composition root for core domain subsystems and isolated
// /api/ext/* extension modules.
type Service struct {
	allowCustomFreePractice bool

	// statusCounter counts the 5xx answers the ops alert worker reads.
	statusCounter *observability.StatusCounter

	db              *database.DB
	mediaStore      storage.Storage
	jobsPrivacy     *profile.LegacyJobsPrivacy
	privacyPlan     *privacy.Registry
	flags           *featureflags.Service
	entEngine       *entitlement.Engine
	auth            *auth.Handler
	profiles        *profile.Handler
	games           *games.Handler
	interview       *interview.Handler
	content         *content.Handler
	credential      *credential.Handler
	canvas          *canvas.Handler
	prep            *prep.Handler
	learning        *learning.Handler
	voiceclone      *voiceclone.Handler
	resume          *resume.Handler
	search          *search.Handler
	techskills      *techskills.Handler
	certifications  *certifications.Handler
	billing         *billing.Handler
	enterprise      *billing.CompanyPlans
	calendly        *calendly.Handler
	company         *company.Handler
	feedback        *feedback.Handler
	collab          *collab.Handler
	platform        *admin.Handler
	engagement      *engagement.Handler
	youtubeStudio   *youtubestudio.Handler
	opsAlerts       *opsalert.Worker
	opsNotifier     *opsalert.Notifier
	aiGuard         *aispend.Guard
	clientError     *clienterror.Handler
	backendErrors   *clienterror.BackendReporter
	reminders       *reminders.ReminderHandler
	orbit           *orbit.Handler
	problemCanvases *problemcanvas.Handler
	jobs            *jobsBridge
	erp             *erpbridge.Handler
	erpRequired     bool
	people          *people.Handler
	notifications   *notifications.Handler
	mcpHandler      *hostmcp.Handler
	internalAPI     *internalAPIHandler

	notifyEmail     *notificationemail.Worker
	reviewDigest    *reminders.ReviewDigestWorker
	onboardingDrip  *learndrip.Worker
	progressSummary *reminders.ProgressSummaryWorker
	engagementEmail *reminders.EngagementEmailHandler
	referralRewards *admin.ReferralRewardWorker
	dripUnsubscribe *reminders.DripUnsubscribeHandler

	stopBackground   context.CancelFunc
	backgroundCtx    context.Context
	callbacks        *callbackGroup
	workers          sync.WaitGroup
	catalogWG        *sync.WaitGroup
	telemetryUnwind  func()
	healthMu         sync.Mutex
	healthInFlight   map[int]bool
	modules          []Module
	moduleGates      map[string]func(context.Context) bool
	routes           *httproute.Registry
	skippedModules   []skippedModule
	events           *domainevents.Bus
	eventOutbox      *domainevents.Outbox
	eventOutboxStore *outboxpg.Store
	outboxWebhooks   *outboxpg.WebhookDispatcher
	federation       *internalapi.Federation
	extStorage       *extstorage.Handler
	roomHub          *lateRoomHub
	adminInspectors  *lateAdminInspectors
}

// WorkerDrainTimeout bounds how long Close waits for background workers to
// return after their context is cancelled.
const WorkerDrainTimeout = 5 * time.Second

// ERPCloseTimeout bounds how long Close waits for the embedded ERP runtime
// (background jobs, modules, Redis, and DB pools) to shut down cleanly. It
// follows the worker drain, because workers may still call the ERP.
const ERPCloseTimeout = 5 * time.Second

// collabCloseTimeout bounds how long Close waits for relay re-checks in flight.
const collabCloseTimeout = 2 * time.Second

// Open connects optional Postgres persistence, domain subsystems, and
// registered /api/ext/* modules.
func Open(ctx context.Context, cfg config.Config, opts ...OpenOption) (*Service, error) {
	var openCfg openConfig
	for _, opt := range opts {
		if opt != nil {
			opt(&openCfg)
		}
	}
	llm.ConfigureLocalEndpoints(cfg.AllowLocalLLMEndpoints)
	if err := validateEmbeddedCatalogs(); err != nil {
		return nil, err
	}
	logUnavailableOptionalCatalogs(slog.Default())
	var (
		opened   bool
		cancelBG context.CancelFunc
		cleanup  []func()
	)
	defer func() {
		if opened {
			return
		}
		// Cancel background loops first so every Wait call below can return.
		if cancelBG != nil {
			cancelBG()
		}
		for i := len(cleanup) - 1; i >= 0; i-- {
			cleanup[i]()
		}
	}()

	if strings.TrimSpace(cfg.Database.URL) == "" {
		return nil, errors.New("app: DATABASE_URL is required")
	}
	db, err := database.Open(ctx, cfg.Database, database.WithSeedProbes(appSeedProbes()))
	if err != nil {
		return nil, err
	}
	cleanup = append(cleanup, db.Close)

	legacyJobsPrivacy, err := profile.OpenLegacyJobsPrivacy(ctx, db.Pool().Config().ConnConfig.Database)
	if err != nil {
		return nil, err
	}
	cleanup = append(cleanup, legacyJobsPrivacy.Close)

	mailSvc := mail.NewFromEnv()
	if err := validateBootSecretsAndOrigins(cfg, mailSvc); err != nil {
		return nil, err
	}

	backgroundCtx, stopBackground := context.WithCancel(context.WithoutCancel(ctx))
	cancelBG = stopBackground
	callbacks := &callbackGroup{}
	cleanup = append(cleanup, callbacks.CloseAndWait)

	flagService := featureflags.NewService(db.Pool())
	flagService.Start(backgroundCtx)
	cleanup = append(cleanup, flagService.Wait)

	events := domainevents.New(domainevents.Options{})
	cleanup = append(cleanup, func() { events.Close(0) })
	// Events a business process depends on are stored in platform.event_outbox
	// and relayed from there (domainevents.PublishDurable), so a full queue or a
	// crash delays them instead of losing them. The relay is started with the
	// other background workers.
	eventOutboxStore := outboxpg.New(db.Pool())
	var eventOutbox *domainevents.Outbox
	if eventOutboxStore != nil {
		eventOutbox = domainevents.NewOutbox(eventOutboxStore, domainevents.OutboxOptions{})
		domainevents.DurableTopics(eventOutbox)
	}
	eventOutbox.Attach(events)

	privacyPlan, err := newPrivacyRegistry()
	if err != nil {
		return nil, fmt.Errorf("account-data privacy plan: %w", err)
	}
	padCfg := padml.ConfigFromEnv()
	if err := padml.Validate(padCfg); err != nil {
		return nil, err
	}
	padClient := padml.New(padCfg)
	if padClient.Available() {
		slog.InfoContext(ctx, "app: linearml-pad client configured", "baseURL", padCfg.BaseURL)
	}
	lateJobs, lateValueSummary := &lateBillingJobs{}, &lateBillingValueSummary{}
	lateProfile, lateAuth := &lateProfileHooks{}, &lateAuthHooks{}
	lateHub, lateContent := &lateRoomHub{revokeURL: openCfg.collabRelayRevokeURL}, &lateContentHooks{}
	identity, err := openIdentityAndBilling(backgroundCtx, db, cfg, mailSvc, events, privacyPlan, legacyJobsPrivacy, flagService, padClient, lateJobs, lateValueSummary, lateProfile, lateAuth, openCfg.mediaStore)
	if err != nil {
		return nil, err
	}
	cleanup = append(cleanup, identity.unwind)

	limitsReader := runtimeconfig.NewReader(identity.authSvc.SiteLayout)
	learnBundle, err := openLearningAndContent(
		backgroundCtx, db, cfg, identity.authSvc, identity.entEngine, identity.aiGuard,
		mailSvc, events, identity.profileRepo, padClient, flagService, lateContent, limitsReader, openCfg.mediaStore,
	)
	if err != nil {
		return nil, err
	}
	lateValueSummary.source = learningValueSummaryAdapter{repo: learnBundle.learningRepo}

	erpHandler, erpRequired, err := openERPSubsystem(backgroundCtx, db, cfg, identity.authSvc, identity.billingRepo, mailSvc, events, flagService)
	if err != nil {
		return nil, err
	}
	if erpHandler == nil {
		erpHandler = newUnmountedERPHandler(db, identity.authSvc, flagService)
	}
	fedClients, err := internalapi.OpenFederation(cfg.Core())
	if err != nil {
		return nil, fmt.Errorf("federation clients: %w", err)
	}
	internalapi.LogFederationSummary(ctx, cfg.Federation)
	outboxWebhooks := internalapi.OpenOutboxWebhooks(db, cfg.Core(), fedClients)
	careerBundle, err := openCollabAndCareer(
		backgroundCtx, db, cfg, identity.authSvc, identity.profileRepo,
		learnBundle.learningRepo, learnBundle.credRepo, identity.entEngine,
		mailSvc, identity.aiGuard, identity.hostedDraftSpendGuard,
		learnBundle.techskillsHandler, identity.billingHandler, lateProfile,
		lateHub, callbacks, events, flagService, limitsReader,
		openCfg.mediaStore, jobsERPHiring{bridge: erpHandler}, fedClients,
	)
	if err != nil {
		return nil, err
	}
	cleanup = append(cleanup, careerBundle.unwind)
	if careerBundle.jobsHub != nil {
		lateJobs.hostedDraft = careerBundle.jobsHub.HostedResumeDraftUsage
		if careerBundle.jobsHub.Mounted() {
			lateJobs.progress = careerBundle.jobsHub
		} else if fedClients != nil && fedClients.Jobs != nil {
			lateJobs.progress = internalapi.BillingJobsSource{Client: fedClients.Jobs}
		}
	} else if fedClients != nil && fedClients.Jobs != nil {
		lateJobs.progress = internalapi.BillingJobsSource{Client: fedClients.Jobs}
	}

	remotePrivacy := privacy.NewRemoteCoordinator(internalapi.RemotePrivacyParticipants(fedClients, careerBundle.jobsHub.Mounted())...)
	storedFiles := newAccountStoredFileWiring(
		identity.profileRepo, careerBundle.jobsHub, identity.feedbackRepo, learnBundle.problemCanvasRepo, lateProfile, remotePrivacy,
	)
	adminInspectors := &lateAdminInspectors{}
	adminOpts := []admin.HandlerOption{
		admin.WithLimitsReader(limitsReader),
		admin.WithInterviewRevoker(careerBundle.interviewHandler.RevokeAndEjectSession),
		admin.WithExtensionModulesInspector(adminInspectors.inspectExtensions),
		admin.WithCoreModulesInspector(adminInspectors.inspectCore),
		admin.WithERPModulesInspector(adminInspectors.inspectERP),
		admin.WithLessonMediaStorage(openCfg.mediaStore),
		admin.WithPublicAppURLs(admin.PublicAppURLs{
			Core: cfg.AppURL, Learn: cfg.Federation.LearnPublicURL,
			ERP: cfg.Federation.ERPPublicURL, Jobs: cfg.Federation.JobsPublicURL,
		}),
	}
	erpDetach := wireERPFederationHooks(erpHandler, fedClients, lateProfile, &adminOpts, careerBundle.jobsHub.Mounted())
	adminOpts = append(adminOpts, admin.WithAccountErasure(profile.NewOperatorErasure(identity.profileRepo, erpDetach)))
	engageBundle := openEngagementAndAdmin(engagementAdminDeps{
		origins:         cfg.Origins,
		erpOperations:   erpHandler.OperationsPort(),
		db:              db,
		authSvc:         identity.authSvc,
		lateAuth:        lateAuth,
		profileRepo:     identity.profileRepo,
		billingRepo:     identity.billingRepo,
		billingHandler:  identity.billingHandler,
		jobsHub:         careerBundle.jobsHub,
		prepRepo:        learnBundle.prepRepo,
		prepHandler:     learnBundle.prepHandler,
		flagService:     flagService,
		entEngine:       identity.entEngine,
		freeAccessSvc:   learnBundle.freeAccessSvc,
		contentRepo:     learnBundle.contentRepo,
		contentHandler:  learnBundle.contentHandler,
		lateContent:     lateContent,
		learningHandler: learnBundle.learningHandler,
		learningRepo:    learnBundle.learningRepo,
		padClient:       learnBundle.padClient,
		aiGuard:         identity.aiGuard,
		opsNotifier:     identity.opsNotifier,
		mailSvc:         mailSvc,
		mediaStore:      openCfg.mediaStore,
		storedFiles:     storedFiles,
		adminOpts:       adminOpts,
	})
	cleanup = append(cleanup, engageBundle.unwind)
	flagService.UpdateCapability(featureflags.Erp, erpHandler.Mounted())
	flagService.UpdateCapability(featureflags.Jobs, careerBundle.jobsHub.Mounted())
	notificationsHandler := notifications.NewHandler(notifications.NewRepository(db), identity.authSvc)
	notificationsHandler.Subscribe(events)
	searchRepo := newWiredSearchRepository(db, learnBundle.prepRepo, learnBundle.gamesRepo)
	peopleHandler, searchHandler := wireCrossModule(db, identity.authSvc, searchRepo, identity.authSvc, flagService, learnBundle.learningRepo, learnBundle.credRepo,
		careerBundle.jobsHub, erpHandler, events, fedClients)
	var mcpContent interface {
		ContentCatalog(context.Context) ([]content.ContentCourse, error)
		PublicContentItemByID(context.Context, string) (*content.ContentItem, error)
		ContentProblemByIDWithSecrets(context.Context, string, bool) (*content.ContentProblem, error)
	} = learnBundle.contentRepo
	if learnBundle.contentHandler != nil && learnBundle.contentRepo != nil {
		mcpContent = cachedMCPContent{Repository: learnBundle.contentRepo, cache: learnBundle.contentHandler}
	}
	hostMCP := platformMCP{
		appURL:          cfg.AppURL,
		flags:           flagService,
		search:          searchRepo,
		learning:        learnBundle.learningRepo,
		learningExtra:   learnBundle.learningRepo,
		content:         mcpContent,
		contentGate:     learnBundle.contentHandler,
		prep:            prep.NewRepository(db),
		canvas:          NewCanvasRepository(db),
		calendly:        newCalendlyRepository(db),
		openTimes:       careerBundle.calendlyHandler,
		feedback:        identity.feedbackRepo,
		credentials:     learnBundle.credRepo,
		profileSettings: identity.profileRepo,
		entitlements:    identity.entEngine,
		erp:             erpHandler,
		jobs:            careerBundle.jobsHub,
	}
	wireMCP(careerBundle.jobsHub, hostMCP)
	mcpHandler := hostmcp.New(hostmcp.Deps{
		Store:        hostmcp.NewRepository(db),
		Auth:         identity.authSvc,
		Profiles:     mcpProfileStoreAdapter{repo: identity.profileRepo},
		Flags:        flagService,
		Catalog:      hostMCP.catalog,
		AppURL:       cfg.AppURL,
		APIPublicURL: cfg.Origins.APIPublicURL,
		RegistryAuth: cfg.MCPRegistryAuth,
	})
	learnBundle.learningHandler.ConfigureAIMCP(aiCoachMCPAdapter{svc: mcpHandler.Service()})
	internalAPI, err := openInternalAPIHandler(internalAPIConfig{
		Core:         cfg,
		Database:     db,
		AuthSvc:      identity.authSvc,
		ProfileRepo:  identity.profileRepo,
		LearningRepo: learnBundle.learningRepo,
		CredRepo:     learnBundle.credRepo,
		EntEngine:    identity.entEngine,
		TechSkills:   learnBundle.techskillsHandler,
		Events:       events,
		Flags:        flagService,
		BillingRepo:  identity.billingRepo,
		ContentRepo:  learnBundle.contentRepo,
	})
	if err != nil {
		return nil, fmt.Errorf("internal API: %w", err)
	}
	cleanup = append(cleanup, func() {
		closeCtx, cancel := context.WithTimeout(context.Background(), ERPCloseTimeout)
		defer cancel()
		_ = erpHandler.Close(closeCtx)
	})

	svc := &Service{
		allowCustomFreePractice: cfg.AllowCustomFreePractice,

		db:              db,
		mediaStore:      openCfg.mediaStore,
		jobsPrivacy:     legacyJobsPrivacy,
		privacyPlan:     privacyPlan,
		flags:           flagService,
		entEngine:       identity.entEngine,
		auth:            identity.authSvc,
		profiles:        identity.profileHandler,
		games:           learnBundle.gamesHandler,
		interview:       careerBundle.interviewHandler,
		content:         learnBundle.contentHandler,
		credential:      learnBundle.credentialHandler,
		canvas:          careerBundle.canvasHandler,
		problemCanvases: learnBundle.problemCanvasHandler,
		jobs:            careerBundle.jobsHub,
		erp:             erpHandler,
		erpRequired:     erpRequired,
		people:          peopleHandler,
		notifications:   notificationsHandler,
		mcpHandler:      mcpHandler,
		internalAPI:     internalAPI,
		prep:            learnBundle.prepHandler,
		learning:        learnBundle.learningHandler,
		voiceclone:      careerBundle.voicecloneHandler,
		resume:          careerBundle.resumeHandler,
		search:          searchHandler,
		techskills:      learnBundle.techskillsHandler,
		certifications:  learnBundle.certHandler,
		billing:         identity.billingHandler,
		enterprise:      identity.companyPlans,
		calendly:        careerBundle.calendlyHandler,
		company:         careerBundle.companyHandler,
		feedback:        identity.feedbackHandler,
		orbit:           learnBundle.orbitHandler,
		collab:          careerBundle.collabHandler,
		platform:        engageBundle.platformHandler,
		engagement:      engageBundle.engagementHandler,
		youtubeStudio:   engageBundle.youtubeStudioHandler,
		opsAlerts:       engageBundle.opsWorker,
		statusCounter:   engageBundle.statusCounter,
		opsNotifier:     identity.opsNotifier,
		aiGuard:         identity.aiGuard,
		backendErrors:   engageBundle.backendErrors,
		clientError:     engageBundle.clientErrorHandler,
		reminders:       engageBundle.reminderHandler,
		engagementEmail: engageBundle.engagementEmailHandler,

		notifyEmail:     engageBundle.notificationEmailWorker,
		reviewDigest:    engageBundle.reviewDigestWorker,
		onboardingDrip:  engageBundle.onboardingDripWorker,
		progressSummary: engageBundle.progressSummaryWorker,
		referralRewards: engageBundle.referralRewardWorker,
		dripUnsubscribe: engageBundle.dripUnsubscribeHandler,

		stopBackground:   stopBackground,
		backgroundCtx:    backgroundCtx,
		callbacks:        callbacks,
		events:           events,
		eventOutbox:      eventOutbox,
		eventOutboxStore: eventOutboxStore,
		outboxWebhooks:   outboxWebhooks,
		federation:       fedClients,
		catalogWG:        identity.catalogWG,
		extStorage:       extstorage.NewHandler(extstorage.NewRepository(db), identity.authSvc),
		roomHub:          lateHub,
		adminInspectors:  adminInspectors,
		telemetryUnwind:  engageBundle.unwind,
		healthInFlight:   map[int]bool{},
	}

	builtModules, err := buildModules(ModuleDeps{
		DB:       db,
		Config:   cfg,
		Auth:     identity.authSvc,
		Sessions: identity.authSvc,
		Flags:    flagService,
		Gate:     flagService,
		Catalog:  identity.entEngine,
		ERP:      erpHandler,
		Events:   events,
	}, svc.mountedCoreModules(), privacyPlan)
	if err != nil {
		return nil, err
	}
	cleanup = append(cleanup, func() { closeModules(builtModules.modules) })

	svc.modules = builtModules.modules
	svc.moduleGates = builtModules.gates
	svc.skippedModules = builtModules.skipped
	wireExtensionCapabilities(svc)

	if err := svc.wireFeatureGates(flagService); err != nil {
		return nil, err
	}
	svc.wireAdminInspectors()
	opened = true
	return svc, nil
}

// Database returns the Postgres handle when persistence is enabled.
func (s *Service) Database() *database.DB {
	if s == nil {
		return nil
	}
	return s.db
}

// Enabled reports whether Postgres persistence is active.
func (s *Service) Enabled() bool {
	return s != nil
}

// PingDatabase round-trips a query to Postgres for readiness probes (and checks
// the mounted ERP pool when ERP was explicitly requested by configuration).
func (s *Service) PingDatabase(ctx context.Context) error {
	if !s.Enabled() {
		if config.IsDevelopment() && !config.IsProduction() {
			return nil
		}
		return errDatabaseLifecycleUnavailable
	}
	if err := s.db.Pool().Ping(ctx); err != nil {
		return err
	}
	if s.erpRequired {
		if !s.erp.Mounted() {
			return errors.New("required erp subsystem not mounted")
		}
		return s.erp.CheckHealth(ctx)
	}
	return nil
}

// Close is Shutdown with every step given its full timeout.
func (s *Service) Close() { s.Shutdown(context.Background()) }

// timeWithin is limit, or the time ctx has left when that is less.
func timeWithin(ctx context.Context, limit time.Duration) time.Duration {
	deadline, ok := ctx.Deadline()
	if !ok {
		return limit
	}
	return max(0, min(limit, time.Until(deadline)))
}

type cachedMCPContent struct {
	*content.Repository
	cache *content.Handler
}

func (c cachedMCPContent) ContentCatalog(ctx context.Context) ([]content.ContentCourse, error) {
	return c.cache.CachedPublicCatalog(ctx)
}
