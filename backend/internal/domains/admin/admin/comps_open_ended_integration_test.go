//go:build integration

package admin_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

// A gift to a member an owner set to Pro with no end date records the gift and
// leaves that access open-ended; rewriting it as a dated comp ended it a week on.
func TestCompGiftKeepsOpenEndedProPostgres(t *testing.T) {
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
	const ownerID = "52000000-0000-4000-8000-000000000431"
	const targetID = "52000000-0000-4000-8000-000000000432"
	const targetEmail = "comp-open-ended-431@example.com"
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from public.comp_invitations where email = $1`, targetEmail)
		_, _ = pool.Exec(ctx, `delete from kernel.audit_logs where actor_profile_id in ($1, $2) or record_id in ($1, $2)`, ownerID, targetID)
		_, _ = pool.Exec(ctx, `delete from public.profiles where id in ($1, $2)`, ownerID, targetID)
	}
	clean()
	defer clean()
	if _, err := pool.Exec(ctx, `
insert into public.profiles
  (id, email, display_name, is_anonymous, is_admin, admin_role, plan_id, subscription_status, email_verified_at)
values
  ($1, 'admin@linearbits.com', 'Comp Owner', false, true, 'owner', 'free', 'none', null),
  ($2, $3, 'Open Pro', false, false, null, 'pro', 'active', now())`,
		ownerID, targetID, targetEmail); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	mux := http.NewServeMux()
	h := admin.NewHandler(db, profile.NewRepository(db, nil), billing.NewRepository(db, billing.WithProfileStore(profile.NewBillingProfileStore())), nil,
		billingOverrideAuth{actor: &identitykit.Profile{ID: ownerID, Email: "admin@linearbits.com", IsAdmin: true, AdminRole: "owner"}},
		admin.WithMailStatus(&compTestMail{}))
	h.Register(mux)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/admin/comps", strings.NewReader(`{"email":"`+targetEmail+`","duration":"week"}`))
	req.Header.Set("Content-Type", "application/json")
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("grant status=%d body=%s", rec.Code, rec.Body.String())
	}
	var plan, status string
	var end *time.Time
	if err := pool.QueryRow(ctx, `select plan_id, subscription_status, current_period_end from public.profiles where id = $1`, targetID).Scan(&plan, &status, &end); err != nil {
		t.Fatal(err)
	}
	if plan != "pro" || status != "active" || end != nil {
		t.Fatalf("open-ended Pro became plan=%s status=%s end=%v", plan, status, end)
	}
	var gifts int
	if err := pool.QueryRow(ctx, `select count(*) from public.comp_invitations where email = $1 and redeemed_by_profile_id = $2`, targetEmail, targetID).Scan(&gifts); err != nil || gifts != 1 {
		t.Fatalf("gift ledger rows=%d err=%v, want 1", gifts, err)
	}
}
