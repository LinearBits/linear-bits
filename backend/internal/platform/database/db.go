// Package database manages Postgres connectivity, migrations, and shared DB access.
package database

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/migrate"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/sync/singleflight"
)

// Default pool sizing leaves headroom for the auth session sql.DB pool
// (see SessionPoolMaxOpen) and co-located Hocuspocus (HOCUSPOCUS_PG_POOL_MAX,
// default 10) against a typical Postgres max_connections of 100.
//
// Go-live budget (single Postgres): DATABASE_MAX_CONNS + SessionPoolMaxOpen +
// Hocuspocus pool + workers should stay well under max_connections. Raise via
// DATABASE_MAX_CONNS only after confirming headroom; stress already peaked near
// the previous 25+8 ceiling when collab was co-located.
const (
	defaultPoolMaxConns = int32(30)
	// defaultBypassMaxConns sizes the RLS bypass pool: cross-tenant work is
	// background and admin traffic, never the request path.
	defaultBypassMaxConns = int32(5)
	// No warm minimum and an idle limit under idleSessionTimeout: Postgres
	// kills a session idle for five minutes, so a pooled connection kept longer
	// (the old 15m idle time, and the two MinConns the pool never retires) was
	// dead by the time it was borrowed, and that request paid a failed ping and
	// a reconnect. Retiring it first costs the same reconnect without the
	// failure, and holds no idle Postgres backends overnight.
	defaultPoolMinConns        = int32(0)
	defaultPoolMaxConnLifetime = time.Hour
	defaultPoolMaxConnIdleTime = 4 * time.Minute
	// poolConnectTimeout bounds only TCP-connect + auth handshake time to
	// Postgres; it never fires once a connection is established, so it
	// cannot affect query execution. Without it, a Postgres restart/failover
	// mid-connect hangs on the OS's own (much longer) TCP timeout instead of
	// failing fast.
	poolConnectTimeout = 5 * time.Second
	// idleInTransactionSessionTimeout and idleSessionTimeout together stop an
	// abandoned connection from wedging a session advisory lock forever
	// (WithCheckpointGradeLock) instead of eventually releasing it. Worker
	// locks, held for as long as a pass runs, turn idle_session_timeout off for
	// their session (pgkit.TryWithAdvisoryLock):
	//   - The lock is taken on a raw acquired connection via a plain
	//     pg_advisory_lock/pg_try_advisory_lock statement — no transaction is
	//     ever opened around it — so a connection wedged there is idle
	//     OUTSIDE a transaction. idle_in_transaction_session_timeout does NOT
	//     fire for that case (it only watches sessions idle INSIDE an open
	//     tx); idle_session_timeout (Postgres 14+) is the one that does.
	//   - idle_in_transaction_session_timeout is kept too, for the many other
	//     paths in this service that legitimately open a transaction
	//     (Begin()/WithTx) — an abandoned one of those should be caught the
	//     same way.
	// Neither timeout above fires while a connection is actively executing a
	// statement, only while it sits idle — statementTimeout below is what
	// bounds actual execution time.
	idleInTransactionSessionTimeout = 5 * time.Minute
	idleSessionTimeout              = 5 * time.Minute
	// statementTimeout bounds a single executing SQL statement so a lock
	// wait, a plan regression, or a genuinely runaway query fails fast and
	// releases its pooled connection instead of holding it (and, upstream, the
	// synchronous HTTP handler and its admission slot) for an unbounded time.
	// Set above every known legitimate long-running route
	// budget (aiRouteTimeoutCloud 55s, guestImportRouteTimeout 60s,
	// storageRouteTimeout 75s, all in internal/transport/http/server.go) so
	// it never fires on a request that would otherwise complete. The one
	// query this previously depended on staying unbounded — the admin
	// prereq-audit AttemptOutcomes scan — is now itself time-windowed (see
	// internal/learning/analytics_repository.go), so nothing in this codebase should
	// legitimately need longer.
	statementTimeout = 90 * time.Second

	// SessionPoolMaxOpen is the max open conns for the SCS session store.
	// Keep this coordinated with PoolMaxConns so both pools fit under Postgres limits.
	// Raised from 8/4 alongside making the session store context-aware
	// (internal/domains/identity/auth/session_store.go): 8 concurrent slots was a hard
	// ceiling on concurrent authenticated requests service-wide, well below
	// the 256-request global admission cap (config.APIMaxInflight).
	// SessionPoolMaxIdle stays low and idle connections retire before PG's 5m
	// idle_session_timeout so the session pool does not hold stale idle backends.
	SessionPoolMaxOpen = 20
	SessionPoolMaxIdle = 2
)

// DB wraps a Postgres pool.
type DB struct {
	pool *pgxpool.Pool

	pinOnce  sync.Once
	pinSlots chan struct{}

	seedChecksums seedChecksumCache
	seedProbes    SeedProbes

	// bypass is the RLS bypass pool (RLS_BYPASS_DATABASE_URL); see BypassPool.
	bypass       *pgxpool.Pool
	bypassMu     sync.Mutex
	bypassGroup  singleflight.Group
	bypassProbed bool
	selfBypass   bool
}

// NewDB constructs a DB handle from an existing pool.
func NewDB(pool *pgxpool.Pool) *DB {
	return &DB{pool: pool}
}

// pinBudget is how many callers may hold a pooled connection across work that
// needs a SECOND connection from the same pool. Each such caller needs two, so
// the budget is half the pool, less one so that a pinned connection never
// leaves the pool with nothing for the request that is not pinning anything.
func pinBudget(maxConns int32) int {
	n := int(maxConns)/2 - 1
	if n < 1 {
		return 1
	}
	return n
}

// AcquirePinSlot reserves the right to hold one pooled connection while also
// using the pool, and returns the function that gives it back.
//
// Holding a connection while asking for another is hold-and-wait: once enough
// callers are pinned, every connection is held by someone who is waiting for
// one, and nobody can finish. The session advisory lock behind
// WithCheckpointGradeLock does exactly this (the lock pins a connection, the
// work under it needs another) and wedged the whole pool this way: a pool of
// four hung the Recall Dojo test for 25 minutes, and a pool of thirty needs only
// thirty concurrent grade requests. Waiting for a slot holds no connection, so
// a caller that cannot be admitted costs the pool nothing, and a cancelled
// context frees it immediately.
func (d *DB) AcquirePinSlot(ctx context.Context) (release func(), err error) {
	if d == nil || d.pool == nil {
		return func() {}, nil
	}
	d.pinOnce.Do(func() {
		d.pinSlots = make(chan struct{}, pinBudget(d.pool.Config().MaxConns))
	})
	select {
	case d.pinSlots <- struct{}{}:
		return func() { <-d.pinSlots }, nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

// Pool returns the underlying connection pool.
func (d *DB) Pool() *pgxpool.Pool {
	if d == nil {
		return nil
	}
	return d.pool
}

// OpenOption configures optional host callbacks passed to Open.
type OpenOption func(*openOptions)

type openOptions struct {
	seedProbes SeedProbes
}

// WithSeedProbes supplies owning-domain seed row-count and live inventory
// probes so platform/database avoids cross-owner SQL.
func WithSeedProbes(probes SeedProbes) OpenOption {
	return func(o *openOptions) {
		o.seedProbes = probes
	}
}

// Open connects to Postgres when cfg.URL is set, and returns nil without it.
//
// The order is the contract: the main pool is pinged, then the RLS bypass pool
// is opened, its role checked and its database matched against the main one,
// all BEFORE anything is migrated, so a refusal leaves the database as it was.
// Migrations and seeds then run on the owner pool when cfg.OwnerURL names a
// different role, which is granted DML to both runtime roles afterwards.
func Open(ctx context.Context, cfg config.Database, opts ...OpenOption) (*DB, error) {
	var options openOptions
	for _, opt := range opts {
		if opt != nil {
			opt(&options)
		}
	}
	url := strings.TrimSpace(cfg.URL)
	if url == "" {
		return nil, nil
	}
	poolCfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, err
	}
	applyPoolConfig(poolCfg, cfg)
	pool, err := pgxpool.NewWithConfig(ctx, poolCfg)
	if err != nil {
		return nil, err
	}
	var ownerPool, bypass *pgxpool.Pool
	opened := false
	defer func() {
		if ownerPool != nil {
			ownerPool.Close()
		}
		if !opened {
			if bypass != nil {
				bypass.Close()
			}
			pool.Close()
		}
	}()
	if err := pool.Ping(ctx); err != nil {
		return nil, err
	}
	// In production, the main runtime pool must connect as a NOSUPERUSER
	// NOBYPASSRLS role so PostgreSQL row-level security actually isolates
	// tenants instead of silently running as superuser/BYPASSRLS.
	if cfg.Production {
		if err := requireNonBypassMainRole(ctx, pool); err != nil {
			return nil, err
		}
	}
	// Opened and checked before migrating: tenant_isolation honours no
	// session setting, so without a working role on the same database
	// production's cross-tenant work (the notification inbox, admin audit,
	// GDPR erasure, ERP platform jobs) would read nothing. Refusing here, with
	// the role and its target checked, leaves the database as it was.
	bypassURL := strings.TrimSpace(cfg.BypassURL)
	if bypassURL == "" && cfg.Production {
		return nil, errors.New("RLS_BYPASS_DATABASE_URL is required in production: cross-tenant work connects as a LOGIN NOSUPERUSER BYPASSRLS role (docs/DATABASE.md)")
	}
	var bypassCfg *pgxpool.Config
	if bypassURL != "" {
		if bypassCfg, err = pgxpool.ParseConfig(bypassURL); err != nil {
			return nil, fmt.Errorf("RLS_BYPASS_DATABASE_URL: %w", err)
		}
		if bypass, err = openBypassPool(ctx, bypassCfg, cfg); err != nil {
			return nil, err
		}
		if err := requireSameDatabase(ctx, pool, bypass); err != nil {
			return nil, err
		}
	}
	lifecyclePool := pool
	ownerURL := strings.TrimSpace(cfg.OwnerURL)
	if cfg.NeedsLifecycle() && ownerURL != "" && ownerURL != url {
		ownerCfg, err := pgxpool.ParseConfig(ownerURL)
		if err != nil {
			return nil, err
		}
		applyPoolConfig(ownerCfg, cfg)
		if ownerPool, err = pgxpool.NewWithConfig(ctx, ownerCfg); err != nil {
			return nil, err
		}
		if err := ownerPool.Ping(ctx); err != nil {
			return nil, err
		}
		lifecyclePool = ownerPool
	}
	if cfg.RunMigrations {
		if err := MigrateWithApproval(ctx, lifecyclePool, cfg.MigrationApproval); err != nil {
			return nil, err
		}
		// An embedded ERP lays out its suite schemas here, before the grants
		// below reach them, as cmd/migrate does.
		if err := erpcontract.RunPostMigrate(ctx, lifecyclePool); err != nil {
			return nil, fmt.Errorf("erp suite schemas: %w", err)
		}
		result, err := SeedAchievementsWithResult(ctx, lifecyclePool, options.seedProbes)
		if err != nil {
			return nil, err
		}
		slog.Info("database: migration lifecycle ready", "version", LatestMigration())
		slog.Info("database: achievement seed complete", "status", result.Status, "rows", result.RowCount)
	}
	if !cfg.RunMigrations && cfg.Production {
		status, err := InspectMigrations(ctx, lifecyclePool)
		if err != nil {
			return nil, fmt.Errorf("inspect migrations: %w", err)
		}
		if err := requireMigrated(status); err != nil {
			return nil, err
		}
	}
	if cfg.RunContentSeed {
		result, err := SeedContentWithResult(ctx, lifecyclePool, options.seedProbes)
		if err != nil {
			return nil, err
		}
		slog.Info("database: learning content seed complete", "status", result.Status, "rows", result.RowCount)
	}
	if cfg.RunJobtraceSeed {
		result, err := SeedJobtraceCompaniesWithResult(ctx, lifecyclePool, options.seedProbes)
		if err != nil {
			return nil, err
		}
		slog.Info("database: jobs company seed complete", "status", result.Status, "rows", result.RowCount)
	}
	if ownerPool != nil {
		if err := grantRuntimeSchemaDMLWithOptions(ctx, ownerPool, poolCfg.ConnConfig.User, false); err != nil {
			return nil, err
		}
		if bypassCfg != nil && bypassCfg.ConnConfig.User != poolCfg.ConnConfig.User {
			if err := grantRuntimeSchemaDMLWithOptions(ctx, ownerPool, bypassCfg.ConnConfig.User, true); err != nil {
				return nil, err
			}
		}
	}
	slog.Info("database: connected to postgres",
		"maxConns", poolCfg.MaxConns, "minConns", poolCfg.MinConns,
		"sessionPoolMaxOpen", SessionPoolMaxOpen, "rlsBypassPool", bypass != nil)
	d := NewDB(pool)
	d.bypass = bypass
	d.seedProbes = options.seedProbes
	opened = true
	return d, nil
}

// requireNonBypassMainRole refuses a production DATABASE_URL that connects as a
// superuser or BYPASSRLS role, which would silently disable every RLS policy.
func requireNonBypassMainRole(ctx context.Context, pool *pgxpool.Pool) error {
	var role string
	var superuser, bypassRLS bool
	if err := pool.QueryRow(ctx,
		`SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
	).Scan(&role, &superuser, &bypassRLS); err != nil {
		return fmt.Errorf("DATABASE_URL: inspect role: %w", err)
	}
	if superuser || bypassRLS {
		return fmt.Errorf("DATABASE_URL connects as %q (rolsuper=%v, rolbypassrls=%v); production runtime requires a LOGIN NOSUPERUSER NOBYPASSRLS role", role, superuser, bypassRLS)
	}
	return nil
}

// requireSameDatabase refuses a bypass pool that reaches a different database
// than the main pool: erasure, account closure and the platform jobs would act
// on that copy and report success. The server's start time and the database's
// name and oid identify it across hosts, proxies and private addresses.
func requireSameDatabase(ctx context.Context, pool, bypass *pgxpool.Pool) error {
	const identity = `SELECT current_database() || '/' || d.oid::text || '@' || pg_postmaster_start_time()::text
		FROM pg_database d WHERE d.datname = current_database()`
	var main, other string
	if err := pool.QueryRow(ctx, identity).Scan(&main); err != nil {
		return fmt.Errorf("DATABASE_URL: identify database: %w", err)
	}
	if err := bypass.QueryRow(ctx, identity).Scan(&other); err != nil {
		return fmt.Errorf("RLS_BYPASS_DATABASE_URL: identify database: %w", err)
	}
	if main != other {
		return fmt.Errorf("RLS_BYPASS_DATABASE_URL reaches %s, but DATABASE_URL reaches %s: both must name the same database", other, main)
	}
	return nil
}

// openBypassPool opens the small pool cross-tenant work runs on and checks its
// role: it must bypass row-level security, and in production must not be a
// superuser, since it needs nothing beyond DML.
func openBypassPool(ctx context.Context, poolCfg *pgxpool.Config, cfg config.Database) (*pgxpool.Pool, error) {
	applyPoolConfig(poolCfg, cfg)
	poolCfg.MaxConns = cfg.BypassMaxConns
	if poolCfg.MaxConns <= 0 {
		poolCfg.MaxConns = defaultBypassMaxConns
	}
	poolCfg.MinConns = 0
	pool, err := pgxpool.NewWithConfig(ctx, poolCfg)
	if err != nil {
		return nil, fmt.Errorf("RLS_BYPASS_DATABASE_URL: %w", err)
	}
	var role string
	var superuser, bypassRLS bool
	if err := pool.QueryRow(ctx,
		`SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
	).Scan(&role, &superuser, &bypassRLS); err != nil {
		pool.Close()
		return nil, fmt.Errorf("RLS_BYPASS_DATABASE_URL: inspect role: %w", err)
	}
	switch {
	case !superuser && !bypassRLS:
		pool.Close()
		return nil, fmt.Errorf("RLS_BYPASS_DATABASE_URL connects as %q, which does not bypass row-level security (ALTER ROLE ... BYPASSRLS)", role)
	case superuser && cfg.Production:
		pool.Close()
		return nil, fmt.Errorf("RLS_BYPASS_DATABASE_URL connects as %q, a superuser; use a LOGIN NOSUPERUSER BYPASSRLS role granted DML only", role)
	}
	return pool, nil
}

// privilegedMaintenanceFunctions are SECURITY DEFINER owner functions that
// archive/purge append-only audit logs or hard-delete erased workspaces. Only
// the cross-tenant bypass role (and the schema owner) may execute them; the
// low-privilege runtime role never calls them.
var privilegedMaintenanceFunctions = []string{
	"public.archive_audit_logs(integer, integer)",
	"public.purge_audit_logs(integer, integer)",
	"public.erase_workspace_rows(uuid, text[], integer)",
}

// grantRuntimeSchemaDML grants least-privilege DML across non-system schemas
// from the schema-owning migration role to a non-bypass runtime role.
func grantRuntimeSchemaDML(ctx context.Context, ownerPool *pgxpool.Pool, runtimeRole string) error {
	return grantRuntimeSchemaDMLWithOptions(ctx, ownerPool, runtimeRole, false)
}

func grantRuntimeSchemaDMLWithOptions(ctx context.Context, ownerPool *pgxpool.Pool, runtimeRole string, allowPrivilegedMaintenance bool) error {
	runtimeRole = strings.TrimSpace(runtimeRole)
	if runtimeRole == "" {
		return nil
	}
	var currentOwner string
	if err := ownerPool.QueryRow(ctx, `SELECT current_user`).Scan(&currentOwner); err != nil {
		return err
	}
	if runtimeRole == currentOwner {
		return nil
	}
	rows, err := ownerPool.Query(ctx, `
		SELECT nspname FROM pg_namespace
		WHERE nspname NOT LIKE 'pg_%' AND nspname <> 'information_schema'
		  AND nspname !~ '^(legacy_|cutover($|_))'
		ORDER BY nspname`)
	if err != nil {
		return err
	}
	var schemas []string
	for rows.Next() {
		var ns string
		if err := rows.Scan(&ns); err != nil {
			rows.Close()
			return err
		}
		schemas = append(schemas, ns)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()

	roleIdent := pgx.Identifier{runtimeRole}.Sanitize()
	ownerIdent := pgx.Identifier{currentOwner}.Sanitize()
	for _, ns := range schemas {
		schemaIdent := pgx.Identifier{ns}.Sanitize()
		defaults := "ALTER DEFAULT PRIVILEGES FOR ROLE " + ownerIdent + " IN SCHEMA " + schemaIdent
		for _, stmt := range []string{
			"GRANT USAGE ON SCHEMA " + schemaIdent + " TO " + roleIdent,
			"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA " + schemaIdent + " TO " + roleIdent,
			"GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA " + schemaIdent + " TO " + roleIdent,
			"GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA " + schemaIdent + " TO " + roleIdent,
			defaults + " GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO " + roleIdent,
			defaults + " GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO " + roleIdent,
			defaults + " GRANT EXECUTE ON FUNCTIONS TO " + roleIdent,
		} {
			if _, err := ownerPool.Exec(ctx, stmt); err != nil {
				return err
			}
		}
	}
	// Never let the runtime role mutate the migration ledger or purge seed history.
	if err := migrate.RevokeLedgerWrites(ctx, ownerPool, runtimeRole); err != nil {
		return err
	}
	var seedRunsExists bool
	if err := ownerPool.QueryRow(ctx, `SELECT to_regclass('public.seed_runs') IS NOT NULL`).Scan(&seedRunsExists); err != nil {
		return err
	}
	if seedRunsExists {
		if _, err := ownerPool.Exec(ctx, "REVOKE DELETE, TRUNCATE ON TABLE public.seed_runs FROM "+roleIdent); err != nil {
			return err
		}
	}
	if !allowPrivilegedMaintenance {
		for _, fnSig := range privilegedMaintenanceFunctions {
			var exists bool
			if err := ownerPool.QueryRow(ctx, `SELECT to_regprocedure($1) IS NOT NULL`, fnSig).Scan(&exists); err != nil {
				return err
			}
			if !exists {
				continue
			}
			if _, err := ownerPool.Exec(ctx, "REVOKE EXECUTE ON FUNCTION "+fnSig+" FROM "+roleIdent); err != nil {
				return err
			}
		}
	}
	return nil
}

func applyPoolConfig(cfg *pgxpool.Config, sizes config.Database) {
	cfg.MaxConns = sizes.MaxConns
	if cfg.MaxConns <= 0 {
		cfg.MaxConns = defaultPoolMaxConns
	}
	if cfg.MaxConns < 2 {
		cfg.MaxConns = 2
	}
	cfg.MinConns = sizes.MinConns
	if cfg.MinConns <= 0 {
		cfg.MinConns = defaultPoolMinConns
	}
	if cfg.MinConns < 0 {
		cfg.MinConns = 0
	}
	if cfg.MinConns > cfg.MaxConns {
		cfg.MinConns = cfg.MaxConns
	}
	cfg.MaxConnLifetime = defaultPoolMaxConnLifetime
	cfg.MaxConnIdleTime = defaultPoolMaxConnIdleTime
	cfg.ConnConfig.ConnectTimeout = poolConnectTimeout
	// pgxpool.ParseConfig always returns a non-nil ConnConfig.RuntimeParams
	// (pgconn.ParseConfig initializes it), so no nil-check is needed here.
	// Railway's small /dev/shm can exhaust under concurrent parallel queries.
	// Keep API queries serial unless the connection URL explicitly opts in.
	if cfg.ConnConfig.RuntimeParams["max_parallel_workers_per_gather"] == "" {
		cfg.ConnConfig.RuntimeParams["max_parallel_workers_per_gather"] = "0"
	}
	if cfg.ConnConfig.RuntimeParams["idle_in_transaction_session_timeout"] == "" {
		cfg.ConnConfig.RuntimeParams["idle_in_transaction_session_timeout"] =
			strconv.FormatInt(idleInTransactionSessionTimeout.Milliseconds(), 10)
	}
	if cfg.ConnConfig.RuntimeParams["idle_session_timeout"] == "" {
		cfg.ConnConfig.RuntimeParams["idle_session_timeout"] =
			strconv.FormatInt(idleSessionTimeout.Milliseconds(), 10)
	}
	if cfg.ConnConfig.RuntimeParams["statement_timeout"] == "" {
		cfg.ConnConfig.RuntimeParams["statement_timeout"] =
			strconv.FormatInt(statementTimeout.Milliseconds(), 10)
	}
	if cfg.ConnConfig.RuntimeParams["search_path"] == "" {
		cfg.ConnConfig.RuntimeParams["search_path"] = DefaultSearchPath
	}
	// Timestamps leave the database in UTC whatever the server's own zone is:
	// the embedded ERP reads a calendar day as its UTC midnight.
	if !hasRuntimeParam(cfg.ConnConfig.RuntimeParams, "timezone") {
		cfg.ConnConfig.RuntimeParams["timezone"] = "UTC"
	}
	// Pin Pad's default session tenant to the deterministic System Tenant.
	// Under a least-privilege NOSUPERUSER NOBYPASSRLS runtime role, Pad
	// queries on shared RLS tables automatically scope to platform-level
	// System Tenant rows and can never leak customer tenant data. ERP's
	// RLSPool overrides app.tenant_id per request and runs RESET
	// app.tenant_id on release, restoring this startup default cleanly with
	// zero extra round-trips on Pad queries.
	if cfg.ConnConfig.RuntimeParams["app.tenant_id"] == "" {
		cfg.ConnConfig.RuntimeParams["app.tenant_id"] = SystemTenantID
	}
	// Mark the connection as Pad's own. public.pad_platform_session() (the
	// policy that lets Pad read member rows it stamped with their personal
	// tenant) requires it beside the system tenant, so an ERP session that
	// selects the system tenant does not inherit Pad's cross-tenant view:
	// ERP's RLSPool clears this marker whenever it pins a tenant and RESETs
	// it on release, restoring this default.
	if cfg.ConnConfig.RuntimeParams[PadSessionParam] == "" {
		cfg.ConnConfig.RuntimeParams[PadSessionParam] = "on"
	}
}

// PadSessionParam is the session setting that marks a connection as running
// Pad's own queries (see applyPoolConfig and public.pad_platform_session()).
const PadSessionParam = "app.pad_session"

// DefaultSearchPath is public (Pad's tables) followed by the embedded ERP's
// suite schemas, so ERP code on this shared pool finds a suite's tables
// wherever they live. It mirrors backend/erp's suites.SearchPath (pinned by
// internal/app's TestPadPoolSearchPathMatchesERPSuites); a schema that does
// not exist yet is skipped by Postgres.
const DefaultSearchPath = "public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation"

// Close shuts down the connection pool.
func (d *DB) Close() {
	if d != nil && d.bypass != nil {
		d.bypass.Close()
	}
	if d != nil && d.pool != nil {
		d.pool.Close()
	}
}

// hasRuntimeParam reports a set parameter whatever its key's case: Postgres
// matches parameter names case-insensitively, so TimeZone and timezone are one.
func hasRuntimeParam(params map[string]string, name string) bool {
	for key, value := range params {
		if strings.EqualFold(key, name) && value != "" {
			return true
		}
	}
	return false
}
