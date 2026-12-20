// Package app wires domain subsystems and /api/ext/* extension modules into a
// single deployable API surface.
package app

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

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
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/mail"
)

// Service is the composition root for core domain subsystems and isolated
// /api/ext/* extension modules.
type Service struct {
	allowCustomFreePractice bool

	db              *database.DB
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

	notifyEmail     *notificationemail.Worker
	reviewDigest    *reminders.ReviewDigestWorker
	onboardingDrip  *learndrip.Worker
	progressSummary *reminders.ProgressSummaryWorker
	engagementEmail *reminders.EngagementEmailHandler
	referralRewards *admin.ReferralRewardWorker
	dripUnsubscribe *reminders.DripUnsubscribeHandler

	stopBackground context.CancelFunc
	backgroundCtx  context.Context
	workers        sync.WaitGroup
	modules        []Module
	moduleGates    map[string]func(context.Context) bool
	routes         *httproute.Registry
	skippedModules []skippedModule
	events         *domainevents.Bus
	extStorage     *extstorage.Handler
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
func Open(ctx context.Context, cfg config.Config) (*Service, error) {
	llm.ConfigureLocalEndpoints(cfg.AllowLocalLLMEndpoints)
	if err := validateEmbeddedCatalogs(); err != nil {
		return nil, err
	}
	logUnavailableOptionalCatalogs()
	db, err := database.Open(ctx, cfg.Database)
	if err != nil || db == nil {
		return nil, err
	}
	opened := false
	defer func() {
		if !opened {
			db.Close()
		}
	}()

	legacyJobsPrivacy, err := profile.OpenLegacyJobsPrivacy(ctx, db.Pool().Config().ConnConfig.Database)
	if err != nil {
		return nil, err
	}
	defer func() {
		if !opened {
			legacyJobsPrivacy.Close()
		}
	}()

	mailSvc := mail.NewFromEnv()
	if err := validateBootSecretsAndOrigins(cfg, mailSvc); err != nil {
		return nil, err
	}

	backgroundCtx, stopBackground := context.WithCancel(context.WithoutCancel(ctx))
	defer func() {
		if !opened {
			stopBackground()
		}
	}()

	flagService := featureflags.NewService(db.Pool())
	flagService.Start(backgroundCtx)

	events := domainevents.New(domainevents.Options{})
	defer func() {
		if !opened {
			events.Close(0)
		}
	}()

	privacyPlan, err := newPrivacyRegistry()
	if err != nil {
		return nil, fmt.Errorf("account-data privacy plan: %w", err)
	}
	identity, err := openIdentityAndBilling(backgroundCtx, db, cfg, mailSvc, events, privacyPlan)
	if err != nil {
		return nil, err
	}
	identity.profileRepo.SetLegacyJobsPrivacy(legacyJobsPrivacy)
	defer func() {
		if !opened {
			identity.unwind()
		}
	}()

	learnBundle, err := openLearningAndContent(
		backgroundCtx,
		db,
		cfg,
		identity.authSvc,
		identity.entEngine,
		identity.aiGuard,
		mailSvc,
		events,
		identity.profileRepo,
		identity.feedbackHandler,
	)
	if err != nil {
		return nil, err
	}

	careerBundle, err := openCollabAndCareer(
		backgroundCtx,
		db,
		cfg,
		identity.authSvc,
		identity.profileRepo,
		identity.entEngine,
		mailSvc,
		identity.aiGuard,
		identity.hostedDraftSpendGuard,
		learnBundle.techskillsHandler,
		identity.billingHandler,
		identity.profileHandler,
	)
	if err != nil {
		return nil, err
	}
	defer func() {
		if !opened {
			careerBundle.unwind()
		}
	}()

	engageBundle := openEngagementAndAdmin(
		db,
		identity.authSvc,
		identity.profileRepo,
		identity.billingRepo,
		identity.billingHandler,
		careerBundle.jobsHub,
		learnBundle.prepHandler,
		flagService,
		identity.entEngine,
		learnBundle.freeAccessSvc,
		learnBundle.contentHandler,
		learnBundle.learningHandler,
		learnBundle.learningRepo,
		learnBundle.padClient,
		identity.aiGuard,
		identity.opsNotifier,
		mailSvc,
		admin.WithInterviewRevoker(careerBundle.interviewHandler.RevokeAndEjectSession),
	)
	defer func() {
		if !opened {
			engageBundle.unwind()
		}
	}()

	erpHandler, erpRequired, err := openERPSubsystem(backgroundCtx, db, cfg, identity.authSvc, identity.billingRepo, mailSvc, events)
	if err != nil {
		return nil, err
	}
	if erpHandler == nil {
		// The bridge is served without a runtime too: /api/erp/status reports
		// mounted=false and runtime routes answer 503 erp_not_mounted.
		erpHandler = erpbridge.NewHandler(nil, db, identity.authSvc)
	}
	var erpDetach profile.ERPDetachHook
	if erpHandler.Mounted() {
		engageBundle.platformHandler.SetERPSyncHook(erpHandler.SyncPadProfile)
		identity.profileHandler.SetERPSyncHook(erpHandler.SyncPadProfile)
		identity.profileHandler.SetERPClosureHooks(erpHandler.WorkspacesLeftWithoutAdmin, erpHandler.DetachPadProfile)
		identity.profileHandler.SetERPExportHook(erpHandler.ExportWorkspacesForProfile)
		erpDetach = erpHandler.DetachPadProfile
	}
	engageBundle.platformHandler.SetAccountErasure(profile.NewOperatorErasure(identity.profileRepo, erpDetach))
	flagService.SetCapability(featureflags.Erp, erpHandler.Mounted())
	flagService.SetCapability(featureflags.Jobs, careerBundle.jobsHub.Mounted())
	peopleHandler := people.NewHandler(db, identity.authSvc)
	notificationsHandler := notifications.NewHandler(notifications.NewRepository(db), identity.authSvc)
	notificationsHandler.Subscribe(events)
	learnBundle.credentialHandler.SetEventBus(events)
	careerBundle.calendlyHandler.SetEventBus(events)
	identity.feedbackHandler.SetEventBus(events)
	wireCrossModule(peopleHandler, learnBundle.searchHandler, flagService, learnBundle.learningRepo, credential.NewRepository(db),
		careerBundle.jobsHub, erpHandler, events)
	var mcpContent interface {
		ContentCatalog(context.Context) ([]content.ContentCourse, error)
		PublicContentItemByID(context.Context, string) (*content.ContentItem, error)
		ContentProblemByIDWithSecrets(context.Context, string, bool) (*content.ContentProblem, error)
	} = learnBundle.contentRepo
	if learnBundle.contentHandler != nil && learnBundle.contentRepo != nil {
		mcpContent = cachedMCPContent{Repository: learnBundle.contentRepo, cache: learnBundle.contentHandler}
	}
	hostMCP := platformMCP{
		appURL:        cfg.AppURL,
		flags:         flagService,
		search:        search.NewRepository(db),
		learning:      learnBundle.learningRepo,
		learningExtra: learnBundle.learningRepo,
		content:       mcpContent,
		contentGate:   learnBundle.contentHandler,
		prep:          prep.NewRepository(db),
		canvas:        canvas.NewRepository(db),
		calendly:      calendly.NewRepository(db),
		feedback:      feedback.NewRepository(db),
		credentials:   credential.NewRepository(db),
		erp:           erpHandler,
		jobs:          careerBundle.jobsHub,
	}
	wireMCP(careerBundle.jobsHub, hostMCP)
	mcpHandler := hostmcp.New(hostmcp.Deps{
		Store:        hostmcp.NewRepository(db),
		Auth:         identity.authSvc,
		Profiles:     identity.profileRepo,
		Flags:        flagService,
		Catalog:      hostMCP.catalog,
		AppURL:       cfg.AppURL,
		APIPublicURL: cfg.Origins.APIPublicURL,
		RegistryAuth: cfg.MCPRegistryAuth,
	})
	learnBundle.learningHandler.ConfigureAIMCP(aiCoachMCPAdapter{svc: mcpHandler.Service()})
	defer func() {
		if !opened {
			closeCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			_ = erpHandler.Close(closeCtx)
		}
	}()

	svc := &Service{
		allowCustomFreePractice: cfg.AllowCustomFreePractice,

		db:              db,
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
		prep:            learnBundle.prepHandler,
		learning:        learnBundle.learningHandler,
		voiceclone:      careerBundle.voicecloneHandler,
		resume:          careerBundle.resumeHandler,
		search:          learnBundle.searchHandler,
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

		stopBackground: stopBackground,
		backgroundCtx:  backgroundCtx,
		events:         events,
		extStorage:     extstorage.NewHandler(extstorage.NewRepository(db), identity.authSvc),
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
	defer func() {
		if !opened {
			events.Close(0)
			closeModules(builtModules.modules)
		}
	}()

	svc.modules = builtModules.modules
	svc.moduleGates = builtModules.gates
	svc.skippedModules = builtModules.skipped
	wireExtensionCapabilities(svc)

	if err := svc.wireFeatureGates(flagService); err != nil {
		return nil, err
	}
	svc.platform.SetExtensionModulesInspector(func(inspectCtx context.Context) []admin.ExtensionModuleStatus {
		statuses := svc.InspectModules(inspectCtx)
		out := make([]admin.ExtensionModuleStatus, len(statuses))
		for i, st := range statuses {
			out[i] = admin.ExtensionModuleStatus{
				Name:          st.Name,
				Category:      st.Category,
				RoutePrefix:   st.RoutePrefix,
				Flag:          st.Flag,
				Mounted:       st.Mounted,
				Enabled:       st.Enabled,
				SkipReason:    st.SkipReason,
				HasWorkers:    st.HasWorkers,
				HasHealth:     st.HasHealth,
				Healthy:       st.Healthy,
				HealthError:   st.HealthError,
				PrivacyTables: st.PrivacyTables,
				Requires:      st.Requires,
			}
		}
		return out
	})
	svc.platform.SetCoreModulesInspector(func() []admin.CoreModuleStatus {
		statuses := svc.InspectCoreModules()
		out := make([]admin.CoreModuleStatus, len(statuses))
		for i, st := range statuses {
			out[i] = admin.CoreModuleStatus(st)
		}
		return out
	})
	svc.platform.SetERPModulesInspector(func(inspectCtx context.Context) admin.ERPModulesSnapshot {
		if svc.erp == nil {
			return admin.ERPModulesSnapshot{Modules: []admin.ERPModuleStatus{}}
		}
		st := svc.erp.Status(inspectCtx)
		mods := make([]admin.ERPModuleStatus, len(st.Modules))
		for i, m := range st.Modules {
			mods[i] = admin.ERPModuleStatus{
				ID:               m.ID,
				Suite:            m.Suite,
				Title:            m.Title,
				Description:      m.Description,
				Version:          m.Version,
				Core:             m.Core,
				EnabledByDefault: m.EnabledByDefault,
				CatalogStatus:    m.CatalogStatus,
				DependsOn:        m.DependsOn,
				Routes:           m.Routes,
				PublicRoutes:     m.PublicRoutes,
				EntityCount:      m.EntityCount,
				FunctionCount:    m.FunctionCount,
			}
		}
		return admin.ERPModulesSnapshot{
			Mounted: st.Mounted,
			Healthy: st.Healthy,
			Modules: mods,
		}
	})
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
	return s != nil && s.db != nil && s.db.Pool() != nil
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

// Shutdown stops background loops, the event bus, modules and the database.
// Each step takes its own timeout or the time ctx has left, whichever is less.
func (s *Service) Shutdown(ctx context.Context) {
	if s == nil {
		return
	}
	if s.stopBackground != nil {
		s.stopBackground()
	}
	// Drain queued domain events before closing the embedded ERP runtime and DB
	// pools so subscribers complete against live dependencies.
	s.events.Close(timeWithin(ctx, EventDrainTimeout))
	s.waitForWorkers(timeWithin(ctx, WorkerDrainTimeout))
	if s.erp.Mounted() {
		erpCtx, erpCancel := context.WithTimeout(ctx, ERPCloseTimeout)
		_ = s.erp.Close(erpCtx)
		erpCancel()
	}
	billing.ClearDefaultEngineIf(s.entEngine)
	if s.collab != nil {
		collabCtx, collabCancel := context.WithTimeout(ctx, collabCloseTimeout)
		s.collab.Close(collabCtx)
		collabCancel()
	}
	if s.voiceclone != nil {
		s.voiceclone.Close()
	}
	if s.auth != nil {
		s.auth.Close()
	}
	if s.backendErrors != nil {
		observability.SetErrorSink(nil)
		s.backendErrors.Close()
	}
	closeModules(s.modules)
	if s.platform != nil {
		s.platform.CloseTelemetryLogs(timeWithin(ctx, admin.TelemetryLogDrainTimeout))
	}
	s.jobsPrivacy.Close()
	if s.db != nil {
		s.db.Close()
	}
}

type cachedMCPContent struct {
	*content.Repository
	cache *content.Handler
}

func (c cachedMCPContent) ContentCatalog(ctx context.Context) ([]content.ContentCourse, error) {
	return c.cache.CachedPublicCatalog(ctx)
}
