package main

// --migrate-only is the release step, meant to run from the new image as a
// pre-deploy hook before the rollout. The old release keeps serving while the
// schema moves, and a failed migration stops the deploy before any traffic
// reaches the new image. It applies exactly what a migrating boot applies, then exits:
//   - migrations behind MIGRATIONS_APPROVED_THROUGH
//   - the achievement seed
//   - the content and Jobs seeds when enabled
//   - the runtime role grants

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

const migrateOnlyFlag = "--migrate-only"

func migrateOnlyRequested(args []string) bool {
	for _, arg := range args {
		if arg == migrateOnlyFlag || arg == "-migrate-only" {
			return true
		}
	}
	return false
}

// runMigrateOnly checks only what migrating needs, not the serving
// requirements: the pre-deploy container gets the service's variables but
// not the edge supervisor's.
func runMigrateOnly() error {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	dbCfg := config.Load().Database
	if dbCfg.URL == "" {
		err := errors.New("DATABASE_URL is required")
		slog.Error("release migrations refused", "error", err)
		return err
	}
	dbCfg.RunMigrations = true

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	db, err := database.Open(ctx, dbCfg)
	if err != nil {
		slog.Error("release migrations failed", "error", err)
		return err
	}
	db.Close()
	slog.Info("release migrations complete", "version", database.LatestMigration())
	return nil
}
