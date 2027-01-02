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
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mail"
)

type compCountingMail struct{ granted, invited int }

func (*compCountingMail) Available() bool     { return true }
func (*compCountingMail) Config() mail.Config { return mail.Config{} }
func (*compCountingMail) AppBaseURL() string  { return "https://learn.example.com" }
func (m *compCountingMail) SendCompInvitation(context.Context, string, mail.CompInvitationData) error {
	m.invited++
	return nil
}
func (m *compCountingMail) SendCompGranted(context.Context, string, mail.CompGrantedData) error {
	m.granted++
	return nil
}

// A lost response followed by a second confirm must be one gift: one period,
// one ledger row, one email. A new key is a new gift and still stacks.
func TestCompGrantIsIdempotentOnTheSuppliedKey(t *testing.T) {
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

	const ownerID = "52000000-0000-4000-8000-000000000269"
	const targetID = "52000000-0000-4000-8000-000000000270"
	const targetEmail = "comp-idem-target-269@example.com"
	const inviteEmail = "comp-idem-invite-269@example.com"
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from platform.comp_invitations where email in ($1, $2)`, targetEmail, inviteEmail)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1 or record_id = $2`, ownerID, targetID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1, $2)`, ownerID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, ownerID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, ownerID, targetID)
	}
	clean()
	defer clean()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values
  ($1, $4, 'Comp Owner', false, now()),
  ($2, $3, 'Comp Target', false, now())`,
		ownerID, targetID, targetEmail, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none'), ($2, 'free', 'none')`, ownerID, targetID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	mailer := &compCountingMail{}
	mux := http.NewServeMux()
	h := admin.NewHandler(db, profile.NewRepository(db, nil, app.ProfileAccountOptions(db)...), app.NewBillingRepository(db), nil,
		billingOverrideAuth{actor: &identitykit.Profile{
			ID: ownerID, Email: ownerEmail, IsAdmin: true, AdminRole: "owner",
		}}, admin.WithMailStatus(mailer), app.AdminOwnership(db))
	h.Register(mux)
	post := func(key, body string) (int, map[string]any) {
		req := httptest.NewRequest(http.MethodPost, "/api/admin/comps", strings.NewReader(body))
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
	ledger := func(email string) (rows int) {
		if err := pool.QueryRow(ctx, `select count(*) from platform.comp_invitations where email = $1`, email).Scan(&rows); err != nil {
			t.Fatal(err)
		}
		return rows
	}
	periodEnd := func() (end time.Time) {
		if err := pool.QueryRow(ctx, `select current_period_end from billing.accounts where user_id = $1`, targetID).Scan(&end); err != nil {
			t.Fatal(err)
		}
		return end
	}

	grant := `{"email":"` + targetEmail + `","duration":"month"}`
	code, first := post("dialog-1", grant)
	if code != http.StatusOK || first["applied"] != true {
		t.Fatalf("first grant = %d %v", code, first)
	}
	firstEnd := periodEnd()
	code, retry := post("dialog-1", grant)
	if code != http.StatusOK || retry["id"] != first["id"] || retry["replayed"] != true ||
		retry["granted_until"] != first["granted_until"] {
		t.Fatalf("retry = %d %v, want the first result %v", code, retry, first)
	}
	if got := periodEnd(); !got.Equal(firstEnd) {
		t.Errorf("retry moved the period end from %v to %v", firstEnd, got)
	}
	if rows := ledger(targetEmail); rows != 1 {
		t.Errorf("ledger rows after retry = %d, want 1", rows)
	}
	if mailer.granted != 1 {
		t.Errorf("granted emails after retry = %d, want 1", mailer.granted)
	}

	// The same key cannot be pointed at different terms.
	if code, out := post("dialog-1", `{"email":"`+targetEmail+`","duration":"year"}`); code != http.StatusConflict {
		t.Errorf("key reused for a different gift = %d %v, want 409", code, out)
	}

	// A new dialog is a new gift: it stacks, as gifts are documented to.
	if code, out := post("dialog-2", grant); code != http.StatusOK || out["id"] == first["id"] {
		t.Fatalf("second gift = %d %v", code, out)
	}
	if got := periodEnd(); !got.After(firstEnd.AddDate(0, 0, 27)) {
		t.Errorf("second gift did not extend the period: %v -> %v", firstEnd, got)
	}
	if rows := ledger(targetEmail); rows != 2 || mailer.granted != 2 {
		t.Errorf("after a second gift: rows=%d emails=%d, want 2 and 2", rows, mailer.granted)
	}

	// The invitation half answers a retry the same way: one link, one email.
	invite := `{"email":"` + inviteEmail + `","duration":"week"}`
	code, sent := post("dialog-3", invite)
	if code != http.StatusOK || sent["applied"] != false {
		t.Fatalf("invitation = %d %v", code, sent)
	}
	code, resent := post("dialog-3", invite)
	if code != http.StatusOK || resent["id"] != sent["id"] || resent["status"] != "pending" {
		t.Fatalf("invitation retry = %d %v, want %v", code, resent, sent)
	}
	if rows := ledger(inviteEmail); rows != 1 || mailer.invited != 1 {
		t.Errorf("invitation retry: rows=%d emails=%d, want 1 and 1", rows, mailer.invited)
	}

	code, replacement := post("dialog-4", invite)
	if code != http.StatusOK || replacement["id"] == sent["id"] || replacement["status"] != "pending" {
		t.Fatalf("replacement = %d %v, want a new pending invitation", code, replacement)
	}
	code, retry = post("dialog-4", invite)
	if code != http.StatusOK || retry["id"] != replacement["id"] || retry["replayed"] != true || mailer.invited != 2 {
		t.Fatalf("replacement retry = %d %v, emails=%d, want one replacement", code, retry, mailer.invited)
	}
	var oldRevoked, newPending int
	if err := pool.QueryRow(ctx, `
select count(*) filter (where id = $2 and revoked_at is not null),
       count(*) filter (where id = $3 and revoked_at is null and redeemed_at is null)
from platform.comp_invitations where email = $1`, inviteEmail, sent["id"], replacement["id"]).Scan(&oldRevoked, &newPending); err != nil {
		t.Fatal(err)
	}
	if oldRevoked != 1 || newPending != 1 || ledger(inviteEmail) != 2 {
		t.Fatalf("replacement ledger: old revoked=%d new pending=%d, want 1 each", oldRevoked, newPending)
	}
}
