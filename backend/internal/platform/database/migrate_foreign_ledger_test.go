//go:build integration

package database

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/shared/migrate"
)

// TestMigrateRefusesAnotherTreesLedger moves the real ledger aside, stands in
// the two ledgers the unified tree must never continue, and restores it.
func TestMigrateRefusesAnotherTreesLedger(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = 1
	cfg.MinConns = 0
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	// Wait for any in-flight run before touching the ledger, as the drift
	// test does.
	conn, err := pool.Acquire(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(ctx, `select pg_advisory_lock($1)`, migrate.LockKey); err != nil {
		conn.Release()
		t.Fatalf("acquire migration lock: %v", err)
	}
	if _, err := conn.Exec(ctx, `select pg_advisory_unlock($1)`, migrate.LockKey); err != nil {
		conn.Release()
		t.Fatalf("release migration lock: %v", err)
	}
	conn.Release()

	if _, err := pool.Exec(ctx, `alter table public.schema_migrations rename to schema_migrations_foreign_test_keep`); err != nil {
		t.Fatal(err)
	}
	defer func() {
		ctx := context.Background()
		_, _ = pool.Exec(ctx, `drop table if exists public.schema_migrations`)
		if _, err := pool.Exec(ctx, `alter table public.schema_migrations_foreign_test_keep rename to schema_migrations`); err != nil {
			t.Errorf("restore schema_migrations: %v", err)
		}
	}()

	t.Run("a ledger not keyed by version", func(t *testing.T) {
		if _, err := pool.Exec(ctx, `create table public.schema_migrations (id integer primary key, name text not null)`); err != nil {
			t.Fatal(err)
		}
		defer func() { _, _ = pool.Exec(ctx, `drop table public.schema_migrations`) }()
		if err := Migrate(ctx, pool); !errors.Is(err, ErrForeignMigrationLedger) {
			t.Fatalf("Migrate error = %v, want ErrForeignMigrationLedger", err)
		}
	})

	t.Run("the retired tree's ledger", func(t *testing.T) {
		if _, err := pool.Exec(ctx, `
create table public.schema_migrations (version text primary key, applied_at timestamptz not null default now(), checksum text);
insert into public.schema_migrations (version, checksum) values
  ('001_arcade_schema', 'a'), ('470_dojo_level_progress', 'b'), ('471_erp_baseline', 'c'),
  ('20261130100120_erp_link_member_records', 'd')`); err != nil {
			t.Fatal(err)
		}
		defer func() { _, _ = pool.Exec(ctx, `drop table public.schema_migrations`) }()

		err := Migrate(ctx, pool)
		if !errors.Is(err, ErrForeignMigrationLedger) {
			t.Fatalf("Migrate error = %v, want ErrForeignMigrationLedger", err)
		}
		for _, want := range []string{"4 migration(s)", "001_arcade_schema through 20261130100120_erp_link_member_records", "docs/DATABASE.md"} {
			if !strings.Contains(err.Error(), want) {
				t.Errorf("error %q does not name %q", err, want)
			}
		}
		// Refused before anything was written: the stand-in ledger is untouched
		// and the tree is still entirely pending.
		var rows int
		if err := pool.QueryRow(ctx, `select count(*) from public.schema_migrations`).Scan(&rows); err != nil {
			t.Fatal(err)
		}
		if rows != 4 {
			t.Fatalf("ledger rows after refusal = %d, want 4", rows)
		}
		status, err := InspectMigrations(ctx, pool)
		if err != nil {
			t.Fatal(err)
		}
		if len(status.Pending) != status.TotalCount || len(status.Unexpected) != 4 || status.AppliedCount != 0 {
			t.Fatalf("status after refusal = %+v", status)
		}
	})
}
