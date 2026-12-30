//go:build integration

package billing

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func stuckWebhookTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return pool
}

func TestStuckWebhooksListsNewestStuckEventsPostgres(t *testing.T) {
	pool := stuckWebhookTestPool(t)
	ctx := context.Background()
	prefix := "evt_opsalert_" + time.Now().UTC().Format("150405000000") + "_"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(),
			`delete from billing.stripe_webhook_events where event_id like $1`, prefix+"%")
	})
	for _, row := range []struct {
		id, status string
		age        string
	}{
		{"failed_old", "failed", "3 hours"},
		{"failed_new", "failed", "1 hour"},
		{"processing_dead", "processing", "2 hours"},
		{"processing_live", "processing", "1 minute"},
		{"processed", "processed", "5 hours"},
	} {
		if _, err := pool.Exec(ctx, `
insert into billing.stripe_webhook_events (event_id, event_type, status, processed_at)
values ($1, 'invoice.paid', $2, now() - $3::interval)`, prefix+row.id, row.status, row.age); err != nil {
			t.Fatal(err)
		}
	}

	total, events, err := ListStuckWebhooks(ctx, pool, 15*time.Minute, 100)
	if err != nil {
		t.Fatal(err)
	}
	var mine []string
	for _, e := range events {
		if strings.HasPrefix(e.ID, prefix) {
			mine = append(mine, strings.TrimPrefix(e.ID, prefix)+":"+e.Status)
			if e.Type != "invoice.paid" {
				t.Fatalf("event type = %q", e.Type)
			}
		}
	}
	if got := strings.Join(mine, ","); got != "failed_new:failed,processing_dead:processing,failed_old:failed" {
		t.Fatalf("stuck events newest first = %s", got)
	}
	if total < 3 {
		t.Fatalf("total = %d, want at least this test's three", total)
	}
}

// A failed event an operator dismissed (migration 347) stays in the table but
// leaves the backlog the pager reads; a different failed event still pages.
func TestDismissedWebhookLeavesTheBacklogPostgres(t *testing.T) {
	pool := stuckWebhookTestPool(t)
	ctx := context.Background()
	prefix := "evt_opsdismiss_" + time.Now().UTC().Format("150405000000") + "_"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(),
			`delete from billing.stripe_webhook_events where event_id like $1`, prefix+"%")
	})
	for _, id := range []string{"dismissed", "other"} {
		if _, err := pool.Exec(ctx, `
insert into billing.stripe_webhook_events (event_id, event_type, status, processed_at)
values ($1, 'invoice.paid', 'failed', now() - interval '2 hours')`, prefix+id); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := pool.Exec(ctx, `
update billing.stripe_webhook_events set dismissed_at = now() where event_id = $1`, prefix+"dismissed"); err != nil {
		t.Fatal(err)
	}
	_, events, err := ListStuckWebhooks(ctx, pool, 15*time.Minute, 100)
	if err != nil {
		t.Fatal(err)
	}
	var mine []string
	for _, e := range events {
		if strings.HasPrefix(e.ID, prefix) {
			mine = append(mine, strings.TrimPrefix(e.ID, prefix))
		}
	}
	if got := strings.Join(mine, ","); got != "other" {
		t.Fatalf("stuck events = %q, want only the undismissed one", got)
	}
}
