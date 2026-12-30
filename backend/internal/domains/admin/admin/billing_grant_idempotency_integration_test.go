//go:build integration

package admin_test

import (
	"context"
	"encoding/json"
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

// A manual meter grant whose response is lost and is confirmed again must be
// one grant: one grant row, one meter credit, one audit row. The retry answers
// with the first grant (replayed) even after the reason was reworded.
func TestAdminGrantIsIdempotentOnTheSuppliedKey(t *testing.T) {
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

	const ownerID = "52000000-0000-4000-8000-000000000278"
	const targetID = "52000000-0000-4000-8000-000000000279"
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, ownerID)
		_, _ = pool.Exec(ctx, `delete from billing.meter_balances where profile_id = $1`, targetID)
		_, _ = pool.Exec(ctx, `delete from billing.meter_ledger where profile_id = $1`, targetID)
		_, _ = pool.Exec(ctx, `delete from billing.grants where profile_id = $1`, targetID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1, $2)`, ownerID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, ownerID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, ownerID, targetID)
	}
	clean()
	defer clean()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values
  ($1, $3, 'Grant Owner', false, now()),
  ($2, 'grant-idem-target-278@example.com', 'Grant Target', false, now())`,
		ownerID, targetID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none'), ($2, 'free', 'none')`, ownerID, targetID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	engine := app.NewEntitlementEngine(db)
	mux := http.NewServeMux()
	h := admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
		billingOverrideAuth{actor: &identitykit.Profile{
			ID: ownerID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner",
		}},
		admin.WithEntitlementEngine(engine), app.AdminOwnership(db))
	h.Register(mux)

	post := func(key string, amount int, reason string) (int, map[string]any) {
		body, _ := json.Marshal(map[string]any{
			"profile_id": targetID, "entitlement_key": entitlementkit.MeterAIRequests,
			"amount": amount, "reason": reason,
		})
		req := httptest.NewRequest(http.MethodPost, "/api/admin/billing/grants", strings.NewReader(string(body)))
		req.Header.Set("Content-Type", "application/json")
		if key != "" {
			req.Header.Set("Idempotency-Key", key)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		var out map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return rec.Code, out
	}
	counts := func() (grants, credits, audits int) {
		if err := pool.QueryRow(ctx, `
select (select count(*) from billing.grants where profile_id = $1 and source_kind = 'admin'),
       (select count(*) from billing.meter_ledger
        where profile_id = $1 and meter_key = $2 and reason = 'admin_grant'),
       (select count(*) from platform.audit_logs
        where actor_profile_id = $3 and action = 'billing.grant_create')`,
			targetID, entitlementkit.MeterAIRequests, ownerID).Scan(&grants, &credits, &audits); err != nil {
			t.Fatal(err)
		}
		return grants, credits, audits
	}

	code, first := post("grant-dialog-1", 9, "support goodwill")
	if code != http.StatusOK || first["replayed"] != false || first["id"] == "" {
		t.Fatalf("first grant = %d %v", code, first)
	}
	code, retry := post("grant-dialog-1", 9, "support goodwill, ticket 42")
	if code != http.StatusOK || retry["id"] != first["id"] || retry["replayed"] != true {
		t.Fatalf("retry = %d %v, want the first result %v", code, retry, first)
	}
	if g, c, a := counts(); g != 1 || c != 1 || a != 1 {
		t.Fatalf("after retry grants=%d credits=%d audits=%d, want 1/1/1", g, c, a)
	}
	if balance, err := engine.Balance(ctx, targetID, entitlementkit.MeterAIRequests, 0); err != nil || balance != 9 {
		t.Fatalf("balance=%d err=%v, want 9", balance, err)
	}

	// The same key cannot be pointed at a different amount.
	if code, out := post("grant-dialog-1", 90, "support goodwill"); code != http.StatusConflict {
		t.Fatalf("key reused for a different grant = %d %v, want 409", code, out)
	}

	// A new dialog is a new grant; meter grants stack.
	if code, out := post("grant-dialog-2", 9, "support goodwill"); code != http.StatusOK ||
		out["id"] == first["id"] || out["replayed"] != false {
		t.Fatalf("second grant = %d %v", code, out)
	}
	if g, c, a := counts(); g != 2 || c != 2 || a != 2 {
		t.Fatalf("after a second grant grants=%d credits=%d audits=%d, want 2/2/2", g, c, a)
	}
}

// A NUL in an operator's reason (pasted from a terminal, or sent by a script)
// used to reach a Postgres text column and fail the grant and its revoke with a
// 500. It is dropped instead, in the stored reason and the audit summary alike.
func TestAdminGrantReasonsDropNULIntegration(t *testing.T) {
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
	const ownerID = "52000000-0000-4000-8000-000000000288"
	const targetID = "52000000-0000-4000-8000-000000000289"
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, ownerID)
		_, _ = pool.Exec(ctx, `delete from billing.grants where profile_id = $1`, targetID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1, $2)`, ownerID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, ownerID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, ownerID, targetID)
	}
	clean()
	defer clean()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values
  ($1, $2, 'Grant Owner', false, now()),
  ($3, 'grant-nul-target-289@example.com', 'Grant Target', false, now())`,
		ownerID, ownerEmail, targetID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none'), ($2, 'free', 'none')`, ownerID, targetID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	mux := http.NewServeMux()
	h := admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
		billingOverrideAuth{actor: &identitykit.Profile{
			ID: ownerID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner",
		}},
		admin.WithEntitlementEngine(app.NewEntitlementEngine(db)), app.AdminOwnership(db))
	h.Register(mux)
	post := func(path string, body map[string]any) (int, map[string]any) {
		raw, _ := json.Marshal(body)
		req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(string(raw)))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		var out map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return rec.Code, out
	}

	code, created := post("/api/admin/billing/grants", map[string]any{
		"profile_id": targetID, "entitlement_key": "premium_content", "reason": "support\x00 goodwill",
	})
	if code != http.StatusOK {
		t.Fatalf("grant with a NUL in its reason = %d %v", code, created)
	}
	id, _ := created["id"].(string)
	if code, out := post("/api/admin/billing/grants/"+id+"/revoke", map[string]any{"reason": "dup\x00licate"}); code != http.StatusOK {
		t.Fatalf("revoke with a NUL in its reason = %d %v", code, out)
	}
	var reason, revocation, summary string
	if err := pool.QueryRow(ctx, `select coalesce(revocation_reason, '') from billing.grants where id = $1`, id).
		Scan(&revocation); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
select (select after_json->>'reason' from platform.audit_logs where actor_profile_id = $1 and action = 'billing.grant_create'),
       (select summary from platform.audit_logs where actor_profile_id = $1 and action = 'billing.grant_revoke')`,
		ownerID).Scan(&reason, &summary); err != nil {
		t.Fatal(err)
	}
	if reason != "support goodwill" || revocation != "duplicate" || !strings.HasSuffix(summary, ": duplicate") {
		t.Fatalf("reason=%q revocation=%q summary=%q", reason, revocation, summary)
	}
}
