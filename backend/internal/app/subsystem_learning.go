package app

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/LinearBits/linear-bits/internal/domains/admin/youtubestudio"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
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
	"github.com/LinearBits/linear-bits/internal/platform/freeaccess"
	"github.com/LinearBits/linear-bits/internal/platform/runtimeconfig"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/padml"
)

type learningContentBundle struct {
	gamesHandler         *games.Handler
	contentRepo          *content.Repository
	contentHandler       *content.Handler
	freeAccessSvc        *freeaccess.Service
	problemCanvasHandler *problemcanvas.Handler
	prepHandler          *prep.Handler
	learningRepo         *learning.Repository
	learningHandler      *learning.Handler
	padClient            *padml.Client
	searchHandler        *search.Handler
	techskillsHandler    *techskills.Handler
	credentialHandler    *credential.Handler
	certHandler          *certifications.Handler
	orbitHandler         *orbit.Handler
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
	feedbackHandler *feedback.Handler,
	limitsReader *runtimeconfig.Reader,
) (*learningContentBundle, error) {
	gamesRepo := games.NewRepository(db)
	contentRepo := content.NewRepository(db)
	if packCatalog := cfg.ExtensionCatalogPath; packCatalog != "" {
		if err := contentRepo.ApplyExtensionCatalog(ctx, packCatalog); err != nil {
			return nil, fmt.Errorf("apply extension catalog: %w", err)
		}
		if err := contentRepo.ConfigureExtensionCourseAliases(ctx, packCatalog); err != nil {
			return nil, fmt.Errorf("load course routes: %w", err)
		}
	}

	problemCanvasHandler := problemcanvas.NewHandler(
		problemcanvas.NewRepository(db),
		authSvc,
		problemcanvas.WithMaxCanvases(func(ctx context.Context) int {
			return limitsReader.Limits(ctx).ProblemCanvasMaxPerProfile
		}),
	)
	problemCanvasHandler.ConfigureVersionHistory(
		entEngine,
		cfg.StudyCanvasHistoryEnabled,
	)

	learningRepo := learning.NewRepository(db)
	learningHandler := learning.NewHandler(learningRepo, authSvc)
	learningHandler.SetEventBus(events)
	learningHandler.SetEntitlementEngine(entEngine)
	learningHandler.SetActivityDayStore(learningRepo)
	learningHandler.SetWalletMailer(learningMailAdapter{svc: mailSvc})
	learningHandler.ConfigureAI(contentRepo, profileRepo, meteredOpenAIClient(aiGuard, "learning-ai"), 20)
	if !cfg.CodeRunnerDisabled {
		if err := learningHandler.ConfigureRunAttestationV2(learning.RunAttestationV2Config{
			ChallengeSigningKey: cfg.RunChallengeSigningKey,
			ChallengeSigningKID: cfg.RunChallengeSigningKID,
			ResultVerifyKeys:    cfg.RunResultVerifyKeys,
		}); err != nil {
			return nil, fmt.Errorf("runner attestation v2: %w", err)
		}
		if !learningHandler.RunAttestationV2Configured() {
			slog.Warn("app: runner attestation v2 keys unset — challenge/result routes refuse writes during rollout")
		}
		learningHandler.ConfigureRunnerSessionSecret(cfg.RunnerSessionSecret)
		if !learningHandler.RunnerSessionSecretConfigured() {
			slog.Warn("app: RUNNER_SESSION_SECRET unset — metered code execution disabled (POST /api/learning/run-token answers 503)")
		}
	}
	learningHandler.ConfigureRunCeiling(learning.NewRunMintStore(db), cfg.RunCeiling.PerUserMax, cfg.RunCeiling.GlobalMax)
	if err := requireRunCeiling(cfg, learningHandler); err != nil {
		return nil, err
	}

	padCfg := padml.ConfigFromEnv()
	if err := padml.Validate(padCfg); err != nil {
		return nil, err
	}
	padClient := padml.New(padCfg)
	learningHandler.ConfigurePadML(padClient)
	feedbackHandler.SetMLPredictor(padClient)
	if padClient.Available() {
		slog.Info("app: linearml-pad client configured", "baseURL", padCfg.BaseURL)
	}

	freeAccessSvc := freeaccess.NewService(db.Pool())
	contentHandler := content.NewHandler(contentStore{Repository: contentRepo, solutionViews: learningRepo}, authSvc)
	contentHandler.SetEntitlementEngine(entEngine)
	contentHandler.SetFreeSet(freeAccessSvc)

	learningHandler.SetCheckpointGradeKeyLoader(contentGradeKeyBridge{
		Loader: content.NewGradeKeyLoader(contentRepo).SetItemGate(contentHandler),
	})
	learningHandler.SetAIItemGate(contentHandler)
	learningHandler.SetProblemGate(contentHandler)
	learningHandler.SetRecallDojoProblemLoader(contentHandler)
	learningHandler.SetMemoryRoomItemGate(contentHandler)
	learningRepo.SetFreeSet(freeAccessSvc)

	prepHandler := prep.NewHandler(prep.NewRepository(db), authSvc)
	prepHandler.SetItemAccessGate(contentHandler)
	prepHandler.SetSessionGenerator(NewSessionGenerator(db.Q, learningRepo))

	credentialHandler := credential.NewHandler(credentialStore{Repository: credential.NewRepository(db), courseEvidenceAdapter: courseEvidenceAdapter{repo: learningRepo}}, authSvc)
	certHandler := certifications.NewHandler()
	certHandler.ConfigureClaim(authSvc, certEvidenceAdapter{repo: learningRepo}, certMinterAdapter{handler: credentialHandler})
	certHandler.SetEntitlementEngine(entEngine)

	orbitRepo := orbit.NewRepository(db)
	orbitRepo.SetBundledArticleChecker(youtubestudio.IsStudioBundledArticle)
	orbitHandler := orbit.NewHandler(orbitRepo, authSvc)
	orbitHandler.SetAuditExecutor(db.Pool())

	return &learningContentBundle{
		gamesHandler: games.NewHandler(gamesRepo, authSvc, games.WithMatchLimits(func(ctx context.Context) (int, int) {
			limits := limitsReader.Limits(ctx)
			return limits.GamesMatchSubmitsPerHour, limits.GamesMatchResultsPerDay
		})),
		contentRepo:          contentRepo,
		contentHandler:       contentHandler,
		freeAccessSvc:        freeAccessSvc,
		problemCanvasHandler: problemCanvasHandler,
		prepHandler:          prepHandler,
		learningRepo:         learningRepo,
		learningHandler:      learningHandler,
		padClient:            padClient,
		searchHandler:        search.NewHandler(search.NewRepository(db), authSvc),
		techskillsHandler:    techskills.NewHandler(techskills.NewRepository(db), authSvc, techskills.WithIncidentAccess(incidentAnswerAccess(entEngine))),
		credentialHandler:    credentialHandler,
		certHandler:          certHandler,
		orbitHandler:         orbitHandler,
	}, nil
}
