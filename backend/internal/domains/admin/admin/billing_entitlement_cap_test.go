//go:build integration

package admin_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The rollover ceiling decides how many tokens an account can bank, so an edit
// that silently resets it to "uncapped" is a billing change nobody asked for.
// The entitlement editor sends whole rows, and any client that predates the
// column sends no cap at all.
func TestEntitlementUpsertKeepsARolloverCapItWasNotAskedToChange(t *testing.T) {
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

	const actorID = "52000000-0000-4000-8000-000000000181"
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, actorID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $2, 'Cap Admin', false, now())`,
		actorID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, actorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none')`, actorID); err != nil {
		t.Fatal(err)
	}

	db := database.NewDB(pool)
	engine := app.NewEntitlementEngine(db)
	mux := http.NewServeMux()
	h := admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
		billingOverrideAuth{actor: &identitykit.Profile{
			ID: actorID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner",
		}},
		admin.WithEntitlementEngine(engine), app.AdminOwnership(db))
	h.Register(mux)

	put := func(t *testing.T, body string) {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut,
			"/api/admin/billing/entitlements/"+entitlementkit.MeterLearnTokens, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Request-ID", "cap-test-181")
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
	}
	capNow := func(t *testing.T) int {
		t.Helper()
		var n int
		if err := pool.QueryRow(ctx,
			`select rollover_cap_periods from billing.entitlements where key = $1`,
			entitlementkit.MeterLearnTokens).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	// Migration 222 ships the three-period ceiling.
	if got := capNow(t); got != 3 {
		t.Fatalf("seeded cap = %d, want 3", got)
	}

	const rowWithoutCap = `{"service_id":"learn","kind":"meter","unit":"token",
"reset_period":"month","rollover":true,"display_name":"Learn Tokens",
"description":"Monthly tokens","active":true}`
	put(t, rowWithoutCap)
	if got := capNow(t); got != 3 {
		t.Fatalf("cap = %d after an edit that never mentioned it, want 3", got)
	}

	// An explicit value is honoured, including 0 for "uncapped".
	put(t, strings.Replace(rowWithoutCap, `"rollover":true`, `"rollover":true,"rollover_cap_periods":6`, 1))
	if got := capNow(t); got != 6 {
		t.Fatalf("cap = %d after an explicit 6, want 6", got)
	}
	put(t, strings.Replace(rowWithoutCap, `"rollover":true`, `"rollover":true,"rollover_cap_periods":0`, 1))
	if got := capNow(t); got != 0 {
		t.Fatalf("cap = %d after an explicit 0, want 0 (uncapped)", got)
	}

	// Restore the shipped value so a shared database is left as found.
	put(t, strings.Replace(rowWithoutCap, `"rollover":true`, `"rollover":true,"rollover_cap_periods":3`, 1))

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPut,
		"/api/admin/billing/entitlements/"+entitlementkit.MeterLearnTokens,
		strings.NewReader(strings.Replace(rowWithoutCap, `"rollover":true`, `"rollover":true,"rollover_cap_periods":-2`, 1)))
	req.Header.Set("Content-Type", "application/json")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("negative cap status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := capNow(t); got != 3 {
		t.Fatalf("cap = %d after a rejected edit, want 3", got)
	}
}
