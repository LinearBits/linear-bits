//go:build integration

package admin

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const (
	tokenActorID  = "10000000-0000-4000-8000-000000000192"
	tokenTargetID = "20000000-0000-4000-8000-000000000192"
	// tokenGhostID names a malformed actor id, so the audit insert's $1::uuid
	// parameter fails: the way a test makes the audit write fail.
	tokenGhostID = "not-a-uuid"
)

// A learn-token correction moves money, so the audit row and the ledger row are
// one fact: the audit must commit with the movement, exactly once per movement.
func TestLearnTokenAdjustmentIsAuditedWithTheLedgerIntegration(t *testing.T) {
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
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1 or record_id = $2`, tokenActorID, tokenTargetID)
		_, _ = pool.Exec(ctx, `delete from billing.meter_ledger where profile_id = $1`, tokenTargetID)
		_, _ = pool.Exec(ctx, `delete from billing.meter_balances where profile_id = $1`, tokenTargetID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1, $2)`, tokenActorID, tokenTargetID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, tokenActorID, tokenTargetID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, tokenActorID, tokenTargetID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, account_status, email_verified_at)
values
  ($1, $3, 'Tokens Owner', false, 'active', now()),
  ($2, 'tokens-target@example.com', 'Tokens Target', false, 'active', now())`,
		tokenActorID, tokenTargetID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, tokenActorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1, 'free', 'none'), ($2, 'free', 'none')`, tokenActorID, tokenTargetID); err != nil {
		t.Fatal(err)
	}

	db := database.NewDB(pool)
	auth := &rankTestAuth{as: &identitykit.Profile{ID: tokenActorID, Email: ownerEmail, AdminRole: identitykit.RoleOwner, IsAdmin: true}}
	handler := NewHandler(db, profile.NewRepository(db, nil), nil, nil, auth, WithEntitlementEngine(entitlement.NewEngine(db, entitlement.WithCatalogSource(billing.NewCatalogStore(db)), entitlement.WithProfileLocker(profile.NewBillingProfileStore()))), TestOwnership(db))
	mux := http.NewServeMux()
	handler.Register(mux)

	adjust := func(key, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/admin/users/"+tokenTargetID+"/learn-tokens", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Idempotency-Key", key)
		mux.ServeHTTP(rec, req)
		return rec
	}
	count := func(query string, args ...any) (n int) {
		t.Helper()
		if err := pool.QueryRow(ctx, query, args...).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	adjustments := func() int {
		return count(`select count(*) from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and reason like 'admin_adjust:%'`, tokenTargetID, entitlementkit.MeterLearnTokens)
	}
	audits := func() int {
		return count(`select count(*) from platform.audit_logs
where action = 'billing.learn_tokens_adjust' and record_id = $1`, tokenTargetID)
	}
	balance := func() int {
		return count(`select balance from billing.meter_balances where profile_id = $1 and meter_key = $2`,
			tokenTargetID, entitlementkit.MeterLearnTokens)
	}

	// One movement, one audit row.
	if rec := adjust("first", `{"delta":5,"reason":"goodwill"}`); rec.Code != http.StatusOK {
		t.Fatalf("adjust = %d %s, want 200", rec.Code, rec.Body.String())
	}
	afterFirst := balance()
	if adjustments() != 1 || audits() != 1 {
		t.Fatalf("after one adjustment: %d ledger rows and %d audit rows, want 1 and 1", adjustments(), audits())
	}

	// A double-click replays the same key: the ledger already refuses it, and the
	// trail must not claim a second correction was made.
	if rec := adjust("first", `{"delta":5,"reason":"goodwill"}`); rec.Code != http.StatusOK {
		t.Fatalf("replay = %d %s, want 200", rec.Code, rec.Body.String())
	}
	if balance() != afterFirst || adjustments() != 1 {
		t.Fatalf("the replay moved the wallet: balance %d -> %d, %d ledger rows", afterFirst, balance(), adjustments())
	}
	if audits() != 1 {
		t.Fatalf("the replay left %d audit rows, want the original 1", audits())
	}

	// A debit the balance cannot cover moves nothing and records nothing.
	if rec := adjust("overdraw", `{"delta":-100000,"reason":"too much"}`); rec.Code != http.StatusConflict {
		t.Fatalf("overdraw = %d %s, want 409", rec.Code, rec.Body.String())
	}
	if audits() != 1 || adjustments() != 1 {
		t.Fatalf("a refused debit left %d audit rows and %d ledger rows", audits(), adjustments())
	}

	// When the audit row cannot be written, the wallet must not move: the old
	// order committed the ledger first, threw the audit error away and answered
	// {"ok":true}, leaving money moved with no record of who moved it.
	auth.as = &identitykit.Profile{ID: tokenGhostID, AdminRole: identitykit.RoleOwner, IsAdmin: true}
	before := balance()
	rec := adjust("unaudited", `{"delta":7,"reason":"audit will fail"}`)
	if rec.Code < http.StatusInternalServerError {
		t.Fatalf("adjust with an unwritable audit = %d %s, want a 5xx", rec.Code, rec.Body.String())
	}
	if balance() != before || adjustments() != 1 {
		t.Fatalf("the wallet moved without an audit row: balance %d -> %d, %d ledger rows", before, balance(), adjustments())
	}
}
