package app

import (
	"context"
	"fmt"
	"strings"
	"sync"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	hostmcp "github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/mail"
)

type identityBillingBundle struct {
	profileRepo           *profile.Repository
	authSvc               *auth.Handler
	entEngine             *entitlement.Engine
	billingRepo           *billing.Repository
	billingHandler        *billing.Handler
	companyPlans          *billing.CompanyPlans
	opsNotifier           *opsalert.Notifier
	aiGuard               *aispend.Guard
	hostedDraftSpendGuard *aispend.AccountGuard
	feedbackHandler       *feedback.Handler
	profileHandler        *profile.Handler
	catalogWG             *sync.WaitGroup
	unwind                func()
}

func openIdentityAndBilling(
	backgroundCtx context.Context,
	db *database.DB,
	cfg config.Config,
	mailSvc *mail.Service,
	events *domainevents.Bus,
	privacyPlan *privacy.Registry,
) (*identityBillingBundle, error) {
	databaseURL := strings.TrimSpace(cfg.DatabaseURL)
	profileRepo := profile.NewRepository(db, privacyPlan)
	// Built below, once billing exists: nobody signs in before wiring is done.
	var companyPlans *billing.CompanyPlans
	authSvc, err := auth.NewHandler(
		auth.NewAccounts(db, profileRepo, auth.WithMCPTokenRevoker(hostmcp.RevokeAllForProfileTx)),
		databaseURL,
		mailSvc,
		auth.WithCompanySeatClaim(func(ctx context.Context, profileID, verifiedEmail string) (bool, error) {
			if companyPlans == nil {
				return false, nil
			}
			return companyPlans.ClaimSeat(ctx, profileID, verifiedEmail)
		}),
	)
	if err != nil {
		if authSvc != nil {
			authSvc.Close()
		}
		return nil, fmt.Errorf("session manager: %w", err)
	}
	authSvc.SetEventBus(events)
	if databaseURL != "" && !authSvc.SessionsEnabled() {
		authSvc.Close()
		return nil, fmt.Errorf("DATABASE_URL is set but session storage is unavailable")
	}

	billingRepo := billing.NewRepository(db)
	billingHandler := billing.NewHandler(billingRepo, authSvc, cfg)

	entEngine := entitlement.NewEngine(db)
	entEngine.StartRefresh(backgroundCtx)
	billingHandler.SetEngine(entEngine)
	billingHandler.SetSupportOpsStore(billingRepo)
	billingHandler.SetLifecycleMailer(billingMailAdapter{svc: mailSvc})

	opsNotifier := opsalert.NewFromEnv(opsalert.NewPostgresStore(db.Pool()), mailSvc, mailSvc.ContactTo())
	billingHandler.SetAlertSink(opsAlertAdapter{notifier: opsNotifier})
	billingHandler.SetTermsRecorder(termsRecorderAdapter{repo: profileRepo})
	billingHandler.SetPromoCodes(billing.NewPromoCodeStore(db.Pool()))
	companyPlans = billing.NewCompanyPlans(billingHandler, billing.NewCompanyStore(db))

	aiUsageLedger := aispend.NewPostgresLedger(db.Pool())
	aiGuard := aispend.NewGuardFromEnv(aiUsageLedger, opsAlertAdapter{notifier: opsNotifier})
	var hostedDraftSpendGuard *aispend.AccountGuard
	if cfg.JobsHostedResumeDraftsEnabled {
		hostedDraftSpendGuard = aispend.NewAccountGuard(aispend.AccountGuardOptions{
			Ledger:       aiUsageLedger,
			CeilingCents: aispend.AccountDailyCeilingFromEnv("ACCOUNT_AI_DAILY_CEILING_CENTS", 50),
		})
	}

	mailSvc.SetSendLedger(admin.MailSendLedger(db))
	authSvc.SetTermsRecorder(func(ctx context.Context, profileID, surface string) error {
		_, err := profileRepo.RecordTermsAcceptance(ctx, profileID, surface)
		return err
	})
	var catalogWG sync.WaitGroup
	billing.StartCatalogRefreshWG(backgroundCtx, db, &catalogWG)

	feedbackRepo := feedback.NewRepository(db)
	feedbackHandler := feedback.NewHandler(feedbackRepo, authSvc, feedback.NewNotifierFromEnv(mailSvc))
	feedbackHandler.SetReplyStore(feedbackRepo)
	feedbackHandler.SetReplyMailer(supportMailAdapter{svc: mailSvc})
	feedbackHandler.SetAppBaseURL(cfg.AppURL)
	feedbackHandler.SetSupportTierResolver(prioritySupportResolver{engine: entEngine, profiles: profileRepo})
	feedbackHandler.SetAIProvider(profileRepo, meteredOpenAIClient(aiGuard, "feedback-ai"))

	profileHandler := profile.NewHandler(profileRepo, authSvc)
	profileHandler.SetAIWriteAccess(func(ctx context.Context, p *identitykit.Profile, coach, jobs bool) (int, string) {
		return requireProfileAIWriteEntitlement(ctx, entEngine, p, coach, jobs)
	})
	profileHandler.SetBillingCanceller(billingHandler)
	profileHandler.SetTermsRecorder(profileRepo)

	return &identityBillingBundle{
		profileRepo:           profileRepo,
		authSvc:               authSvc,
		entEngine:             entEngine,
		billingRepo:           billingRepo,
		billingHandler:        billingHandler,
		companyPlans:          companyPlans,
		opsNotifier:           opsNotifier,
		aiGuard:               aiGuard,
		hostedDraftSpendGuard: hostedDraftSpendGuard,
		feedbackHandler:       feedbackHandler,
		profileHandler:        profileHandler,
		catalogWG:             &catalogWG,
		unwind: func() {
			authSvc.Close()
			catalogWG.Wait()
			entEngine.Wait()
		},
	}, nil
}
