package app

import (
	"context"
	"errors"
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
	"github.com/LinearBits/linear-bits/internal/platform/garnet"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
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
	feedbackRepo          *feedback.Repository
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
	legacyJobsPrivacy *profile.LegacyJobsPrivacy,
	flags featureflags.Gate,
	padClient *padml.Client,
	lateJobs *lateBillingJobs,
	lateValueSummary *lateBillingValueSummary,
	lateProfile *lateProfileHooks,
	lateAuth *lateAuthHooks,
	mediaStore storage.Storage,
) (*identityBillingBundle, error) {
	databaseURL := strings.TrimSpace(cfg.DatabaseURL)
	profileRepo := profile.NewRepository(db, privacyPlan, profileRepositoryOptions(db, legacyJobsPrivacy)...)
	// Built below, once billing exists: nobody signs in before wiring is done.
	var companyPlans *billing.CompanyPlans
	authOpts := []auth.Option{
		auth.WithHandlerProfileAuthPort(ProfileAuthAdapter{}),
		auth.WithOrigins(cfg.Origins),
		auth.WithPlatformAdminEmail(cfg.PlatformAdmin.Email),
		auth.WithSessionPoolMaxOpen(cfg.Cache.SessionPoolMaxOpen),
		auth.WithCompanySeatClaim(func(ctx context.Context, profileID, verifiedEmail string) (bool, error) {
			if companyPlans == nil {
				return false, nil
			}
			return companyPlans.ClaimSeat(ctx, profileID, verifiedEmail)
		}),
		auth.WithEventBus(events),
		auth.WithFeatureGate(flags),
		auth.WithTermsRecorder(func(ctx context.Context, profileID, surface string) error {
			_, err := profileRepo.RecordTermsAcceptance(ctx, profileID, surface)
			return err
		}),
		auth.WithOnboardingDrip(func(ctx context.Context, profileID string) {
			if lateAuth != nil && lateAuth.onboardingDrip != nil {
				lateAuth.onboardingDrip(ctx, profileID)
			}
		}),
	}
	if cfg.Cache.RedisURL != "" {
		if gc, gErr := garnet.New(cfg.Cache.RedisURL); gErr != nil {
			return nil, fmt.Errorf("garnet session client: %w", gErr)
		} else if gc != nil {
			authOpts = append(authOpts, auth.WithGarnetClient(gc))
		}
	}
	authSvc, err := auth.NewHandler(
		auth.NewAccounts(db, profileRepo,
			auth.WithMCPTokenRevoker(hostmcp.RevokeAllForProfileTx),
			auth.WithProfileAuthPort(ProfileAuthAdapter{}),
		),
		databaseURL,
		mailSvc,
		authOpts...,
	)
	if err != nil {
		if authSvc != nil {
			authSvc.Close()
		}
		return nil, fmt.Errorf("session manager: %w", err)
	}
	if databaseURL != "" && !authSvc.SessionsEnabled() {
		authSvc.Close()
		return nil, fmt.Errorf("DATABASE_URL is set but session storage is unavailable")
	}

	billingRepo := NewBillingRepository(db)
	entEngine := NewEntitlementEngine(db)
	entEngine.StartRefresh(backgroundCtx)
	opsNotifier := opsalert.NewFromEnv(opsalert.NewPostgresStore(db.Pool()), mailSvc, mailSvc.ContactTo())

	billingOpts := []billing.HandlerOption{
		billing.WithFeatureGate(flags),
		billing.WithEngine(entEngine),
		billing.WithSupportOpsStore(billingRepo),
		billing.WithLifecycleMailer(billingMailAdapter{svc: mailSvc}),
		billing.WithAlertSink(opsAlertAdapter{notifier: opsNotifier}),
		billing.WithTermsRecorder(termsRecorderAdapter{repo: profileRepo}),
		billing.WithPromoCodes(newBillingPromoCodeStore(db)),
		billing.WithValueSummaryStore(lateValueSummary),
	}
	if lateJobs != nil {
		billingOpts = append(billingOpts,
			billing.WithJobsProgress(lateJobs),
			billing.WithHostedResumeDraftUsage(lateJobs.HostedResumeDraftUsage),
		)
	}
	billingHandler := billing.NewHandler(billingRepo, authSvc, cfg, billingOpts...)
	companyPlans = billing.NewCompanyPlans(billingHandler, newBillingCompanyStore(db))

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
	var catalogWG sync.WaitGroup
	billing.StartCatalogRefreshWG(backgroundCtx, db, &catalogWG)

	feedbackRepo := feedback.NewRepository(
		db,
		feedback.WithProfilePort(feedbackProfileAdapter{repo: profileRepo, db: db}),
		feedback.WithScreenshotStorage(mediaStore),
	)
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

	profileHandler := profile.NewHandler(profileRepo, authSvc,
		profile.WithFeatureGate(flags),
		profile.WithAIWriteAccess(func(ctx context.Context, p *identitykit.Profile, coach, jobs bool) (int, string) {
			return requireProfileAIWriteEntitlement(ctx, entEngine, p, coach, jobs)
		}),
		profile.WithBillingCanceller(billingHandler),
		profile.WithTermsRecorder(profileRepo),
		profile.WithAccountCloser(lateProfile),
		profile.WithERPSyncHook(func(ctx context.Context, profileID, email, displayName string) {
			if lateProfile != nil && lateProfile.erpSync != nil {
				lateProfile.erpSync(ctx, profileID, email, displayName)
			}
		}),
		profile.WithERPClosureHooks(
			func(ctx context.Context, profileID, verifiedEmail string) ([]string, error) {
				if lateProfile == nil || lateProfile.erpAdminCheck == nil {
					return nil, nil
				}
				return lateProfile.erpAdminCheck(ctx, profileID, verifiedEmail)
			},
			func(ctx context.Context, profileID, verifiedEmail string) error {
				if lateProfile == nil || lateProfile.erpDetach == nil {
					return nil
				}
				return lateProfile.erpDetach(ctx, profileID, verifiedEmail)
			},
		),
		profile.WithERPExportHook(func(ctx context.Context, profileID, verifiedEmail string) ([]map[string]any, error) {
			if lateProfile == nil || lateProfile.erpExport == nil {
				return nil, nil
			}
			return lateProfile.erpExport(ctx, profileID, verifiedEmail)
		}),
	)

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
		feedbackRepo:          feedbackRepo,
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

// lateAuthHooks forwards onboarding drip wiring constructed after authSvc,
// before Service.Open begins serving requests.
type lateAuthHooks struct {
	onboardingDrip func(context.Context, string)
}

// lateProfileHooks forwards closure and ERP hooks constructed after
// openIdentityAndBilling returns, before Service.Open begins serving requests.
type lateProfileHooks struct {
	closer        profile.AccountCloser
	erpSync       func(ctx context.Context, profileID, email, displayName string)
	erpAdminCheck profile.ERPAdminCheck
	erpDetach     profile.ERPDetachHook
	erpExport     profile.ERPExportHook
}

func (l *lateProfileHooks) AnonymizeProfile(ctx context.Context, profileID string) (bool, error) {
	if l == nil || l.closer == nil {
		return false, errors.New("account closure unavailable")
	}
	return l.closer.AnonymizeProfile(ctx, profileID)
}

func (l *lateProfileHooks) EraseJobsAccount(ctx context.Context, profileID, verifiedEmail string) error {
	if l == nil || l.closer == nil {
		return errors.New("account closure unavailable")
	}
	return l.closer.EraseJobsAccount(ctx, profileID, verifiedEmail)
}

func (l *lateProfileHooks) ExportProfileData(ctx context.Context, profileID string) (map[string]any, error) {
	if l == nil || l.closer == nil {
		return nil, errors.New("account export unavailable")
	}
	return l.closer.ExportProfileData(ctx, profileID)
}

func (l *lateProfileHooks) RecordClosureAudit(ctx context.Context, profileID, summary string) error {
	if l == nil || l.closer == nil {
		return errors.New("account closure unavailable")
	}
	return l.closer.RecordClosureAudit(ctx, profileID, summary)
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
