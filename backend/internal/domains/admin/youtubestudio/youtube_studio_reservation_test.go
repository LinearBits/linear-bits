//go:build integration

package youtubestudio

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

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/aispend"
)

func TestStudioSpendReservationsPostgres(t *testing.T) {
	raw := os.Getenv("AISPEND_TEST_DATABASE_URL")
	if raw == "" {
		raw = os.Getenv("TEST_DATABASE_URL")
	}
	if raw == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Hostname() != "127.0.0.1" && u.Hostname() != "localhost") || !(strings.HasPrefix(u.Path, "/linear_pad_cost_test_") || u.Path == "/linear_learn_audit" || u.Path == "/linear_learn_audit_integration" || u.Path == "/linear_learn_audit_test") {
		t.Fatal("requires disposable loopback database")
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
	name := "linear_pad_cost_test_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	quoted := pgx.Identifier{name}.Sanitize()
	if _, err := admin.Exec(ctx, "CREATE DATABASE "+quoted); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = admin.Exec(ctx, "DROP DATABASE "+quoted+" WITH (FORCE)") })
	u.Path = "/" + name
	pool, err := pgxpool.New(ctx, u.String())
	if err != nil {
		t.Fatal("connect test database")
	}
	t.Cleanup(pool.Close)
	t.Setenv("PLATFORM_ADMIN_EMAIL", "admin@linearbits.com")
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	h := &Handler{db: database.NewDB(pool)}
	ledger := studioAIDailyLedger{h: h}
	day := time.Now().UTC()
	platform := aispend.NewGuard(aispend.GuardOptions{Ledger: aispend.NewPostgresLedger(pool), CeilingCents: 20})
	account := aispend.NewAccountGuard(aispend.AccountGuardOptions{Ledger: ledger, CeilingCents: 10})
	spend := studioAIReservedSpend{studioAISpend{platformGuard: platform, account: account, accountID: "test-admin"}}
	var accepted atomic.Int32
	var wg sync.WaitGroup
	for i := 0; i < 60; i++ {
		wg.Go(func() {
			_, err := spend.ReserveSpend(ctx, "gpt-4o", "chat", "youtube-studio", 4000, 0)
			if err == nil {
				accepted.Add(1)
			} else if !errors.Is(err, aispend.ErrAccountDailyCeiling) {
				t.Errorf("reserve: %v", err)
			}
		})
	}
	wg.Wait()
	if accepted.Load() != 10 {
		t.Fatalf("daily budget admitted %d calls", accepted.Load())
	}
	if cents, _ := ledger.AccountDayCents(ctx, "test-admin", day); cents != 10 {
		t.Fatalf("daily cents %v", cents)
	}
	if err := ledger.ReserveAccountDay(ctx, "test-admin", day.AddDate(0, 0, 1), 1, 10); err != nil {
		t.Fatal(err)
	}
	if err := ledger.AdjustAccountDay(ctx, "test-admin", day, -9); err != nil {
		t.Fatal(err)
	}
	if cents, _ := ledger.AccountDayCents(ctx, "test-admin", day.AddDate(0, 0, 1)); cents != 1 {
		t.Fatalf("late settlement changed new day: %v", cents)
	}
	// Refusal by the monthly budget returns the account's unused reservation.
	blocked := studioAIReservedSpend{studioAISpend{platformGuard: aispend.NewGuard(aispend.GuardOptions{Ledger: aispend.NewPostgresLedger(pool), CeilingCents: 1}), account: account, accountID: "other-admin"}}
	if _, err := blocked.ReserveSpend(ctx, "gpt-4o", "chat", "youtube-studio", 4000, 0); !errors.Is(err, aispend.ErrSpendCeiling) {
		t.Fatalf("monthly refusal: %v", err)
	}
	if cents, _ := ledger.AccountDayCents(ctx, "other-admin", day); cents != 0 {
		t.Fatalf("monthly refusal leaked daily hold: %v", cents)
	}
}
