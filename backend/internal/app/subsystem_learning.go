package app

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/certifications"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/orbit"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/domains/learning/problemcanvas"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/freeaccess"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/internal/platform/runtimeconfig"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/padml"
)

type learningContentBundle struct {
	gamesRepo            *games.Repository
	gamesHandler         *games.Handler
	contentRepo          *content.Repository
	contentHandler       *content.Handler
	freeAccessSvc        *freeaccess.Service
	problemCanvasRepo    *problemcanvas.Repository
	problemCanvasHandler *problemcanvas.Handler
	prepRepo             *prep.Repository
	prepHandler          *prep.Handler
	learningRepo         *learning.Repository
	learningHandler      *learning.Handler
	padClient            *padml.Client
	techskillsHandler    *techskills.Handler
	credRepo             *credential.Repository
	credentialHandler    *credential.Handler
	certHandler          *certifications.Handler
	orbitHandler         *orbit.Handler
}

// lateContentHooks breaks the startup cycle between contentHandler (built in
// openLearningAndContent) and platformHandler.FreeSolutionLanguages (built in
// openEngagementAndAdmin).
type lateContentHooks struct {
	freeSolutionLanguages func(context.Context) []string
}

func openLearningAndContent(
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
) (*learningContentBundle, error) {
	contentRepo := content.NewRepository(db, ContentOwnership()...)
	prepRepo := NewPrepRepository(db)
	freeAccessSvc := freeaccess.NewService(
		db.Pool(),
		freeaccess.WithFreeSetLoader(prepRepo.FreeSetItemIDs),
		freeaccess.WithSettingsLoader(func(ctx context.Context) ([]byte, bool, error) {
			return auth.LoadSiteConfigValue(ctx, db.Pool(), "freeAccess")
		}),
		freeaccess.WithCourseTitleLoader(contentRepo.CourseTitlesByIDs),
	)
	learnOpts := append([]learning.RepositoryOption{
		learning.WithFreeSet(freeAccessSvc),
		learning.WithPrepPlanReader(prepRepo),
		learning.WithSceneImageStorage(mediaStore),
	}, learningOwnershipOptions(db, contentRepo, profileRepo)...)
	learningRepo := learning.NewRepository(db, learnOpts...)
	gamesRepo := games.NewRepository(db, GamesOwnership(profileRepo, learningRepo)...)
	if packCatalog := cfg.ExtensionCatalogPath; packCatalog != "" {
		if err := contentRepo.ApplyExtensionCatalog(ctx, packCatalog); err != nil {
			return nil, fmt.Errorf("apply extension catalog: %w", err)
		}
		if err := contentRepo.ConfigureExtensionCourseAliases(ctx, packCatalog); err != nil {
			return nil, fmt.Errorf("load course routes: %w", err)
		}
	}

	problemCanvasRepo := problemcanvas.NewRepository(
		db,
		problemcanvas.WithItemCatalog(contentRepo),
		problemcanvas.WithVersionStorage(mediaStore),
	)
	problemCanvasHandler := problemcanvas.NewHandler(
		problemCanvasRepo,
		authSvc,
		problemcanvas.WithMaxCanvases(func(ctx context.Context) int {
			return limitsReader.Limits(ctx).ProblemCanvasMaxPerProfile
		}),
		problemcanvas.WithFeatureGate(flagService),
	)
	problemCanvasHandler.ConfigureVersionHistory(
		entEngine,
		cfg.StudyCanvasHistoryEnabled,
	)

	contentHandler := content.NewHandler(
		contentStore{Repository: contentRepo, solutionViews: learningRepo},
		authSvc,
		content.WithEntitlementEngine(entEngine),
		content.WithFreeSet(freeAccessSvc),
		content.WithFreeSolutionLanguages(func(ctx context.Context) []string {
			if lateContent != nil && lateContent.freeSolutionLanguages != nil {
				return lateContent.freeSolutionLanguages(ctx)
			}
			return nil
		}),
	)

	learningHandler := learning.NewHandler(
		learningRepo,
		authSvc,
		learning.WithFeatureGate(flagService),
		learning.WithEventBus(events),
		learning.WithEntitlementEngine(entEngine),
		learning.WithActivityDayStore(learningRepo),
		learning.WithWalletMailer(learningMailAdapter{svc: mailSvc}),
		learning.WithCheckpointGradeKeyLoader(contentGradeKeyBridge{
			Loader: content.NewGradeKeyLoader(contentRepo, content.WithGradeKeyItemGate(contentHandler)),
		}),
		learning.WithAIItemGate(contentHandler),
		learning.WithProblemGate(contentHandler),
		learning.WithRecallDojoProblemLoader(contentHandler),
		learning.WithMemoryRoomItemGate(contentHandler),
	)
	platformChatFallbacks := meteredPlatformChatClients(aiGuard, "learning-ai")
	primaryPlatformChat := meteredOpenAIClient(aiGuard, "learning-ai")
	if len(platformChatFallbacks) > 0 {
		primaryPlatformChat = platformChatFallbacks[0]
	}
	learningHandler.ConfigureAI(contentRepo, profileRepo, primaryPlatformChat, 20)
	learningHandler.ConfigurePlatformFallbacks(platformChatFallbacks)
	if !cfg.CodeRunnerDisabled {
		if err := learningHandler.ConfigureRunAttestationV2(learning.RunAttestationV2Config{
			ChallengeSigningKey: cfg.RunChallengeSigningKey,
			ChallengeSigningKID: cfg.RunChallengeSigningKID,
			ResultVerifyKeys:    cfg.RunResultVerifyKeys,
		}); err != nil {
			return nil, fmt.Errorf("runner attestation v2: %w", err)
		}
		if !learningHandler.RunAttestationV2Configured() {
			slog.WarnContext(ctx, "app: runner attestation v2 keys unset — challenge/result routes refuse writes during rollout")
		}
		learningHandler.ConfigureRunnerSessionSecret(cfg.RunnerSessionSecret)
		if !learningHandler.RunnerSessionSecretConfigured() {
			slog.WarnContext(ctx, "app: RUNNER_SESSION_SECRET unset — metered code execution disabled (POST /api/learning/run-token answers 503)")
		}
	}
	learningHandler.ConfigureRunCeiling(learning.NewRunMintStore(db), cfg.RunCeiling.PerUserMax, cfg.RunCeiling.GlobalMax)
	if err := requireRunCeiling(cfg, learningHandler); err != nil {
		return nil, err
	}

	learningHandler.ConfigurePadML(padClient)

	prepHandler := prep.NewHandler(
		prepRepo,
		authSvc,
		prep.WithFeatureGate(flagService),
		prep.WithItemAccessGate(contentHandler),
		prep.WithSessionGenerator(NewSessionGenerator(generatorCatalogAdapter{content: contentRepo, learning: learningRepo}, learningRepo)),
	)

	credRepo := credential.NewRepository(db, CredentialOwnership(db, contentRepo, learningRepo, profileRepo)...)
	credentialHandler := credential.NewHandler(
		credentialStore{Repository: credRepo, courseEvidenceAdapter: courseEvidenceAdapter{repo: learningRepo}},
		authSvc,
		credential.WithFeatureGate(flagService),
		credential.WithEventBus(events),
	)
	certHandler := certifications.NewHandler(
		certifications.WithFeatureGate(flagService),
		certifications.WithEntitlementEngine(entEngine),
	)
	certHandler.ConfigureClaim(authSvc, certEvidenceAdapter{repo: learningRepo}, certMinterAdapter{handler: credentialHandler})

	orbitOpts := append(OrbitOwnership(db, contentRepo, profileRepo),
		orbit.WithPlanTemplateChecker(prepRepo.PlanTemplateVisible),
	)
	orbitRepo := orbit.NewRepository(db, orbitOpts...)
	orbitHandler := orbit.NewHandler(
		orbitRepo,
		authSvc,
		orbit.WithFeatureGate(flagService),
		orbit.WithAuditExecutor(db.Pool()),
	)

	return &learningContentBundle{
		gamesRepo: gamesRepo,
		gamesHandler: games.NewHandler(gamesRepo, authSvc, games.WithMatchLimits(func(ctx context.Context) (int, int) {
			limits := limitsReader.Limits(ctx)
			return limits.GamesMatchSubmitsPerHour, limits.GamesMatchResultsPerDay
		})),
		contentRepo:          contentRepo,
		contentHandler:       contentHandler,
		freeAccessSvc:        freeAccessSvc,
		problemCanvasRepo:    problemCanvasRepo,
		problemCanvasHandler: problemCanvasHandler,
		prepRepo:             prepRepo,
		prepHandler:          prepHandler,
		learningRepo:         learningRepo,
		learningHandler:      learningHandler,
		padClient:            padClient,
		techskillsHandler: techskills.NewHandler(
			techskills.NewRepository(db),
			authSvc,
			techskills.WithFeatureGate(flagService),
			techskills.WithIncidentAccess(incidentAnswerAccess(entEngine)),
		),
		credRepo:          credRepo,
		credentialHandler: credentialHandler,
		certHandler:       certHandler,
		orbitHandler:      orbitHandler,
	}, nil
}
