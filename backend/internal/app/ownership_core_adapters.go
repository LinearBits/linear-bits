package app

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/career/company"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// AdminOwnership gives the admin console its access to the tables other
// domains own. It is exported so the console's database tests run against the
// same wiring as the server.
func AdminOwnership(db *database.DB) admin.HandlerOption {
	return AdminOwnershipWithMedia(db, nil)
}

func NewBillingRepository(db *database.DB) *billing.Repository {
	return billing.NewRepository(
		db,
		billing.WithProfileStore(profile.NewBillingProfileStore()),
		billing.WithSubscriptionItemsStore(entitlementSubscriptionItemsAdapter{}),
	)
}

func newBillingPromoCodeStore(db *database.DB) billing.PromoCodes {
	return billing.NewPromoCodeStore(
		db.Pool(),
		billing.WithPromoProfileStore(profile.NewBillingProfileStore()),
		billing.WithPromoPurchaseHistory(entitlement.HasPurchaseHistory),
	)
}

func newBillingCompanyStore(db *database.DB) *billing.CompanyStore {
	return billing.NewCompanyStore(db, billing.WithCompanyProfileStore(profile.NewBillingProfileStore()))
}

// profileRepositoryOptions wires cross-domain single-owner ports into
// identity/profile's Repository so profile never touches tables owned by
// other domains directly.
func profileRepositoryOptions(db *database.DB, legacyJobsPrivacy *profile.LegacyJobsPrivacy) []profile.RepositoryOption {
	return []profile.RepositoryOption{
		profile.WithLegacyJobsPrivacy(legacyJobsPrivacy),
		profile.WithPlatformAISettingsStore(admin.NewPlatformAISettingsStore(db)),
		profile.WithSupportTicketsExporter(func(ctx context.Context, q profile.SupportExportQuerier, uid any) ([]map[string]any, error) {
			return feedback.ExportSupportTickets(ctx, q, uid)
		}),
		profile.WithTermsVersionReader(func(ctx context.Context) (string, error) {
			return auth.CurrentTermsVersion(ctx, db.Pool())
		}),
		profile.WithPreScrubEmailHook(func(ctx context.Context, exec profile.Execer, verifiedEmail string) error {
			return admin.EraseUnclaimedCompInvitationsByEmail(ctx, exec, verifiedEmail)
		}),
		profile.WithPreScrubEmailHook(func(ctx context.Context, exec profile.Execer, verifiedEmail string) error {
			return billing.EraseUnclaimedCompanyInvitationsByEmail(ctx, exec, verifiedEmail)
		}),
		profile.WithPreScrubEmailHook(func(ctx context.Context, exec profile.Execer, verifiedEmail string) error {
			return eraseLearnQuestionInvitationsByEmail(ctx, exec, verifiedEmail)
		}),
		profile.WithPreScrubEmailHook(func(ctx context.Context, exec profile.Execer, verifiedEmail string) error {
			return company.EraseContactLeadsByEmail(ctx, exec, verifiedEmail)
		}),
		profile.WithPreScrubEmailHook(func(ctx context.Context, exec profile.Execer, verifiedEmail string) error {
			plan, ok := jobcontract.RegisteredPrivacyPlan()
			if !ok || plan.EraseUnclaimedInvitationsByEmail == nil {
				return nil
			}
			tx, ok := exec.(pgx.Tx)
			if !ok {
				return nil
			}
			return plan.EraseUnclaimedInvitationsByEmail(ctx, tx, verifiedEmail)
		}),
		profile.WithAccountHydrators(profile.AccountHydrators{
			LoadBilling: func(ctx context.Context, userIDs []string) (map[string]profile.AccountBillingView, error) {
				views, err := billing.AccountBillingViewsByIDs(ctx, db.Pool(), userIDs)
				if err != nil {
					return nil, err
				}
				out := make(map[string]profile.AccountBillingView, len(views))
				for id, v := range views {
					out[id] = profile.AccountBillingView{
						PlanID:             v.PlanID,
						SubscriptionStatus: v.SubscriptionStatus,
						CurrentPeriodEnd:   v.CurrentPeriodEnd,
						CompanyAccessUntil: v.CompanyAccessUntil,
					}
				}
				return out, nil
			},
			LoadLearning: func(ctx context.Context, userIDs []string) (map[string]profile.RewardBalance, error) {
				return loadProfileRewardBalances(ctx, db, userIDs)
			},
			LoadRoomCodes: func(ctx context.Context, userIDs []string) (map[string]string, error) {
				return collab.PersonalRoomCodeByIDs(ctx, db.Pool(), userIDs)
			},
			EnsureRoomCode: func(ctx context.Context, userID string) (string, error) {
				uid, err := database.ParseUUID(userID)
				if err != nil {
					return "", err
				}
				return collab.EnsurePersonalRoomCode(ctx, db.Pool(), uid)
			},
		}),
	}
}

// ProfileAccountOptions exposes cross-domain profile hydrators and privacy hooks for tests wiring profile.Repository.
func ProfileAccountOptions(db *database.DB) []profile.RepositoryOption {
	return profileRepositoryOptions(db, nil)
}
