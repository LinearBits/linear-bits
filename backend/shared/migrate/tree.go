package migrate

import (
	"context"
	"fmt"
	"io/fs"
	"os"
	"strings"

	"github.com/jackc/pgx/v5"
)

const (
	lifecycleVersion     = "001_platform_extensions_and_schemas"
	platformOwnerVersion = "003_identity_and_access"
)

// retiredMigrationVersions records ledger rows whose migration file was deleted
// after being applied to a live environment. Kept in sync with
// MIGRATION_RETIRED_NUMBERS / MIGRATION_RETIRED_DUPLICATE_NUMBERS in
// scripts/check-migrations.sh (verified by scripts/check-migrations.test.mjs).
var retiredMigrationVersions = map[string]struct{}{}

// Tree returns the runner for the linear-pad migration tree held at the root
// of fsys (backend/db/migrations or the Pad API's embedded copy).
func Tree(fsys fs.FS) *Runner {
	return New(fsys, Rules{
		Retired:   retiredMigrationVersions,
		Lifecycle: lifecycleVersion,
		Before: map[string]func(context.Context, pgx.Tx, Migration) error{
			platformOwnerVersion: configurePlatformOwner,
		},
	})
}

// configurePlatformOwner hands migration 003 the configured platform owner email
// and optional domain (PLATFORM_ADMIN_EMAIL / PLATFORM_ADMIN_DOMAIN).
func configurePlatformOwner(ctx context.Context, tx pgx.Tx, _ Migration) error {
	ownerEmail := strings.TrimSpace(os.Getenv("PLATFORM_ADMIN_EMAIL"))
	ownerDomain := strings.TrimSpace(os.Getenv("PLATFORM_ADMIN_DOMAIN"))
	if ownerEmail == "" {
		return fmt.Errorf("PLATFORM_ADMIN_EMAIL is required")
	}
	if _, err := tx.Exec(ctx, `
		select set_config('linearbits.platform_admin_domain', $2, true),
		       set_config('linearbits.platform_admin_email', $1, true)`, ownerEmail, ownerDomain); err != nil {
		return fmt.Errorf("configure platform owner: %w", err)
	}
	return nil
}
