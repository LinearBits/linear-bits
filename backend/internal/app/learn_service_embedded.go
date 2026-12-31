//go:build !no_learn

package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/app/internalapi"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/admin/retention"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	hostmcp "github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/authoring"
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
	"github.com/LinearBits/linear-bits/internal/platform/freeaccess"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/internal/platform/runtimeconfig"
	"github.com/LinearBits/linear-bits/shared/aispend"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/padml"
)

type serviceLearnFields struct {
	contentRepo     *content.Repository
	learningRepo    *learning.Repository
	credRepo        *credential.Repository
	prepRepo        *prep.Repository
	gamesRepo       *games.Repository
	games           *games.Handler
	content         *content.Handler
	credential      *credential.Handler
	prep            *prep.Handler
	learning        *learning.Handler
	techskills      *techskills.Handler
	certifications  *certifications.Handler
	orbit           *orbit.Handler
	problemCanvases *problemcanvas.Handler
	problemCanvasR  *problemcanvas.Repository
	freeAccessSvc   *freeaccess.Service
	reminders       *reminders.ReminderHandler
	reviewDigest    *reminders.ReviewDigestWorker
	onboardingDrip  *learndrip.Worker
	progressSummary *reminders.ProgressSummaryWorker
	engagementEmail *reminders.EngagementEmailHandler
	dripUnsubscribe *reminders.DripUnsubscribeHandler
	studyEvents     studyEventCounter
}

func (l *serviceLearnFields) LearningRepo() *learning.Repository {
	if l == nil {
		return nil
	}
	return l.learningRepo
}

func (l *serviceLearnFields) CredRepo() *credential.Repository {
	if l == nil {
		return nil
	}
	return l.credRepo
}

func (l *serviceLearnFields) ProblemCanvasPrivacy() problemCanvasPrivacy {
	if l == nil || l.problemCanvasR == nil {
		return nil
	}
	return l.problemCanvasR
}

func openLearnForService(
	ctx context.Context,
	db *database.DB,
	cfg config.Config,
	authSvc *auth.Handler,
	entEngine *entitlement.Engine,
	aiGuard *aispend.Guard,
	mailSvc *mail.Service,
	events *domainevents.Bus,
	profileRepo *profile.Repository,
	padClient *padml.Client,
	flagService *featureflags.Service,
	lateContent *lateContentHooks,
	limitsReader *runtimeconfig.Reader,
	mediaStore storage.Storage,
	lateValueSummary *lateBillingValueSummary,
	_ *internalapi.Federation,
) (serviceLearnFields, error) {
	b, err := openLearningAndContent(
		ctx, db, cfg, authSvc, entEngine, aiGuard, mailSvc, events,
		profileRepo, padClient, flagService, lateContent, limitsReader, mediaStore,
	)
	if err != nil {
		return serviceLearnFields{}, err
	}
	if lateValueSummary != nil {
		lateValueSummary.source = learningValueSummaryAdapter{repo: b.learningRepo}
	}
	fields := serviceLearnFields{
		contentRepo:     b.contentRepo,
		learningRepo:    b.learningRepo,
		credRepo:        b.credRepo,
		prepRepo:        b.prepRepo,
		gamesRepo:       b.gamesRepo,
		games:           b.gamesHandler,
		content:         b.contentHandler,
		credential:      b.credentialHandler,
		prep:            b.prepHandler,
		learning:        b.learningHandler,
		techskills:      b.techskillsHandler,
		certifications:  b.certHandler,
		orbit:           b.orbitHandler,
		problemCanvases: b.problemCanvasHandler,
		problemCanvasR:  b.problemCanvasRepo,
		freeAccessSvc:   b.freeAccessSvc,
	}
	if b.learningRepo != nil {
		fields.studyEvents = b.learningRepo
	}
	return fields, nil
}

func (s *Service) initInventoryLearn() {
	s.reminders = reminders.NewReminderHandler(nil, nil)
	s.engagementEmail = &reminders.EngagementEmailHandler{}
	s.dripUnsubscribe = &reminders.DripUnsubscribeHandler{}
}

func (s *Service) learnCoreModules(slot string) []coreModule {
	switch slot {
	case "games":
		return []coreModule{{name: "games", category: CategoryLearning, routes: s.games}}
	case "problem-canvases":
		return []coreModule{{name: "problem-canvases", category: CategoryLearning, routes: s.problemCanvases}}
	case "content":
		return []coreModule{
			{name: "content", category: CategoryLearning, routes: s.content},
			{name: "credentials", category: CategoryLearning, routes: s.credential, flag: featureflags.Credentials},
			{name: "prep", category: CategoryLearning, routes: s.prep},
			{name: "learning", category: CategoryLearning, routes: s.learning, flag: featureflags.Learn},
			{name: "ai-coach", category: CategoryPlatform, routes: s.aiCoachRoutes(), flag: featureflags.AICoach, optional: true},
		}
	case "tech":
		return []coreModule{
			{name: "tech-skills", category: CategoryLearning, routes: s.techskills, flag: featureflags.Tech},
			{name: "certifications", category: CategoryLearning, routes: s.certifications, flag: featureflags.Certifications},
		}
	case "orbit":
		return []coreModule{
			{name: "orbit", category: CategoryLearning, routes: s.orbit, flag: featureflags.Orbit},
			{name: "authoring", category: CategoryPlatform, routes: s.authoringRoutes(), optional: true},
		}
	case "reminders":
		return []coreModule{
			{name: "reminders", category: CategoryEngagement, routes: s.reminders, optional: true, workers: []WorkerSource{s.reviewDigest}},
			{name: "engagement-email", category: CategoryEngagement, routes: s.engagementEmail, optional: true, workers: []WorkerSource{s.progressSummary}},
			{name: "drip-unsubscribe", category: CategoryEngagement, routes: s.dripUnsubscribe, optional: true, workers: []WorkerSource{s.onboardingDrip}},
		}
	default:
		return nil
	}
}

func (s *Service) authoringRoutes() routeRegistrar {
	if !authoring.Enabled() {
		return nil
	}
	return registerFunc(func(mux httproute.Router) { authoring.Register(mux, s) })
}

func (s *Service) aiCoachRoutes() routeRegistrar {
	if s.learning == nil {
		return nil
	}
	return registerFunc(func(mux httproute.Router) { s.learning.RegisterCoachChat(mux) })
}

func (s *Service) waitLearnNotifications() {
	if s != nil && s.learning != nil {
		s.learning.WaitNotifications()
	}
}

func (s *Service) StartContentEmbeddingWorker(ctx context.Context) {
	if s == nil || !s.Enabled() || s.learning == nil {
		return
	}
	s.runWorker(ctx, "content-embedding", func(ctx context.Context) {
		learning.StartContentEmbeddingWorker(
			ctx,
			NewLearningRepository(s.db),
			meteredOpenAIClient(s.aiGuard, "embeddings"),
			s.learning.InvalidateEmbeddedCatalog,
		)
	})
}

func (s *Service) learnRetentionTargets() []retention.Target {
	targets := []retention.Target{
		retention.AuthTokenTarget("daily_challenge_attempts", games.PurgeDailyChallengeAttempts),
		retention.OutboxTarget("learning_email_preference_changes", reminders.PurgeEmailPreferenceChanges),
	}
	if s != nil && s.mediaStore != nil {
		targets = append(targets, retention.ProblemCanvasVersionsTarget(problemcanvas.PurgeVersionsWithStorage(s.mediaStore)))
	}
	return targets
}

func newWiredSearchRepoForService(db *database.DB, learn *serviceLearnFields) *search.Repository {
	if learn == nil {
		return search.NewRepository(db, search.WithOwnerSearchers(newSearchOwnerSearchers(db)))
	}
	return newWiredSearchRepository(db, learn.prepRepo, learn.gamesRepo)
}

func wireLearnInternalAPI(learn *serviceLearnFields, _ *internalapi.Federation, buildCfg *internalapi.BuildConfig, coreDeps *InternalCoreDeps) {
	if learn == nil {
		return
	}
	if buildCfg != nil && learn.contentRepo != nil {
		buildCfg.CatalogCourses = catalogCoursesAdapter{repo: learn.contentRepo}
	}
	if coreDeps != nil {
		var studyEvents studyEventCounter
		if learn.learningRepo != nil {
			studyEvents = learn.learningRepo
		}
		coreDeps.LearningEvidence = newJobsLearningEvidenceAdapter(studyEvents, learn.learningRepo, learn.credRepo)
		coreDeps.SkillPrep = newJobsTechSkillsAdapter(learn.techskills)
	}
}

type catalogCoursesAdapter struct{ repo *content.Repository }

func (a catalogCoursesAdapter) LearnCatalogCourses(ctx context.Context, courseIDs []string) ([]erp.LearnCatalogCourse, error) {
	rows, err := a.repo.LearnCatalogCourses(ctx, courseIDs)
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

func configureLearnAIMCP(learn *serviceLearnFields, mcpSvc *hostmcp.Service) {
	if learn == nil || learn.learning == nil || mcpSvc == nil {
		return
	}
	learn.learning.ConfigureAIMCP(aiCoachMCPAdapter{svc: mcpSvc})
}

func learnAdminOpts(learn *serviceLearnFields) []admin.HandlerOption {
	if learn == nil {
		return nil
	}
	return []admin.HandlerOption{
		admin.WithPlanTemplatesInvalidator(learn.prep),
		admin.WithFreeLibraryFilter(learn.content),
		admin.WithCatalogCacheInvalidator(learn.content),
		admin.WithRunAttestationConfigured(learn.learning.RunAttestationV2Configured()),
		admin.WithFreeAccessService(learn.freeAccessSvc),
	}
}

func notificationEmailPrefs() notificationemail.PreferenceSource {
	return reminders.Preferences{}
}

func anomalySourceForLearn(learn *serviceLearnFields, padClient *padml.Client) opsalert.AnomalySource {
	if learn == nil || learn.learningRepo == nil {
		return nil
	}
	if scanner := learning.NewMLAnomalyScanner(learn.learningRepo, padClient); scanner != nil {
		return mlAnomalySource{scanner: scanner}
	}
	return nil
}

func openEngagementLearnWorkers(
	db *database.DB,
	learn *serviceLearnFields,
	mailSvc *mail.Service,
	flags featureflags.Gate,
	lateAuth *lateAuthHooks,
	profileRepo *profile.Repository,
	authSvc *auth.Handler,
	padClient *padml.Client,
) bool {
	if learn == nil {
		return false
	}
	if mailSvc != nil && mailSvc.Available() {
		learn.onboardingDrip = learndrip.NewWorker(
			db.Pool(),
			dripMailAdapter{svc: mailSvc},
			DripOwnership(db, profileRepo)...,
		)
		if learn.onboardingDrip != nil {
			if lateAuth != nil {
				lateAuth.onboardingDrip = learn.onboardingDrip.Start
			}
			learn.dripUnsubscribe = reminders.NewDripUnsubscribeHandler(learn.onboardingDrip)
		}
		remProfiles, remAuth, remLearning := ReminderOwnership(db, profileRepo)
		learn.reviewDigest = reminders.NewReviewDigestWorker(
			db.Pool(),
			mailSvc.AppBaseURL(),
			reminders.WithWorkerFeatureGate(flags),
			reminders.WithFreePracticeItemLoader(learn.prepRepo.CanonicalFreePracticeItemIDsIfPublished),
			reminders.WithDigestPorts(remProfiles, remAuth, learn.contentRepo, remLearning),
		)
		learn.progressSummary = reminders.NewProgressSummaryWorker(
			db.Pool(),
			mailSvc.AppBaseURL(),
			reminders.WithProgressSummaryPorts(remProfiles, remAuth, remLearning),
		)
		learn.reviewDigest.ConfigureStudyTime(padClient, learn.learningRepo)
		learn.reminders = reminders.NewReminderHandler(
			reminders.NewReminderRepository(db, reminders.WithReminderProfilePort(remProfiles)),
			authSvc,
			reminders.WithFeatureGate(flags),
		)
	}
	learn.engagementEmail = reminders.NewEngagementEmailHandler(
		db.Pool(), authSvc, learn.progressSummary != nil,
	)
	return learn.progressSummary != nil
}
