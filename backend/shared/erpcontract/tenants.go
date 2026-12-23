package erpcontract

import (
	"context"
	"sync"

	"github.com/jackc/pgx/v5"
)

// TenantQueryer is the minimal query surface needed by TenantDirectory lookups
// so callers can run inside an existing RLS-bypass transaction.
type TenantQueryer interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

// TenantDirectory resolves ERP tenant display names and name searches on
// kernel.tenants without host code naming ERP-owned tables directly.
type TenantDirectory interface {
	TenantNamesByIDs(ctx context.Context, q TenantQueryer, ids []string) (map[string]string, error)
	SearchTenantIDsByName(ctx context.Context, q TenantQueryer, pattern string) ([]string, error)
}

var (
	tenantDirMu sync.RWMutex
	tenantDir   TenantDirectory
)

// RegisterTenantDirectory installs the ERP tenant directory for this binary.
// github.com/LinearBits/linear-erp/erp registers it from init().
func RegisterTenantDirectory(dir TenantDirectory) {
	tenantDirMu.Lock()
	tenantDir = dir
	tenantDirMu.Unlock()
}

// TenantNamesByIDs returns id -> name for the requested tenant UUID strings.
// Returns nil, nil when no ERP tenant directory is registered (no_erp builds).
func TenantNamesByIDs(ctx context.Context, q TenantQueryer, ids []string) (map[string]string, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	tenantDirMu.RLock()
	dir := tenantDir
	tenantDirMu.RUnlock()
	if dir == nil {
		return nil, nil
	}
	return dir.TenantNamesByIDs(ctx, q, ids)
}

// SearchTenantIDsByName returns tenant UUID strings whose name matches the
// ILIKE pattern (with backslash escape). Returns nil, nil in no_erp builds.
func SearchTenantIDsByName(ctx context.Context, q TenantQueryer, pattern string) ([]string, error) {
	if pattern == "" {
		return nil, nil
	}
	tenantDirMu.RLock()
	dir := tenantDir
	tenantDirMu.RUnlock()
	if dir == nil {
		return nil, nil
	}
	return dir.SearchTenantIDsByName(ctx, q, pattern)
}
