//go:build integration

package interview

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

// A Free host approves one board guest (migration 305). Re-approving a seated
// guest is free, and kicking one frees the seat.
func TestApproveStopsAtTheHostsGuestAllowancePostgres(t *testing.T) {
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
	var owner string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('Guest allowance host', false)
returning id::text`).Scan(&owner); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, owner)
	}()

	store := &admissionStore{
		session: &InterviewSession{ID: "sess-1", OwnerProfileID: &owner, Status: "active", GuestLinkEnabled: true},
		participants: map[string]*InterviewParticipant{
			"guest-1": {ProfileID: "guest-1", Role: "guest", AdmissionStatus: AdmissionPending},
			"guest-2": {ProfileID: "guest-2", Role: "guest", AdmissionStatus: AdmissionPending},
			"guest-3": {ProfileID: "guest-3", Role: "guest", AdmissionStatus: AdmissionPending},
		},
	}
	host := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner, PlanID: "free", SubscriptionStatus: "none"}})
	WithRoomEjector(store)(host)
	db := database.NewDB(pool)
	WithEntitlementEngine(entitlement.NewEngine(db, entitlement.WithCatalogSource(billing.NewCatalogStore(db))))(host)

	act := func(guest, action string) int {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/interviews/sessions/sess-1/participants/"+guest+"/"+action, nil)
		req.SetPathValue("id", "sess-1")
		req.SetPathValue("profileId", guest)
		if action == "approve" {
			host.handleApproveParticipant(rec, req)
		} else {
			host.handleKickParticipant(rec, req)
		}
		return rec.Code
	}
	for _, step := range []struct {
		guest, action string
		want          int
	}{
		{"guest-1", "approve", http.StatusOK},
		{"guest-2", "approve", http.StatusPaymentRequired},
		{"guest-1", "approve", http.StatusOK},
		{"guest-1", "kick", http.StatusOK},
		{"guest-2", "approve", http.StatusOK},
		{"guest-3", "approve", http.StatusPaymentRequired},
	} {
		if got := act(step.guest, step.action); got != step.want {
			t.Fatalf("%s %s = %d, want %d", step.action, step.guest, got, step.want)
		}
	}
}
