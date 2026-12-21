package database

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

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

// RollbackTx rolls back tx using a detached short deadline so a cancelled
// caller context still sends ROLLBACK to Postgres instead of forcing pgx to
// tear down and discard the pooled connection.
func RollbackTx(ctx context.Context, tx pgx.Tx) {
	if tx == nil {
		return
	}
	rbCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	_ = tx.Rollback(rbCtx)
}

// ApplyTenantRLS sets the transaction-local tenant GUC, scoping the
// transaction strictly to tenantID (the system tenant when empty).
// When targeting a non-system tenant, app.pad_session is cleared so the
// transaction cannot inherit Pad's cross-tenant marker.
func ApplyTenantRLS(ctx context.Context, tx pgx.Tx, tenantID string) error {
	if tx == nil {
		return nil
	}
	tid := strings.TrimSpace(tenantID)
	if tid == "" {
		tid = SystemTenantID
	} else if _, err := ParseUUID(tid); err != nil {
		return fmt.Errorf("apply tenant rls: invalid tenant id: %w", err)
	}
	if _, err := tx.Exec(ctx, `SELECT set_config('app.tenant_id', $1, true)`, tid); err != nil {
		return fmt.Errorf("apply tenant rls (%s): %w", tid, err)
	}
	if tid != SystemTenantID {
		if _, err := tx.Exec(ctx, `SELECT set_config($1, 'off', true)`, PadSessionParam); err != nil {
			return fmt.Errorf("clear pad session marker: %w", err)
		}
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
	defer RollbackTx(ctx, tx)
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
	probed, selfBypass := d.bypassProbed, d.selfBypass
	d.bypassMu.Unlock()
	if !probed {
		// Deduplicate the probe without holding bypassMu across network I/O so
		// concurrent callers can cancel immediately via ctx.Done().
		ch := d.bypassGroup.DoChan("probe", func() (any, error) {
			probeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
			defer cancel()
			bypasses, err := roleBypassesRLS(probeCtx, d.pool)
			if err != nil {
				return false, fmt.Errorf("inspect runtime role: %w", err)
			}
			d.bypassMu.Lock()
			d.bypassProbed, d.selfBypass = true, bypasses
			d.bypassMu.Unlock()
			return bypasses, nil
		})
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case res := <-ch:
			if res.Err != nil {
				return nil, res.Err
			}
			selfBypass = res.Val.(bool)
		}
	}
	if selfBypass {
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
	defer RollbackTx(ctx, tx)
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
