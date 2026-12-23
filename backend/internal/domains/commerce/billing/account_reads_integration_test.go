//go:build integration

package billing

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/dbtest"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

var errBatchFailed = errors.New("batch failed")

type unbatchedEngine struct{ *entitlement.Engine }

func (unbatchedEngine) AccountBalances(
	context.Context, entitlementkit.ResolveOptions, *entitlementkit.Resolved, []string, map[string]int, time.Time, ...database.Read,
) (map[string]entitlementkit.Allowance, map[string]int, error) {
	return nil, nil, errBatchFailed
}

func getJSON(t *testing.T, h *Handler, target string) map[string]any {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, target, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("%s = %d %s", target, rec.Code, rec.Body.String())
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	return body
}

func TestAccountPagesReadTheWalletInOneRoundTripPostgres(t *testing.T) {
	_, seed, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	cfg, err := pgxpool.ParseConfig(os.Getenv("TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = 1
	trips := dbtest.CountRoundTrips(cfg)
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	db := database.NewDB(pool)
	engine := entitlement.NewEngine(db)
	h := NewHandler(NewRepository(db, WithProfileStore(profile.NewBillingProfileStore())), addonTestAuth{p: &identitykit.Profile{ID: profileID, PlanID: "free"}}, checkoutEnabledConfig())
	h.engine = engine

	same := func(step string, wantTrial bool) {
		t.Helper()
		batched := getJSON(t, h, "/api/billing/me")
		h.engine = unbatchedEngine{engine}
		oneByOne := getJSON(t, h, "/api/billing/me")
		h.engine = engine
		if !reflect.DeepEqual(batched, oneByOne) {
			t.Fatalf("%s: read together %v\nread one by one %v", step, batched, oneByOne)
		}
		if batched["trial_eligible"] != wantTrial {
			t.Fatalf("%s: trial_eligible = %v, want %v", step, batched["trial_eligible"], wantTrial)
		}
	}
	for _, target := range []string{"/api/billing/me", "/api/billing/usage"} {
		getJSON(t, h, target)
		getJSON(t, h, target)
		n := trips.During(func() { getJSON(t, h, target) })
		t.Logf("%s: %d round trips", target, n)
		if n != 2 {
			t.Errorf("%s made %d round trips, want 2: the billing state, then the rest", target, n)
		}
	}
	same("new account", true)

	if ok, err := engine.Spend(ctx, profileID, entitlementkit.MeterSandboxRuns, 1, "sandbox_run", "run:account"); err != nil || !ok.OK {
		t.Fatalf("spend = %+v err=%v", ok, err)
	}
	if _, err := engine.Refund(ctx, profileID, entitlementkit.MeterJobApplies, 7, "purchase", "cs_account"); err != nil {
		t.Fatal(err)
	}
	same("after a spend and a purchase", true)
	usage := getJSON(t, h, "/api/billing/usage?ledger_meter="+entitlementkit.MeterSandboxRuns)
	if rows := usage["ledger"].([]any); len(rows) < 2 {
		t.Fatalf("usage ledger = %v, want the claim and the spend", rows)
	}

	if _, err := seed.Exec(ctx, `
insert into billing.subscription_events (profile_id, status, previous_status)
values ($1::uuid, 'canceled', 'active')`, profileID); err != nil {
		t.Fatal(err)
	}
	same("after a cancelled plan", false)
}

// The ledger a member sees on the first read of a period holds the claim that
// same read made.
func TestUsageLedgerIncludesTheClaimTheReadMadePostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	h := NewHandler(repo, addonTestAuth{p: &identitykit.Profile{ID: profileID, PlanID: "free"}}, checkoutEnabledConfig())
	h.engine = entitlement.NewEngine(database.NewDB(pool))
	usage := getJSON(t, h, "/api/billing/usage?ledger_meter="+entitlementkit.MeterSandboxRuns)
	rows := usage["ledger"].([]any)
	if len(rows) != 1 || rows[0].(map[string]any)["reason"] != "period_grant" {
		t.Fatalf("first usage ledger = %v, want this period's claim", rows)
	}
}
