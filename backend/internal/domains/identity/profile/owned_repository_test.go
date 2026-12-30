package profile

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// newServerPool resolves unqualified names the way the server's pool does: the
// ERP's plan names its tables without a schema.
func newServerPool(ctx context.Context, url string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, err
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = database.DefaultSearchPath
	return pgxpool.NewWithConfig(ctx, cfg)
}

// newOwnedRepository is the repository internal/app builds: the domains that
// own the tables profile does not are wired in, over the registered plan.
func newOwnedRepository(t testing.TB, pool *pgxpool.Pool, extra ...RepositoryOption) *Repository {
	t.Helper()
	db := database.NewDB(pool)
	return NewRepository(db, testPrivacyPlan(t), append([]RepositoryOption{
		WithPlatformAISettingsStore(admin.NewPlatformAISettingsStore(db)),
		WithSupportTicketsExporter(func(ctx context.Context, q SupportExportQuerier, uid any) ([]map[string]any, error) {
			return feedback.ExportSupportTickets(ctx, q, uid)
		}),
		WithTermsVersionReader(func(ctx context.Context) (string, error) {
			return auth.CurrentTermsVersion(ctx, pool)
		}),
		WithPreScrubEmailHook(func(ctx context.Context, exec Execer, email string) error {
			return admin.EraseUnclaimedCompInvitationsByEmail(ctx, exec, email)
		}),
		WithPreScrubEmailHook(func(ctx context.Context, exec Execer, email string) error {
			return billing.EraseUnclaimedCompanyInvitationsByEmail(ctx, exec, email)
		}),
	}, extra...)...)
}
