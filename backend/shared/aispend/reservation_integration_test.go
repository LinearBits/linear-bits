//go:build integration

package aispend

import (
	"context"
	"errors"
	"net/url"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/pgkit"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPostgresReservationsAcrossReplicas(t *testing.T) {
	raw := os.Getenv("AISPEND_TEST_DATABASE_URL")
	if raw == "" {
		raw = os.Getenv("TEST_DATABASE_URL")
	}
	if raw == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Hostname() != "127.0.0.1" && u.Hostname() != "localhost") || !(strings.HasPrefix(u.Path, "/linear_pad_cost_test_") || u.Path == "/linear_learn_audit" || u.Path == "/linear_learn_audit_integration" || u.Path == "/linear_learn_audit_test") {
		t.Fatal("AI spend integration requires a disposable loopback cost-test database")
	}
	if u.Scheme != "postgres" && u.Scheme != "postgresql" {
		t.Fatal("requires a PostgreSQL URL")
	}
	for key, values := range u.Query() {
		if key != "sslmode" || len(values) != 1 || values[0] != "disable" {
			t.Fatal("connection overrides are not allowed in disposable database URLs")
		}
	}
	ctx := context.Background()
	admin, err := pgxpool.New(ctx, raw)
	if err != nil {
		t.Fatal("connect disposable PostgreSQL")
	}
	t.Cleanup(admin.Close)
	name := "linear_pad_cost_test_" + strings.ReplaceAll(func() string {
		id, err := pgkit.NewUUID()
		if err != nil {
			t.Fatal(err)
		}
		return id
	}(), "-", "")
	quoted := pgx.Identifier{name}.Sanitize()
	if _, err := admin.Exec(ctx, "CREATE DATABASE "+quoted); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = admin.Exec(ctx, "DROP DATABASE "+quoted+" WITH (FORCE)") })
	u.Path = "/" + name
	pool, err := pgxpool.New(ctx, u.String())
	if err != nil {
		t.Fatal("connect created database")
	}
	t.Cleanup(pool.Close)
	if _, err := pool.Exec(ctx, `SELECT set_config('linearbits.platform_admin_email', 'admin@linearbits.com', false)`); err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{
		"../../../db/migrations/base/001_extensions_and_schemas.sql",
		"../../../db/migrations/identity/001_identity_schema.sql",
		"../../../db/migrations/platform/001_platform_schema.sql",
	} {
		migration, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, string(migration)); err != nil {
			t.Fatal(err)
		}
	}
	first, second := NewPostgresLedger(pool), NewPostgresLedger(pool)
	guards := []*Guard{NewGuard(GuardOptions{Ledger: first, CeilingCents: 10}), NewGuard(GuardOptions{Ledger: second, CeilingCents: 10})}
	var accepted atomic.Int32
	var wg sync.WaitGroup
	for i := 0; i < 80; i++ {
		wg.Go(func() {
			_, err := guards[i%2].ReserveSpend(ctx, "gpt-4o", "chat", "integration", 4000, 0)
			if err == nil {
				accepted.Add(1)
			} else if !errors.Is(err, ErrSpendCeiling) {
				t.Errorf("reservation: %v", err)
			}
		})
	}
	wg.Wait()
	if accepted.Load() != 10 {
		t.Fatalf("accepted %d requests for ten cents", accepted.Load())
	}
	if spent, err := first.MonthToDateCents(ctx, monthStart(time.Now())); err != nil || spent != 10 {
		t.Fatalf("held=%v err=%v", spent, err)
	}
	var id int64
	if err := pool.QueryRow(ctx, `select min(id) from platform.ai_usage_ledger`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	if err := first.Settle(ctx, id, Usage{PromptTokens: 1000}, .25, true); err != nil {
		t.Fatal(err)
	}
	if err := second.Settle(ctx, id, Usage{}, 0, true); err != nil {
		t.Fatal(err)
	}
	if spent, _ := first.MonthToDateCents(ctx, monthStart(time.Now())); spent != 9.25 {
		t.Fatalf("settled twice: %v", spent)
	}
	if _, err := guards[1].ReserveSpend(ctx, "gpt-4o", "chat", "integration", 3000, 0); err != nil {
		t.Fatal(err)
	}
	// A new process still sees all holds, including an abandoned request.
	restarted := NewGuard(GuardOptions{Ledger: NewPostgresLedger(pool), CeilingCents: 10})
	if _, err := restarted.ReserveSpend(ctx, "gpt-4o", "chat", "integration", 1, 0); !errors.Is(err, ErrSpendCeiling) {
		t.Fatalf("restart lost holds: %v", err)
	}
	t.Run("independent uncapped requests share month lock", func(t *testing.T) {
		at := time.Date(2024, 12, 5, 0, 0, 0, 0, time.UTC)
		hold, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer hold.Rollback(ctx)
		if _, err = hold.Exec(ctx, `select pg_advisory_xact_lock_shared(hashtextextended($1, 0))`, "ai-spend:2024-12"); err != nil {
			t.Fatal(err)
		}
		readCtx, cancel := context.WithTimeout(ctx, time.Second)
		defer cancel()
		u := Usage{Model: "gpt-4o", Kind: "chat", Source: "integration", Provider: "openai"}
		if _, err := first.Reserve(readCtx, u, 2, 0, at); err != nil {
			t.Fatalf("unrelated uncapped reservations blocked each other: %v", err)
		}
		if _, err := first.Reserve(ctx, u, 3, 0, at.AddDate(0, 1, 0)); err != nil {
			t.Fatal(err)
		}
		if got, err := first.MonthToDateCents(ctx, monthStart(at)); err != nil || got != 2 {
			t.Fatalf("historical month total=%v err=%v", got, err)
		}
	})

}
