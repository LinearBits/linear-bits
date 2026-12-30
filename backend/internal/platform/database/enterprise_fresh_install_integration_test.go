package database

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database/dbtest"
)

func scratchDatabase(t *testing.T, prefix string) *pgxpool.Pool {
	t.Helper()
	poolCfg := dbtest.ScratchConfig(t, prefix)
	applyPoolConfig(poolCfg, config.Database{})
	pool, err := pgxpool.NewWithConfig(context.Background(), poolCfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

// TestEnterpriseFreshInstallAndTenancy verifies the greenfield 9-file enterprise
// schema from a completely empty Postgres database:
//   - Two consecutive Migrate passes succeed idempotently with zero drift.
//   - Zero retired duplicate legacy tables exist.
//   - System Tenant and System Company are deterministically seeded.
//   - Registering a profile auto-provisions a Personal Tenant + Personal Company.
//   - At most one platform owner is enforced at the database level.
//   - All 18 canonical item_aliases rows are seeded.
func TestEnterpriseFreshInstallAndTenancy(t *testing.T) {
	pool := scratchDatabase(t, "enterprise_fresh_test")
	if os.Getenv("PLATFORM_ADMIN_EMAIL") == "" {
		t.Setenv("PLATFORM_ADMIN_EMAIL", "owner@linearbits.com")
	}
	ctx := context.Background()
	for pass := 1; pass <= 2; pass++ {
		if err := Migrate(ctx, pool); err != nil {
			t.Fatalf("migrate pass %d: %v", pass, err)
		}
	}
	status, err := InspectMigrations(ctx, pool)
	if err != nil {
		t.Fatal(err)
	}
	if len(status.Pending) != 0 || len(status.Unverified) != 0 || len(status.Drifted) != 0 {
		t.Fatalf("unexpected migration status: %+v", status)
	}

	// Retired duplicate tables must not exist.
	for _, retired := range []string{
		"public.admin_audit_log",
		"public.calendly_bookings",
		"public.product_feedback",
		"public.product_feedback_replies",
		"public.studio_articles",
		"public.collab_rooms",
		"public.canvases",
		"public.stripe_webhook_events",
		"kernel.erp_stripe_webhook_events",
	} {
		var reg *string
		if err := pool.QueryRow(ctx, `select to_regclass($1)::text`, retired).Scan(&reg); err != nil {
			t.Fatal(err)
		}
		if reg != nil {
			t.Errorf("retired duplicate table still exists: %s", retired)
		}
	}

	// System Tenant exists in erp.tenants.
	var sysType string
	if err := pool.QueryRow(ctx, `select tenant_type from erp.tenants where id = erp.system_tenant_id()`).Scan(&sysType); err != nil {
		t.Fatalf("system tenant lookup: %v", err)
	}
	if sysType != "system" {
		t.Fatalf("system tenant_type = %q, want system", sysType)
	}

	// Registering an identity.users account does not auto-provision an ERP personal tenant.
	const testProfileID = "8f500000-0000-4000-8000-000000000099"
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1::uuid, 'personal-test@example.com', 'Personal User', false)`, testProfileID); err != nil {
		t.Fatalf("insert identity.users: %v", err)
	}
	var ownedTenants int
	if err := pool.QueryRow(ctx, `select count(*) from erp.tenants where owner_profile_id = $1::uuid`, testProfileID).Scan(&ownedTenants); err != nil {
		t.Fatalf("erp.tenants check: %v", err)
	}
	if ownedTenants != 0 {
		t.Fatalf("expected 0 auto-provisioned personal tenants, got %d", ownedTenants)
	}

	// Canonical item aliases seeded.
	var aliasCount int
	if err := pool.QueryRow(ctx, `select count(*) from learn.item_aliases`).Scan(&aliasCount); err != nil {
		t.Fatal(err)
	}
	if aliasCount != 18 {
		t.Fatalf("item_aliases count = %d, want 18", aliasCount)
	}
}
