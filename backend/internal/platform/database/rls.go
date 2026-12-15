package database

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// SystemTenantID is the deterministic UUID of the platform-wide system tenant
// seeded in migration 002_erp_enterprise_schema.sql. Pad's platform-level rows
// in shared tables (kernel.audit_logs, crm_ops.tickets, crm_ops.appointments,
// crm_ops.documents, crm_ops.collab_boards, billing.*, kernel.notifications)
// carry this tenant_id unless scoped to a user's personal tenant or an
// organization's ERP tenant.
const (
	SystemTenantID  = "00000000-0000-4000-8000-000000000001"
	SystemCompanyID = "00000000-0000-4000-8000-000000000001"
)

// ErrNoBypassPool reports a cross-tenant operation with no role that bypasses
// row-level security to run it: RLS_BYPASS_DATABASE_URL is unset and the
// runtime role is subject to RLS. tenant_isolation honours no session setting,
// so there is no fallback.
var ErrNoBypassPool = errors.New("database: cross-tenant operation needs RLS_BYPASS_DATABASE_URL (a role with BYPASSRLS)")

// ApplyTenantRLS sets the transaction-local tenant GUC, scoping the
// transaction strictly to tenantID (the system tenant when empty).
func ApplyTenantRLS(ctx context.Context, tx pgx.Tx, tenantID string) error {
	if tx == nil {
		return nil
	}
	tid := strings.TrimSpace(tenantID)
	if tid == "" {
		tid = SystemTenantID
	}
	_, err := tx.Exec(ctx, `SELECT set_config('app.tenant_id', $1, true)`, tid)
	if err != nil {
		return fmt.Errorf("apply tenant rls (%s): %w", tid, err)
	}
	return nil
}

// WithTenantTx runs fn inside a transaction whose RLS scope is pinned to
// tenantID. Commits on nil error; rolls back on error or panic.
func WithTenantTx(ctx context.Context, pool *pgxpool.Pool, tenantID string, fn func(pgx.Tx) error) error {
	if pool == nil {
		return fmt.Errorf("database pool unavailable")
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := ApplyTenantRLS(ctx, tx, tenantID); err != nil {
		return err
	}
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// BypassPool returns the pool for authorized cross-tenant platform operations
// (Platform Owner audit browsing, GDPR erasure and export across tenants, the
// unified notification inbox, cross-tenant synchronization workers). Its role
// has BYPASSRLS: RLS_BYPASS_DATABASE_URL, or, when that is unset, the runtime
// pool itself if its role already bypasses row-level security (a local
// superuser). Otherwise it returns ErrNoBypassPool.
func (d *DB) BypassPool(ctx context.Context) (*pgxpool.Pool, error) {
	if d == nil || d.pool == nil {
		return nil, fmt.Errorf("database pool unavailable")
	}
	if d.bypass != nil {
		return d.bypass, nil
	}
	d.bypassMu.Lock()
	defer d.bypassMu.Unlock()
	if !d.bypassProbed {
		bypasses, err := roleBypassesRLS(ctx, d.pool)
		if err != nil {
			// Not recorded: a failed probe (a cancelled request, say) is retried.
			return nil, fmt.Errorf("inspect runtime role: %w", err)
		}
		d.bypassProbed, d.selfBypass = true, bypasses
	}
	if d.selfBypass {
		return d.pool, nil
	}
	return nil, ErrNoBypassPool
}

// WithBypassRLSTx runs fn inside a transaction on the bypass pool. Reserve it
// for explicitly authorized platform-wide queries, GDPR erasure/export, the
// notification inbox and cross-tenant sync workers; filter every query by the
// subject it serves, since row-level security no longer does.
func WithBypassRLSTx(ctx context.Context, db *DB, fn func(pgx.Tx) error) error {
	pool, err := db.BypassPool(ctx)
	if err != nil {
		return err
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func roleBypassesRLS(ctx context.Context, pool *pgxpool.Pool) (bool, error) {
	var bypasses bool
	err := pool.QueryRow(ctx,
		`SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user`,
	).Scan(&bypasses)
	return bypasses, err
}
