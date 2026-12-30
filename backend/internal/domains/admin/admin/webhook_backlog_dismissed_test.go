//go:build integration

package admin

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// A failed Stripe event an owner dismissed stops paging; the ops dashboard's
// backlog tile and the daily report must stop counting it too, or they stay
// red for good while the pager is quiet.
func TestWebhookBacklogLeavesOutDismissedEventsPostgres(t *testing.T) {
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
	const prefix = "evt_backlog_347_"
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from billing.stripe_webhook_events where event_id like $1`, prefix+"%")
	}
	clean()
	t.Cleanup(clean)
	h := NewHandler(database.NewDB(pool), nil, nil, nil, metricsTestAuth{}, TestOwnership(database.NewDB(pool)))
	backlog := func() (ops, report int) {
		t.Helper()
		resetOpsMetricsCache()
		snapshot, err := h.opsMetrics(ctx)
		if err != nil {
			t.Fatal(err)
		}
		reportSnapshot, err := h.platformReportOpsMetrics(ctx)
		if err != nil {
			t.Fatal(err)
		}
		return snapshot.Reliability.WebhookBacklog, reportSnapshot.Reliability.WebhookBacklog
	}
	t.Cleanup(resetOpsMetricsCache)
	baseOps, baseReport := backlog()
	if _, err := pool.Exec(ctx, `
insert into billing.stripe_webhook_events (event_id, event_type, status, processed_at)
values ($1, 'invoice.paid', 'failed', now() - interval '2 hours')`, prefix+"failed"); err != nil {
		t.Fatal(err)
	}
	if ops, report := backlog(); ops != baseOps+1 || report != baseReport+1 {
		t.Fatalf("failed event: backlog ops=%d report=%d, want %d and %d", ops, report, baseOps+1, baseReport+1)
	}
	if _, err := pool.Exec(ctx, `
update billing.stripe_webhook_events set dismissed_at = now() where event_id = $1`, prefix+"failed"); err != nil {
		t.Fatal(err)
	}
	if ops, report := backlog(); ops != baseOps || report != baseReport {
		t.Fatalf("dismissed event still counted: ops=%d report=%d, want %d and %d", ops, report, baseOps, baseReport)
	}
}
