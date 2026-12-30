//go:build integration

package admin_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// A failed Stripe event Stripe can no longer resend paged once a day for ever.
// Dismissing it records who and when, keeps the row listed as failed, and is
// refused for a row that did not fail — except one stuck processing past its
// claim lease, which a crashed handler leaves behind.
func TestDismissFailedStripeWebhookPostgres(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const ownerID = "52000000-0000-4000-8000-000000000347"
	const failedID = "evt_dismiss_347_failed"
	const processedID = "evt_dismiss_347_processed"
	const stuckID = "evt_dismiss_347_stuck"
	const claimedID = "evt_dismiss_347_claimed"
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from billing.stripe_webhook_events where event_id in ($1, $2, $3, $4)`,
			failedID, processedID, stuckID, claimedID)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, ownerID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = $1`, ownerID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, ownerID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, ownerID)
	}
	clean()
	defer clean()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $2, 'Webhook Owner', false, now())`, ownerID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none')`, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.stripe_webhook_events (event_id, event_type, status, error, processed_at)
values ($1, 'invoice.paid', 'failed', 'HTTP 500: gone', now() - interval '2 days'),
       ($2, 'invoice.paid', 'processed', null, now() - interval '2 days'),
       ($3, 'invoice.paid', 'processing', null, now() - interval '2 hours'),
       ($4, 'invoice.paid', 'processing', null, now())`, failedID, processedID, stuckID, claimedID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	mux := http.NewServeMux()
	admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
		billingOverrideAuth{actor: &identitykit.Profile{ID: ownerID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner"}}, app.AdminOwnership(db)).Register(mux)
	dismiss := func(id string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/system/webhooks/"+id+"/dismiss", nil))
		return rec
	}

	if rec := dismiss(processedID); rec.Code != http.StatusConflict {
		t.Fatalf("dismissing a processed event = %d %s, want 409", rec.Code, rec.Body.String())
	}
	// A claim inside its lease may still finish; one past it is a dead handler.
	if rec := dismiss(claimedID); rec.Code != http.StatusConflict {
		t.Fatalf("dismissing a live claim = %d %s, want 409", rec.Code, rec.Body.String())
	}
	if rec := dismiss(stuckID); rec.Code != http.StatusOK {
		t.Fatalf("dismissing a stuck processing event = %d %s, want 200", rec.Code, rec.Body.String())
	}
	if rec := dismiss("evt_missing_347"); rec.Code != http.StatusNotFound {
		t.Fatalf("dismissing a missing event = %d, want 404", rec.Code)
	}
	rec := dismiss(failedID)
	if rec.Code != http.StatusOK {
		t.Fatalf("dismiss = %d %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Row struct {
			Status      string  `json:"status"`
			DismissedAt *string `json:"dismissed_at"`
			DismissedBy *string `json:"dismissed_by"`
		} `json:"row"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Row.Status != "failed" || body.Row.DismissedAt == nil || body.Row.DismissedBy == nil ||
		*body.Row.DismissedBy != ownerEmail {
		t.Fatalf("dismissed row = %+v", body.Row)
	}
	// Dismissing twice keeps the first stamp and writes one audit row.
	if rec := dismiss(failedID); rec.Code != http.StatusOK {
		t.Fatalf("second dismiss = %d %s", rec.Code, rec.Body.String())
	}
	var audits int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs where actor_profile_id = $1 and record_id = $2`,
		ownerID, failedID).Scan(&audits); err != nil || audits != 1 {
		t.Fatalf("audit rows = %d, %v; want 1", audits, err)
	}

	list := httptest.NewRecorder()
	mux.ServeHTTP(list, httptest.NewRequest(http.MethodGet, "/api/admin/system/webhooks?provider=stripe&q=evt_dismiss_347", nil))
	if list.Code != http.StatusOK {
		t.Fatalf("list = %d %s", list.Code, list.Body.String())
	}
	var page struct {
		Rows []struct {
			EventID     string  `json:"event_id"`
			Status      string  `json:"status"`
			DismissedAt *string `json:"dismissed_at"`
			DismissedBy *string `json:"dismissed_by"`
		} `json:"rows"`
	}
	if err := json.Unmarshal(list.Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, row := range page.Rows {
		seen[row.EventID] = true
		dismissed := row.DismissedAt != nil && row.DismissedBy != nil
		if want := row.EventID == failedID || row.EventID == stuckID; dismissed != want {
			t.Fatalf("listed %s (status %s) dismissed=%v, want %v", row.EventID, row.Status, dismissed, want)
		}
	}
	if !seen[failedID] || !seen[processedID] {
		t.Fatalf("the dismissed row must stay listed: %+v", page.Rows)
	}
}
