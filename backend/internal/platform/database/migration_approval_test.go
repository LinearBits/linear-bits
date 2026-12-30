//go:build integration

package database

import (
	"context"
	"errors"
	"os"
	"strconv"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/shared/migrate"
)

// The approval is decided before the first migration runs: a refused release
// leaves the ledger exactly as it found it.
func TestMigrateWithApprovalRefusesBeforeApplying(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	latest := LatestMigration()
	if err := MigrateWithApproval(ctx, pool, MigrationApproval{Required: true, Through: latest}); err != nil {
		t.Fatal(err)
	}

	// Nothing pending: production boots with no approval at all.
	if err := MigrateWithApproval(ctx, pool, MigrationApproval{Required: true}); err != nil {
		t.Fatalf("nothing pending, yet refused: %v", err)
	}

	number, ok := migrate.Number(latest)
	if !ok {
		t.Fatalf("latest migration %q has no number", latest)
	}
	var checksum string
	var appliedAt time.Time
	if err := pool.QueryRow(ctx,
		`select coalesce(checksum, ''), applied_at from public.schema_migrations where version=$1`, latest,
	).Scan(&checksum, &appliedAt); err != nil {
		t.Fatal(err)
	}
	// Forget the latest migration so it reads as pending without undoing its DDL.
	if _, err := pool.Exec(ctx, `delete from public.schema_migrations where version=$1`, latest); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `
insert into public.schema_migrations(version, checksum, applied_at) values ($1, $2, $3)
on conflict (version) do nothing`, latest, checksum, appliedAt)
	}()

	ledgerHas := func() bool {
		var exists bool
		if err := pool.QueryRow(ctx,
			`select exists (select 1 from public.schema_migrations where version=$1)`, latest,
		).Scan(&exists); err != nil {
			t.Fatal(err)
		}
		return exists
	}

	for _, through := range []string{"", strconv.Itoa(number - 1)} {
		err := MigrateWithApproval(ctx, pool, MigrationApproval{Required: true, Through: through})
		if !errors.Is(err, ErrMigrationsNotApproved) {
			t.Fatalf("approval %q: error = %v, want ErrMigrationsNotApproved", through, err)
		}
		if ledgerHas() {
			t.Fatalf("approval %q: a refused migration was recorded", through)
		}
	}
}
