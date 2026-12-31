// Package dbosrt provides an optional DBOS Transact Go runtime backed by an
// existing pgxpool.Pool so durable workflows and queues share the app's
// PostgreSQL database without separate brokers.
package dbosrt

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/dbos-inc/dbos-transact-golang/dbos"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Config configures the optional DBOS runtime.
type Config struct {
	AppName        string
	DatabaseSchema string
	SystemDBPool   *pgxpool.Pool
	Logger         *slog.Logger
	DefaultTimeout time.Duration
}

// Runtime wraps a DBOS context and manages its Launch / Shutdown lifecycle.
type Runtime struct {
	ctx     dbos.Context
	timeout time.Duration
}

// New initializes a DBOS runtime sharing cfg.SystemDBPool.
// Callers must register workflows/queues via Context() before calling Launch.
func New(ctx context.Context, cfg Config) (*Runtime, error) {
	if cfg.SystemDBPool == nil {
		return nil, nil
	}
	appName := cfg.AppName
	if appName == "" {
		appName = "linearbits-app"
	}
	schema := cfg.DatabaseSchema
	if schema == "" {
		schema = "dbos"
	}
	timeout := cfg.DefaultTimeout
	if timeout <= 0 {
		timeout = 10 * time.Second
	}
	logger := cfg.Logger
	if logger == nil {
		logger = slog.Default()
	}
	dbosCtx, err := dbos.NewContext(ctx, dbos.Config{
		AppName:        appName,
		DatabaseSchema: schema,
		SystemDBPool:   cfg.SystemDBPool,
		Logger:         logger,
	})
	if err != nil {
		return nil, fmt.Errorf("dbosrt: init: %w", err)
	}
	return &Runtime{ctx: dbosCtx, timeout: timeout}, nil
}

// Context returns the underlying dbos.Context for workflow and queue registration.
func (r *Runtime) Context() dbos.Context {
	if r == nil {
		return nil
	}
	return r.ctx
}

// Launch starts DBOS background workflow recovery and queue workers.
func (r *Runtime) Launch() error {
	if r == nil || r.ctx == nil {
		return nil
	}
	return dbos.Launch(r.ctx)
}

// Shutdown drains in-flight DBOS work cleanly.
func (r *Runtime) Shutdown() error {
	if r == nil || r.ctx == nil {
		return nil
	}
	return dbos.Shutdown(r.ctx, r.timeout)
}
