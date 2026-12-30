//go:build integration

package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type xpTestAuth struct{ actor *identitykit.Profile }

func (a xpTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.actor, 0, ""
}

func (xpTestAuth) StartImpersonation(context.Context, string) error { return nil }

// A retried XP adjustment carrying one Idempotency-Key applies once, and an
// operator cannot adjust an account that holds a higher admin tier.
func TestAdjustXPIsIdempotentAndTierChecked(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	// Closed by t.Cleanup, not defer, so the row cleanup below still has a pool.
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const (
		supportID = "10000000-0000-4000-8000-000000000278"
		ownerID   = "20000000-0000-4000-8000-000000000278"
		learnerID = "30000000-0000-4000-8000-000000000278"
	)
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id in ($1, $2)`, supportID, ownerID)
		_, _ = pool.Exec(ctx, `delete from learn.learner_profiles where user_id in ($1, $2, $3)`, supportID, ownerID, learnerID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2, $3)`, supportID, ownerID, learnerID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2, $3)`, supportID, ownerID, learnerID)
	}
	cleanup()
	t.Cleanup(cleanup)
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values
  ($1, 'xp-support-278@example.com', 'XP Support', false, now()),
  ($2, $4, 'XP Owner', false, now()),
  ($3, 'xp-learner-278@example.com', 'XP Learner', false, now())`,
		supportID, ownerID, learnerID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, 'support'), ($2, 'owner')`,
		supportID, ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.learner_profiles (user_id, xp) values ($1, 0), ($2, 50), ($3, 10)`,
		supportID, ownerID, learnerID); err != nil {
		t.Fatal(err)
	}

	support := &identitykit.Profile{
		ID: supportID, Email: "xp-support-278@example.com", AdminRole: "support", AccountStatus: "active",
	}
	mux := http.NewServeMux()
	NewHandler(database.NewDB(pool), profile.NewRepository(database.NewDB(pool), nil), nil, nil,
		xpTestAuth{actor: support}, TestOwnership(database.NewDB(pool))).Register(mux)
	post := func(target, key, body string) (int, map[string]any) {
		req := httptest.NewRequest(http.MethodPost, "/api/admin/users/"+target+"/xp", strings.NewReader(body))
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
	state := func(id string) (xp, audits int) {
		if err := pool.QueryRow(ctx, `
select (select xp from learn.learner_profiles where user_id = $1::uuid),
       (select count(*) from platform.audit_logs where record_id = $1::text and action = 'xp_adjust')`,
			id).Scan(&xp, &audits); err != nil {
			t.Fatal(err)
		}
		return xp, audits
	}

	code, first := post(learnerID, "xp-dialog-1", `{"delta":25}`)
	if code != http.StatusOK || first["xp"] != float64(35) || first["replayed"] != false {
		t.Fatalf("first adjustment = %d %v", code, first)
	}
	code, retry := post(learnerID, "xp-dialog-1", `{"delta":25}`)
	if code != http.StatusOK || retry["xp"] != float64(35) || retry["replayed"] != true {
		t.Fatalf("retry = %d %v, want the first result", code, retry)
	}
	if xp, audits := state(learnerID); xp != 35 || audits != 1 {
		t.Fatalf("after retry xp=%d audits=%d, want 35 and 1", xp, audits)
	}
	if code, out := post(learnerID, "xp-dialog-1", `{"delta":-5}`); code != http.StatusConflict {
		t.Fatalf("key reused for a different delta = %d %v, want 409", code, out)
	}
	if code, out := post(learnerID, "xp-dialog-2", `{"delta":25}`); code != http.StatusOK || out["xp"] != float64(60) {
		t.Fatalf("new key = %d %v, want a second adjustment", code, out)
	}
	if code, out := post(learnerID, "", `{"delta":1}`); code != http.StatusOK || out["xp"] != float64(61) {
		t.Fatalf("keyless adjustment = %d %v", code, out)
	}

	// Support may adjust learners, never an account above its own tier.
	if code, out := post(ownerID, "xp-dialog-3", `{"delta":-50}`); code != http.StatusForbidden {
		t.Fatalf("support adjusting the owner = %d %v, want 403", code, out)
	}
	if xp, audits := state(ownerID); xp != 50 || audits != 0 {
		t.Fatalf("refused adjustment changed owner xp=%d audits=%d", xp, audits)
	}
}
