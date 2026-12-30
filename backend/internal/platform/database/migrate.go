package database

import (
	"context"
	"fmt"
	"io/fs"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/db"
	"github.com/LinearBits/linear-bits/shared/migrate"
)

// MigrationStatus is the database's ledger compared with the embedded tree.
type MigrationStatus = migrate.Status

// MigrationApproval is the per-release consent to change a production schema
// (docs/DATABASE.md, "Production migration approval").
type MigrationApproval = migrate.Approval

// MigrationsApprovedThroughEnv names the highest migration an operator has
// taken a restore point for.
const MigrationsApprovedThroughEnv = migrate.ApprovedThroughEnv

// ErrMigrationsNotApproved is returned, before any migration is applied, when a
// production boot finds pending migrations the operator has not approved.
var ErrMigrationsNotApproved = migrate.ErrNotApproved

var coreMigrationFS = mustSub(db.Migrations, "migrations")

// MigrationFiles returns the embedded migration tree composed dynamically with
// any sibling/extension module migration filesystems registered via
// migrate.RegisterModuleFS (erp, jobs, study_journal).
func MigrationFiles() fs.FS {
	overlays := migrate.RegisteredModuleFS()
	if len(overlays) == 0 {
		return coreMigrationFS
	}
	return migrate.ComposeFS(coreMigrationFS, overlays...)
}

func migrationRunner() *migrate.Runner {
	return migrate.CachedTree("linear-bits-core", coreMigrationFS)
}

func mustSub(fsys fs.FS, dir string) fs.FS {
	sub, err := fs.Sub(fsys, dir)
	if err != nil {
		panic(err)
	}
	return sub
}

// Migrate applies each unrecorded embedded migration once, in order.
func Migrate(ctx context.Context, pool *pgxpool.Pool) error {
	return migrationRunner().Migrate(ctx, pool, MigrationApproval{})
}

// MigrateWithApproval is Migrate behind the production approval gate: when the
// approval is required and does not cover every pending migration, it returns
// ErrMigrationsNotApproved without applying any of them.
func MigrateWithApproval(ctx context.Context, pool *pgxpool.Pool, approval MigrationApproval) error {
	return migrationRunner().Migrate(ctx, pool, approval)
}

// MigrateModules applies embedded migrations limited to the given schema modules.
func MigrateModules(ctx context.Context, pool *pgxpool.Pool, approval MigrationApproval, modules []string) error {
	if len(modules) == 0 {
		return migrationRunner().Migrate(ctx, pool, approval)
	}
	return migrate.TreeWithModules(MigrationFiles(), modules).Migrate(ctx, pool, approval)
}

// InspectMigrations compares the database's ledger with the embedded tree.
func InspectMigrations(ctx context.Context, pool *pgxpool.Pool) (MigrationStatus, error) {
	return migrationRunner().Inspect(ctx, pool)
}

// LatestMigration is the last embedded migration.
func LatestMigration() string {
	return migrationRunner().Latest()
}

// requireMigrated refuses to serve a schema with pending migrations. With
// RUN_MIGRATIONS=false the release step (server --migrate-only, Railway's
// pre-deploy command) migrates before the rollout. A pending migration here
// means that step did not run or did not finish.
func requireMigrated(status MigrationStatus) error {
	if len(status.Pending) == 0 {
		return nil
	}
	return fmt.Errorf("%d migration(s) pending, first %s: run the release step (server --migrate-only) before serving with RUN_MIGRATIONS=false",
		len(status.Pending), status.Pending[0])
}
