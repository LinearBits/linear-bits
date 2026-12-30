package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/admin/maintenance/secretrekey"
	appconfig "github.com/LinearBits/linear-bits/internal/platform/config"
	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
)

const advisoryLockKey int64 = 0x4c42534b4559524f

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "rekey-secrets failed: %v\n", err)
		os.Exit(1)
	}
}

func run() error {
	apply := flag.Bool("apply", false, "apply the re-encryption transaction batches")
	batchSize := flag.Int("batch-size", 100, "rows per transaction (1-1000)")
	flag.Parse()
	if !*apply {
		return errors.New("--apply is required")
	}
	job := appconfig.LoadRekeySecretsJob()
	if !job.PreviousKeySet {
		return errors.New("SECRETS_ENCRYPTION_KEY_PREVIOUS is required")
	}
	if !sharedcrypto.SecretsKeyRotationConfigured() {
		return errors.New("secret rotation key ring is invalid or not distinct")
	}
	databaseURL := job.DatabaseURL
	if databaseURL == "" {
		return errors.New("DATABASE_URL is required")
	}

	runnerContext, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return errors.New("database configuration is invalid")
	}
	config.MaxConns = 1
	config.MinConns = 0
	config.ConnConfig.RuntimeParams["application_name"] = "linear-pad-secret-rekey"
	pool, err := pgxpool.NewWithConfig(runnerContext, config)
	if err != nil {
		return errors.New("database pool initialization failed")
	}
	defer pool.Close()
	if err := pool.Ping(runnerContext); err != nil {
		return errors.New("database connection failed")
	}
	connection, err := pool.Acquire(runnerContext)
	if err != nil {
		return errors.New("database connection acquisition failed")
	}
	defer connection.Release()
	var locked bool
	if err := connection.QueryRow(runnerContext, `select pg_try_advisory_lock($1)`, advisoryLockKey).Scan(&locked); err != nil {
		return errors.New("operator lock acquisition failed")
	}
	if !locked {
		return errors.New("another secret re-encryption run is active")
	}
	defer func() {
		unlockContext, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_, _ = connection.Exec(unlockContext, `select pg_advisory_unlock($1)`, advisoryLockKey)
	}()

	runner, err := secretrekey.NewRunner(secretrekey.NewPostgresStore(connection), *batchSize)
	if err != nil {
		return err
	}
	summaries, err := runner.Run(runnerContext)
	if err != nil {
		return err
	}
	for _, summary := range summaries {
		fmt.Printf("%s batches=%d scanned=%d reencrypted=%d unchanged=%d\n",
			summary.Target, summary.Batches, summary.Scanned, summary.Reencrypted, summary.Unchanged)
	}
	return nil
}
