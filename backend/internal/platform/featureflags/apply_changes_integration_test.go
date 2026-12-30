//go:build integration

package featureflags

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Optimistic concurrency across a reset, against a real Postgres.
//
// A reset used to DELETE the override row, so the next write re-inserted it at
// version 1 and a console still holding the version 1 it read before the reset
// overwrote a change it never saw. Migration 261 keeps the row as a tombstone.
//
//	TEST_DATABASE_URL='postgres://…/scratch?sslmode=disable' \
//	  go test ./internal/platform/featureflags/ -run TestApplyChanges -count=1
func TestApplyChangesRejectsAStaleVersionAfterAReset(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close) // registered first, so it runs after the row cleanup below
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatalf("migrate: %v", err)
	}

	key := Scenes
	def, _ := DefinitionFor(key)
	clear := func() {
		if _, err := pool.Exec(ctx, `delete from platform.feature_flag_overrides where key=$1`, string(key)); err != nil {
			t.Fatal(err)
		}
	}
	clear()
	t.Cleanup(clear)

	service := NewService(pool)
	apply := func(change Change) error {
		t.Helper()
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback(ctx) //nolint:errcheck
		if err := service.ApplyChanges(ctx, tx, []Change{change}, "integration test", ""); err != nil {
			return err
		}
		return tx.Commit(ctx)
	}
	state := func() State {
		t.Helper()
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback(ctx) //nolint:errcheck
		snapshot, err := service.SnapshotTx(ctx, tx)
		if err != nil {
			t.Fatal(err)
		}
		got, _ := snapshot.State(key)
		return got
	}
	flip := !def.DefaultEnabled

	if err := apply(Change{Key: key, Enabled: &flip, ExpectedVersion: 0}); err != nil {
		t.Fatalf("first override: %v", err)
	}
	// The stale console read this version and then went quiet.
	stale := state().Version
	if stale != 1 {
		t.Fatalf("first override version = %d, want 1", stale)
	}

	if err := apply(Change{Key: key, Reset: true, ExpectedVersion: stale}); err != nil {
		t.Fatalf("reset: %v", err)
	}
	reset := state()
	if reset.Overridden || reset.Source != "default" || reset.Enabled != def.DefaultEnabled {
		t.Fatalf("a reset flag must read as its default: %+v", reset)
	}
	if reset.Version <= stale {
		t.Fatalf("reset version = %d, want it past %d", reset.Version, stale)
	}
	// Resetting a flag that is already on its default stays a no-op.
	if err := apply(Change{Key: key, Reset: true, ExpectedVersion: reset.Version}); err != nil {
		t.Fatalf("repeat reset: %v", err)
	}
	if again := state().Version; again != reset.Version {
		t.Fatalf("a no-op reset moved the version %d -> %d", reset.Version, again)
	}

	// Another operator overrides it again.
	if err := apply(Change{Key: key, Enabled: &flip, ExpectedVersion: reset.Version}); err != nil {
		t.Fatalf("second override: %v", err)
	}
	current := state()
	if !current.Overridden || current.Enabled != flip || current.Version <= reset.Version {
		t.Fatalf("second override did not land: %+v", current)
	}

	// The stale console must not be able to write over it — whatever it sends.
	keep := def.DefaultEnabled
	for name, change := range map[string]Change{
		"set":                {Key: key, Enabled: &keep, ExpectedVersion: stale},
		"reset":              {Key: key, Reset: true, ExpectedVersion: stale},
		"set from no-row":    {Key: key, Enabled: &keep, ExpectedVersion: 0},
		"set from tombstone": {Key: key, Enabled: &keep, ExpectedVersion: reset.Version},
	} {
		if err := apply(change); !errors.Is(err, ErrConflict) {
			t.Errorf("%s with a stale version: err = %v, want ErrConflict", name, err)
		}
	}
	if final := state(); final.Version != current.Version || final.Enabled != flip {
		t.Fatalf("a stale write landed: %+v", final)
	}

	// Rolling deploy: a binary that predates migration 261 reads `enabled` as an
	// override, so a tombstone must store the value that resolves the same way.
	if err := apply(Change{Key: key, Reset: true, ExpectedVersion: current.Version}); err != nil {
		t.Fatalf("second reset: %v", err)
	}
	var storedEnabled bool
	if err := pool.QueryRow(ctx,
		`select enabled from platform.feature_flag_overrides where key=$1`, string(key),
	).Scan(&storedEnabled); err != nil {
		t.Fatal(err)
	}
	if storedEnabled != def.DefaultEnabled {
		t.Fatalf("tombstone stores enabled=%v, want the default %v for older readers", storedEnabled, def.DefaultEnabled)
	}
	// ...and a set written by that older binary, which knows nothing about
	// reset_to_default, must come back as a live override, not a tombstone.
	if _, err := pool.Exec(ctx, `
update platform.feature_flag_overrides
set enabled=$2, version=version+1, reason='legacy writer', updated_at=now()
where key=$1`, string(key), flip); err != nil {
		t.Fatal(err)
	}
	if legacy := state(); !legacy.Overridden || legacy.Enabled != flip {
		t.Fatalf("a pre-261 set on a tombstone was read as a reset: %+v", legacy)
	}
}
