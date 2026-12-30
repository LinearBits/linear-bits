// Command migrate applies pending SQL migrations from backend/db/migrations
// using the canonical shared/migrate engine (and optional embedded ERP schema
// reconciliation when built with `-tags erp_embedded`).
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/migrate"
)

type options struct {
	dryRun  bool
	status  bool
	dir     string
	modules string
}

func main() {
	if err := run(os.Args[1:], os.Stdout); err != nil {
		fmt.Fprintf(os.Stderr, "migrate failed: %s\n", logging.RedactText(err.Error()))
		os.Exit(1)
	}
}

func parseArgs(args []string) (options, error) {
	var opts options
	fs := flag.NewFlagSet("migrate", flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	fs.BoolVar(&opts.dryRun, "dry-run", false, "print pending migrations without applying")
	fs.BoolVar(&opts.status, "status", false, "print applied and pending migration status")
	fs.StringVar(&opts.dir, "dir", "", "optional filesystem migrations directory override")
	fs.StringVar(&opts.modules, "modules", "", "optional schema module preset/list (all, shop, or comma-separated)")
	if err := fs.Parse(args); err != nil {
		return options{}, err
	}
	if fs.NArg() > 0 {
		return options{}, fmt.Errorf("unexpected arguments: %s", strings.Join(fs.Args(), " "))
	}
	return opts, nil
}

func resolveMigrationsFS(dirOverride string) (fs.FS, string, error) {
	candidate := strings.TrimSpace(dirOverride)
	if candidate == "" {
		candidate = config.LoadMigrateJob().Dir
	}
	if candidate != "" {
		info, err := os.Stat(candidate)
		if err != nil {
			return nil, "", fmt.Errorf("MIGRATIONS_DIR %q: %w", candidate, err)
		}
		if !info.IsDir() {
			return nil, "", fmt.Errorf("MIGRATIONS_DIR %q is not a directory", candidate)
		}
		abs, err := filepath.Abs(candidate)
		if err != nil {
			return nil, "", err
		}
		diskFS := os.DirFS(abs)
		// Compose registered co-located modules underneath diskFS so disk
		// copies (e.g. /out/migrations in the container image) still win while
		// unified checkouts never skip erp/, jobs/, or study_journal/.
		overlays := migrate.RegisteredModuleFS()
		if len(overlays) == 0 {
			return diskFS, abs, nil
		}
		overlays = append(overlays, migrate.ModuleFS{FS: diskFS})
		return migrate.ComposeFS(nil, overlays...), abs, nil
	}
	return database.MigrationFiles(), "embedded:backend/db/migrations", nil
}

func resolveMigrationDSN() (string, error) {
	job := config.LoadMigrateJob()
	if job.DSN == "" {
		return "", errors.New("DATABASE_URL (or OWNER_DATABASE_URL) is required")
	}
	return job.DSN, nil
}

func resolveTimeout() (time.Duration, error) {
	job := config.LoadMigrateJob()
	if job.TimeoutInvalid != "" {
		return 0, fmt.Errorf("MIGRATE_TIMEOUT must be a positive duration (e.g. 45m), got %q", job.TimeoutInvalid)
	}
	return job.Timeout, nil
}

func run(args []string, out io.Writer) error {
	opts, err := parseArgs(args)
	if err != nil {
		return err
	}
	dsn, err := resolveMigrationDSN()
	if err != nil {
		return err
	}
	timeout, err := resolveTimeout()
	if err != nil {
		return err
	}
	treeFS, label, err := resolveMigrationsFS(opts.dir)
	if err != nil {
		return err
	}
	job := config.LoadMigrateJob()
	modules := job.Modules
	if strings.TrimSpace(opts.modules) != "" {
		modules, err = migrate.ParseModules(opts.modules)
		if err != nil {
			return err
		}
	} else if job.ModulesInvalid != nil {
		return fmt.Errorf("%s: %w", migrate.ModulesEnv, job.ModulesInvalid)
	}
	tree := migrate.TreeWithModules(treeFS, modules)

	sigCtx, stopSignals := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stopSignals()
	ctx, cancel := context.WithTimeout(sigCtx, timeout)
	defer cancel()

	poolCfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return fmt.Errorf("parse database url: %w", err)
	}
	// cmd/migrate uses a single advisory-locked connection at a time; cap the
	// pool so rolling-deploy migration jobs do not exhaust max_connections.
	poolCfg.MaxConns = 2
	poolCfg.MinConns = 0
	if poolCfg.ConnConfig != nil {
		poolCfg.ConnConfig.Tracer = nil
		poolCfg.ConnConfig.ConnectTimeout = 5 * time.Second
		if poolCfg.ConnConfig.RuntimeParams["max_parallel_workers_per_gather"] == "" {
			poolCfg.ConnConfig.RuntimeParams["max_parallel_workers_per_gather"] = "0"
		}
	}
	pool, err := pgxpool.NewWithConfig(ctx, poolCfg)
	if err != nil {
		return fmt.Errorf("connect: %w", err)
	}
	defer pool.Close()

	if opts.dryRun || opts.status {
		return printStatus(ctx, pool, tree, label, opts.status, out)
	}
	if err := tree.Migrate(ctx, pool, config.LoadMigrateJob().Approval); err != nil {
		return err
	}
	if err := erpcontract.RunPostMigrate(ctx, pool); err != nil {
		return err
	}
	return database.EnsureRuntimeGrants(ctx, pool, job.RuntimeDSN, job.BypassDSN)
}

func printStatus(ctx context.Context, pool *pgxpool.Pool, tree *migrate.Runner, label string, verbose bool, out io.Writer) error {
	var hasLedger bool
	if err := pool.QueryRow(ctx, `SELECT to_regclass('public.schema_migrations') IS NOT NULL`).Scan(&hasLedger); err != nil {
		return err
	}
	pending, err := tree.Versions()
	if err != nil {
		return err
	}
	appliedCount := 0
	if hasLedger {
		st, err := tree.Inspect(ctx, pool)
		if err != nil {
			return err
		}
		pending = st.Pending
		appliedCount = st.AppliedCount
	}
	if verbose {
		fmt.Fprintf(out, "source=%s applied=%d pending=%d\n", label, appliedCount, len(pending))
	}
	for _, version := range pending {
		fmt.Fprintln(out, version)
	}
	return nil
}
