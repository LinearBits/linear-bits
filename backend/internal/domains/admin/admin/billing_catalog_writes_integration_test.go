package admin_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type catalogWriteHarness struct {
	pool *pgxpool.Pool
	mux  *http.ServeMux
}

func newCatalogWriteHarness(t *testing.T, actorID string) catalogWriteHarness {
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
values ($1, $2, 'Catalog Admin', false, now())`,
		actorID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, 'owner')`, actorID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	mux := http.NewServeMux()
	h := admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
		billingOverrideAuth{actor: &identitykit.Profile{
			ID: actorID, Email: ownerEmail, IsAdmin: true, AdminRole: identitykit.RoleOwner,
		}},
		admin.WithEntitlementEngine(app.NewEntitlementEngine(db)), app.AdminOwnership(db))
	h.Register(mux)
	return catalogWriteHarness{pool: pool, mux: mux}
}

func (c catalogWriteHarness) do(t *testing.T, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	c.mux.ServeHTTP(rec, req)
	return rec
}

// A rename sent alone must not hide, deactivate, or reorder the plan.
func TestPlanUpsertKeepsFieldsTheBodyOmits(t *testing.T) {
	c := newCatalogWriteHarness(t, "52000000-0000-4000-8000-000000000201")
	ctx := context.Background()
	const id = "p3_partial_plan"
	t.Cleanup(func() { _, _ = c.pool.Exec(ctx, `delete from billing.plans where id = $1`, id) })

	if rec := c.do(t, http.MethodPut, "/api/admin/billing/plans/"+id,
		`{"name":"Original","description":"kept","sort_order":7,"visible":true,"active":false,"highlight":true}`); rec.Code != http.StatusOK {
		t.Fatalf("create status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := c.do(t, http.MethodPut, "/api/admin/billing/plans/"+id, `{"name":"Renamed"}`); rec.Code != http.StatusOK {
		t.Fatalf("rename status=%d body=%s", rec.Code, rec.Body.String())
	}
	var name, description string
	var sortOrder int
	var visible, active, highlight bool
	if err := c.pool.QueryRow(ctx, `
select name, description, sort_order, visible, active, highlight from billing.plans where id = $1`, id).
		Scan(&name, &description, &sortOrder, &visible, &active, &highlight); err != nil {
		t.Fatal(err)
	}
	if name != "Renamed" || description != "kept" || sortOrder != 7 || !visible || active || !highlight {
		t.Fatalf("after rename: name=%q description=%q sort=%d visible=%v active=%v highlight=%v",
			name, description, sortOrder, visible, active, highlight)
	}
}

func TestOfferUpsertRejectsMalformedStorefrontRows(t *testing.T) {
	c := newCatalogWriteHarness(t, "52000000-0000-4000-8000-000000000202")
	ctx := context.Background()
	const id = "p3_offer_shape"
	t.Cleanup(func() { _, _ = c.pool.Exec(ctx, `delete from billing.offers where id = $1`, id) })

	for name, body := range map[string]string{
		"negative price":  `{"kind":"pack_one_time","title":"T","price_cents":-500,"max_quantity":1,"active":false}`,
		"zero quantity":   `{"kind":"pack_one_time","title":"T","price_cents":500,"max_quantity":0,"active":false}`,
		"unknown kind":    `{"kind":"bundle","title":"T","price_cents":500,"max_quantity":1,"active":false}`,
		"bad stripe id":   `{"kind":"pack_one_time","title":"T","price_cents":500,"max_quantity":1,"active":true,"stripe_price_id":"oops"}`,
		"free and active": `{"kind":"pack_one_time","title":"T","price_cents":0,"max_quantity":1,"active":true,"stripe_price_id":"price_p3OfferShape"}`,
	} {
		if rec := c.do(t, http.MethodPut, "/api/admin/billing/offers/"+id, body); rec.Code != http.StatusBadRequest {
			t.Fatalf("%s: status=%d body=%s", name, rec.Code, rec.Body.String())
		}
	}
	var stored bool
	if err := c.pool.QueryRow(ctx, `select exists (select 1 from billing.offers where id = $1)`, id).Scan(&stored); err != nil {
		t.Fatal(err)
	}
	if stored {
		t.Fatal("a rejected offer was stored")
	}
	if rec := c.do(t, http.MethodPut, "/api/admin/billing/offers/"+id,
		`{"kind":"pack_one_time","title":"T","price_cents":500,"max_quantity":2,"active":false,"stripe_price_id":"price_p3OfferShape"}`); rec.Code != http.StatusOK {
		t.Fatalf("valid offer status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// The raw grant-rule editor writes the same rows Usage Limits and Plan
// Features guard, so it must refuse the same "paid below Free" states.
func TestGrantRuleEditsKeepPaidPlansAtOrAboveFree(t *testing.T) {
	c := newCatalogWriteHarness(t, "52000000-0000-4000-8000-000000000203")
	ctx := context.Background()

	var freeAmount, proAmount int
	if err := c.pool.QueryRow(ctx, `
select f.amount, p.amount from billing.grant_rules f
join billing.grant_rules p on p.entitlement_key = f.entitlement_key and p.source_kind = 'plan' and p.source_id = 'pro'
  and p.content_ref_type = '' and p.content_ref_id = ''
where f.source_kind = 'plan' and f.source_id = 'free' and f.entitlement_key = 'interview_boards'
  and f.content_ref_type = '' and f.content_ref_id = ''`).Scan(&freeAmount, &proAmount); err != nil {
		t.Fatal(err)
	}
	if freeAmount < 1 {
		t.Fatalf("seeded Free interview_boards = %d, want a positive allowance", freeAmount)
	}
	lower := `{"source_kind":"plan","source_id":"pro","entitlement_key":"interview_boards","amount":` + strconv.Itoa(freeAmount-1) + `}`
	if rec := c.do(t, http.MethodPost, "/api/admin/billing/grant-rules", lower); rec.Code != http.StatusBadRequest {
		t.Fatalf("lower-than-Free status=%d body=%s", rec.Code, rec.Body.String())
	}
	var after int
	if err := c.pool.QueryRow(ctx, `
select amount from billing.grant_rules where source_kind = 'plan' and source_id = 'pro'
  and entitlement_key = 'interview_boards' and content_ref_type = '' and content_ref_id = ''`).Scan(&after); err != nil {
		t.Fatal(err)
	}
	if after != proAmount {
		t.Fatalf("pro interview_boards = %d after a refused edit, want %d", after, proAmount)
	}
	same := `{"source_kind":"plan","source_id":"pro","entitlement_key":"interview_boards","amount":` + strconv.Itoa(proAmount) + `}`
	if rec := c.do(t, http.MethodPost, "/api/admin/billing/grant-rules", same); rec.Code != http.StatusOK {
		t.Fatalf("same-value edit status=%d body=%s", rec.Code, rec.Body.String())
	}

	var featureRuleID int64
	if err := c.pool.QueryRow(ctx, `
select id from billing.grant_rules where source_kind = 'plan' and source_id = 'pro' and entitlement_key = 'canvas'
  and content_ref_type = '' and content_ref_id = ''`).Scan(&featureRuleID); err != nil {
		t.Fatal(err)
	}
	if rec := c.do(t, http.MethodDelete, "/api/admin/billing/grant-rules/"+strconv.FormatInt(featureRuleID, 10), ""); rec.Code != http.StatusBadRequest {
		t.Fatalf("delete Free-included feature from Pro status=%d body=%s", rec.Code, rec.Body.String())
	}
	var kept bool
	if err := c.pool.QueryRow(ctx, `select exists (select 1 from billing.grant_rules where id = $1)`, featureRuleID).Scan(&kept); err != nil {
		t.Fatal(err)
	}
	if !kept {
		t.Fatal("refused delete still removed the rule")
	}
}

// Console overrides are transitions like any other: the paying series walks
// billing_subscription_events back from the live count, so an unlogged
// override read as "paying for the whole window".
func TestBillingOverrideLogsASubscriptionEvent(t *testing.T) {
	c := newCatalogWriteHarness(t, "52000000-0000-4000-8000-000000000205")
	ctx := context.Background()
	const targetID = "52000000-0000-4000-8000-000000000206"
	cleanup := func() {
		_, _ = c.pool.Exec(ctx, `delete from billing.subscription_events where profile_id = $1`, targetID)
		_, _ = c.pool.Exec(ctx, `delete from billing.accounts where user_id = $1`, targetID)
		_, _ = c.pool.Exec(ctx, `delete from identity.users where id = $1`, targetID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := c.pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'override-target@example.com', 'Target', false)`, targetID); err != nil {
		t.Fatal(err)
	}
	if _, err := c.pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1, 'free', 'none')`, targetID); err != nil {
		t.Fatal(err)
	}
	if rec := c.do(t, http.MethodPatch, "/api/admin/users/"+targetID+"/billing",
		`{"plan_id":"pro","subscription_status":"active"}`); rec.Code != http.StatusOK {
		t.Fatalf("override status=%d body=%s", rec.Code, rec.Body.String())
	}
	// A save that changes nothing is not a transition.
	if rec := c.do(t, http.MethodPatch, "/api/admin/users/"+targetID+"/billing",
		`{"plan_id":"pro","subscription_status":"active"}`); rec.Code != http.StatusOK {
		t.Fatalf("repeat override status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := c.do(t, http.MethodPost, "/api/admin/users/"+targetID+"/billing/clear", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("clear status=%d body=%s", rec.Code, rec.Body.String())
	}
	rows, err := c.pool.Query(ctx, `
select previous_status || '>' || status, previous_plan || '>' || plan_id
from billing.subscription_events where profile_id = $1 order by id`, targetID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var got []string
	for rows.Next() {
		var status, plan string
		if err := rows.Scan(&status, &plan); err != nil {
			t.Fatal(err)
		}
		got = append(got, status+" "+plan)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0] != "none>active free>pro" || got[1] != "active>none pro>free" {
		t.Fatalf("events=%v, want the override and the clear", got)
	}
}
