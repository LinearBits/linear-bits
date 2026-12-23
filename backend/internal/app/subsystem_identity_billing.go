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
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/padml"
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
	flags featureflags.Gate,
	padClient *padml.Client,
	lateJobs *lateBillingJobs,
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
	entEngine := entitlement.NewEngine(db)
	entEngine.StartRefresh(backgroundCtx)
	opsNotifier := opsalert.NewFromEnv(opsalert.NewPostgresStore(db.Pool()), mailSvc, mailSvc.ContactTo())

	billingOpts := []billing.HandlerOption{
		billing.WithFeatureGate(flags),
		billing.WithEngine(entEngine),
		billing.WithSupportOpsStore(billingRepo),
		billing.WithLifecycleMailer(billingMailAdapter{svc: mailSvc}),
		billing.WithAlertSink(opsAlertAdapter{notifier: opsNotifier}),
		billing.WithTermsRecorder(termsRecorderAdapter{repo: profileRepo}),
		billing.WithPromoCodes(billing.NewPromoCodeStore(db.Pool())),
	}
	if lateJobs != nil {
		billingOpts = append(billingOpts,
			billing.WithJobsProgress(lateJobs),
			billing.WithHostedResumeDraftUsage(lateJobs.HostedResumeDraftUsage),
		)
	}
	billingHandler := billing.NewHandler(billingRepo, authSvc, cfg, billingOpts...)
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
	feedbackHandler := feedback.NewHandler(feedbackRepo, authSvc, feedback.NewNotifierFromEnv(mailSvc),
		feedback.WithFeatureGate(flags),
		feedback.WithEventBus(events),
		feedback.WithReplyStore(feedbackRepo),
		feedback.WithReplyMailer(supportMailAdapter{svc: mailSvc}),
		feedback.WithAppBaseURL(cfg.AppURL),
		feedback.WithSupportTierResolver(prioritySupportResolver{engine: entEngine, profiles: profileRepo}),
		feedback.WithAIProvider(profileRepo, meteredOpenAIClient(aiGuard, "feedback-ai")),
		feedback.WithMLPredictor(padClient),
	)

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

// lateBillingJobs forwards Jobs-derived billing hooks wired after
// openIdentityAndBilling returns, before Service.Open begins serving requests.
type lateBillingJobs struct {
	progress    billing.JobsProgressSource
	hostedDraft func(context.Context, *identitykit.Profile) *entitlementkit.Allowance
}

func (l *lateBillingJobs) JobsProgress(ctx context.Context, profileID string) (billing.JobsProgress, error) {
	if l == nil || l.progress == nil {
		return billing.JobsProgress{}, nil
	}
	return l.progress.JobsProgress(ctx, profileID)
}

func (l *lateBillingJobs) HostedResumeDraftUsage(ctx context.Context, p *identitykit.Profile) *entitlementkit.Allowance {
	if l == nil || l.hostedDraft == nil {
		return nil
	}
	return l.hostedDraft(ctx, p)
}
