package migrate

import (
	"context"
	"fmt"
	"io/fs"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/shared/config"
)

const (
	lifecycleVersion     = "base/001_extensions_and_ledger"
	platformOwnerVersion = "identity/001_identity_schema"
)

// retiredMigrationVersions records ledger rows whose migration file was deleted
// after being applied to a live environment. Kept in sync with
// MIGRATION_RETIRED_NUMBERS / MIGRATION_RETIRED_DUPLICATE_NUMBERS in
// scripts/check-migrations.sh (verified by scripts/check-migrations.test.mjs).
var retiredMigrationVersions = map[string]struct{}{}

// Tree returns the runner for the linear-pad modular migration tree held in
// fsys (backend/db/migrations or the Pad API's embedded copy).
func Tree(fsys fs.FS) *Runner {
	return TreeWithModules(fsys, nil)
}

// TreeWithModules returns the runner configured to apply only modules (plus
// base), or all modules when modules is empty.
func TreeWithModules(fsys fs.FS, modules []string) *Runner {
	return New(fsys, Rules{
		Retired:   retiredMigrationVersions,
		Lifecycle: lifecycleVersion,
		Modules:   modules,
		Before: map[string]func(context.Context, pgx.Tx, Migration) error{
			platformOwnerVersion: configurePlatformOwner,
		},
	})
}

// configurePlatformOwner hands migration 003 the configured platform owner email
// and optional domain (PLATFORM_ADMIN_EMAIL / PLATFORM_ADMIN_DOMAIN).
func configurePlatformOwner(ctx context.Context, tx pgx.Tx, _ Migration) error {
	owner := config.LoadPlatformOwner()
	ownerEmail := owner.Email
	ownerDomain := owner.Domain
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
