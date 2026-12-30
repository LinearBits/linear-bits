//go:build integration

package database

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Only a BYPASSRLS role reads across tenants: the retired app.bypass_rls
// setting opens nothing, the bypass pool refuses a role that is subject to
// RLS, and WithBypassRLSTx reads every tenant on the bypass role.
func TestRLSBypassPoolIsTheOnlyCrossTenantPath(t *testing.T) {
	owner := scratchDatabase(t, "rls_bypass_pool_test")
	ctx := context.Background()
	tenantA, tenantB := "00000000-0000-4000-8000-00000000000a", "00000000-0000-4000-8000-00000000000b"
	if _, err := owner.Exec(ctx, `CREATE TABLE public.notes (tenant_id uuid NOT NULL, body text);
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.notes
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
INSERT INTO public.notes VALUES ('`+tenantA+`', 'a'), ('`+tenantB+`', 'b');`); err != nil {
		t.Fatal(err)
	}

	suffix := time.Now().UnixNano()
	connectAs := func(t *testing.T, attrs string) *pgxpool.Config {
		t.Helper()
		role := fmt.Sprintf("rls_pool_%s_%d", map[bool]string{true: "bypass", false: "app"}[attrs == "BYPASSRLS"], suffix)
		ident := pgx.Identifier{role}.Sanitize()
		if _, err := owner.Exec(ctx, "CREATE ROLE "+ident+" LOGIN NOSUPERUSER "+attrs+" PASSWORD 'disposable-rls-test'"); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			if _, err := owner.Exec(context.Background(), "DROP OWNED BY "+ident+"; DROP ROLE "+ident); err != nil {
				t.Errorf("remove test role: %v", err)
			}
		})
		if err := grantRuntimeSchemaDMLWithOptions(ctx, owner, role, false); err != nil {
			t.Fatal(err)
		}
		config := owner.Config().Copy()
		config.ConnConfig.User = role
		config.ConnConfig.Password = "disposable-rls-test"
		return config
	}
	appConfig := connectAs(t, "NOBYPASSRLS")
	bypassConfig := connectAs(t, "BYPASSRLS")

	app, err := pgxpool.NewWithConfig(ctx, appConfig)
	if err != nil {
		t.Fatal(err)
	}
	defer app.Close()

	countIn := func(t *testing.T, tx pgx.Tx) int {
		t.Helper()
		var n int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM public.notes`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	if err := WithTenantTx(ctx, app, tenantA, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SET LOCAL app.bypass_rls = 'true'`); err != nil {
			return err
		}
		if n := countIn(t, tx); n != 1 {
			t.Errorf("tenant A with app.bypass_rls set read %d rows, want its 1", n)
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}

	if _, err := openBypassPool(ctx, appConfig.Copy(), config.Database{}); err == nil {
		t.Fatal("openBypassPool accepted a NOBYPASSRLS role")
	}
	if _, err := (&DB{pool: app}).BypassPool(ctx); !errors.Is(err, ErrNoBypassPool) {
		t.Fatalf("BypassPool without a bypass role = %v, want ErrNoBypassPool", err)
	}

	bypass, err := openBypassPool(ctx, bypassConfig, config.Database{})
	if err != nil {
		t.Fatalf("openBypassPool: %v", err)
	}
	defer bypass.Close()
	if err := WithBypassRLSTx(ctx, &DB{pool: app, bypass: bypass}, func(tx pgx.Tx) error {
		if n := countIn(t, tx); n != 2 {
			t.Errorf("the bypass pool read %d rows, want both tenants' 2", n)
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}

	if pool, err := (&DB{pool: owner}).BypassPool(ctx); err != nil || pool != owner {
		t.Fatalf("a superuser runtime pool serves bypass work itself: pool=%p err=%v", pool, err)
	}
}

// A bypass pool on another database would let erasure, account closure and
// the platform jobs act on that copy while reporting success.
func TestBypassPoolMustReachTheSameDatabase(t *testing.T) {
	first := scratchDatabase(t, "rls_same_db_a")
	second := scratchDatabase(t, "rls_same_db_b")
	ctx := context.Background()
	if err := requireSameDatabase(ctx, first, first); err != nil {
		t.Fatalf("the same database was refused: %v", err)
	}
	if err := requireSameDatabase(ctx, first, second); err == nil {
		t.Fatal("a bypass pool on another database was accepted")
	}
}
