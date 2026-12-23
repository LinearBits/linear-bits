//go:build integration

package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The history read billing.grants through columns the table never had
// (reason, grant_amount), swallowed the error, and answered every account with
// an empty grants list. An admin grant stores its reason in source_id and
// leaves entitlement_key and content refs NULL; all of it must come back.
func TestUserBillingHistoryListsTheAccountsGrants(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var profileID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('billing history grant probe', false)
returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.grants where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, profileID)
	})
	if _, err := pool.Exec(ctx, `
insert into billing.grants (profile_id, source_kind, source_id, amount)
values ($1::uuid, 'admin', 'goodwill after outage', 3)`, profileID); err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	NewHandler(database.NewDB(pool), nil, nil, nil, metricsTestAuth{}, TestOwnership(database.NewDB(pool))).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/billing/users/"+profileID+"/history", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body.String())
	}
	var out userBillingHistoryResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Grants) != 1 {
		t.Fatalf("grants = %+v, want the one admin grant", out.Grants)
	}
	g := out.Grants[0]
	if g.SourceKind != "admin" || g.Reason != "goodwill after outage" || g.GrantAmount == nil || *g.GrantAmount != 3 ||
		g.State != "active" {
		t.Fatalf("grant = %+v", g)
	}
}
