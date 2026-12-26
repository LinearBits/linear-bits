//go:build integration

package database

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestFreeLearningPersonalizationMigration(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	for pass := 1; pass <= 2; pass++ {
		if err := Migrate(ctx, pool); err != nil {
			t.Fatalf("migrate pass %d: %v", pass, err)
		}
	}

	t.Run("published learning actions have no active token price", func(t *testing.T) {
		var priced int
		if err := pool.QueryRow(ctx, `
select count(*) from billing.token_prices
where active and action_key in
  ('problem_unlock', 'dojo_session', 'timed_assessment', 'code_run', 'debug_trace')`,
		).Scan(&priced); err != nil {
			t.Fatal(err)
		}
		if priced != 0 {
			t.Errorf("active learning token prices = %d, want 0", priced)
		}
	})

	grantExists := func(t *testing.T, plan, feature string) bool {
		t.Helper()
		var exists bool
		if err := pool.QueryRow(ctx, `
select exists (
  select 1 from billing.grant_rules
  where source_kind = 'plan' and source_id = $1 and entitlement_key = $2
)`, plan, feature).Scan(&exists); err != nil {
			t.Fatal(err)
		}
		return exists
	}

	// Migrations 20261218022800 (the problem library is free) and 20261220033129
	// (six tools are Pro only).
	t.Run("Free and Starter include the problem library but not the Pro tools", func(t *testing.T) {
		proOnly := []string{"debug_trace", "extra_solutions", "games", "timed_assessments", "printable_packs", "plans"}
		for _, plan := range []string{"free", "starter"} {
			for _, feature := range []string{"premium_content", "problem_scenes"} {
				if !grantExists(t, plan, feature) {
					t.Errorf("%s does not grant %s", plan, feature)
				}
			}
			for _, feature := range proOnly {
				if grantExists(t, plan, feature) {
					t.Errorf("%s grants the Pro tool %s", plan, feature)
				}
			}
		}
		for _, feature := range proOnly {
			if !grantExists(t, "pro", feature) {
				t.Errorf("Pro does not grant %s", feature)
			}
		}
	})

	// Migration 20261122070000: saving learning to the account is Pro again.
	// Legacy Starter keeps the grant 464 gave it.
	t.Run("Free saves learning in the browser only", func(t *testing.T) {
		if grantExists(t, "free", "personalization") {
			t.Error("Free still grants saved personalization")
		}
		if !grantExists(t, "starter", "personalization") {
			t.Error("legacy Starter lost saved personalization")
		}
		var listed bool
		if err := pool.QueryRow(ctx, `
select 'personalization' = any(features) from billing.plan_catalog where id = 'free'`,
		).Scan(&listed); err != nil {
			t.Fatal(err)
		}
		if listed {
			t.Error("the Free plan catalog still lists personalization")
		}
	})

	t.Run("Pro grants saved personalization", func(t *testing.T) {
		if !grantExists(t, "pro", "personalization") {
			t.Error("Pro does not grant saved personalization")
		}
		if !grantExists(t, "pro", "extra_solutions") {
			t.Error("Pro does not grant additional solution languages")
		}
		if !grantExists(t, "pro", "premium_content") {
			t.Error("Pro does not grant the complete problem library")
		}
		var active bool
		if err := pool.QueryRow(ctx, `
select active from billing.entitlements where key = 'personalization'`,
		).Scan(&active); err != nil {
			t.Fatal(err)
		}
		if !active {
			t.Error("personalization entitlement is inactive")
		}
	})
}
