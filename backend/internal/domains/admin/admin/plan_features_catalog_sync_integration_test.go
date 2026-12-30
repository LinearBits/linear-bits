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
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The Pro features grid writes grant rules; plan_catalog.features is what the
// gates fall back to and the engagement report reads. One edit must move both.
func TestPlanFeatureEditKeepsPlanCatalogFeaturesInStep(t *testing.T) {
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

	const (
		actorID = "52000000-0000-4000-8000-000000000356"
		key     = "test_plan_catalog_sync"
	)
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from billing.grant_rules where entitlement_key = $1`, key)
		_, _ = pool.Exec(ctx, `update billing.plan_catalog set features = array_remove(features, $1::text) where $1::text = any(features)`, key)
		_, _ = pool.Exec(ctx, `delete from billing.entitlements where key = $1`, key)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, actorID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $2, 'Catalog Sync Admin', false, now())`,
		actorID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, actorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none')`, actorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.entitlements (key, service_id, kind, display_name)
values ($1, 'learn', 'flag', 'Catalog sync test')`, key); err != nil {
		t.Fatal(err)
	}

	db := database.NewDB(pool)
	mux := http.NewServeMux()
	h := admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
		billingOverrideAuth{actor: &identitykit.Profile{
			ID: actorID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner",
		}}, admin.WithEntitlementEngine(app.NewEntitlementEngine(db)), app.AdminOwnership(db))
	h.Register(mux)

	put := func(t *testing.T, body string) {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut, "/api/admin/billing/plan-features/"+key, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
	}
	proLists := func(t *testing.T) bool {
		t.Helper()
		var listed bool
		if err := pool.QueryRow(ctx,
			`select $1::text = any(features) from billing.plan_catalog where id = 'pro'`, key).Scan(&listed); err != nil {
			t.Fatal(err)
		}
		return listed
	}

	put(t, `{"plans":{"pro":true},"reason":"catalog sync test"}`)
	if !proLists(t) {
		t.Fatal("granting the feature to Pro left it off plan_catalog.features")
	}
	put(t, `{"plans":{"pro":true},"reason":"catalog sync test again"}`)
	var copies int
	if err := pool.QueryRow(ctx,
		`select cardinality(array_positions(features, $1::text)) from billing.plan_catalog where id = 'pro'`, key).Scan(&copies); err != nil {
		t.Fatal(err)
	}
	if copies != 1 {
		t.Fatalf("plan_catalog.features lists the feature %d times", copies)
	}
	put(t, `{"plans":{"pro":false},"reason":"catalog sync test removal"}`)
	if proLists(t) {
		t.Fatal("withdrawing the feature from Pro left it on plan_catalog.features")
	}
}
