//go:build integration

package auth

import (
	"context"
	"database/sql"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

const activationProbeID = "7f000000-0000-4000-8000-0000000000a2"

func TestActivationRedeemsTokenWithMatchingProfile(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	db, err := sql.Open("pgx", url)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx := context.Background()
	const email = "activation-probe@linearbits.com"
	if _, err := db.ExecContext(ctx, `
insert into identity.users (id, display_name, avatar_seed, email, is_anonymous)
values ($1::uuid, 'Activation Probe', 'probe', $2, false)
on conflict (id) do update set email = excluded.email, email_verified_at = null`, activationProbeID, email); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = db.ExecContext(ctx, `delete from identity.users where id = $1::uuid`, activationProbeID)
	})
	if _, err := db.ExecContext(ctx, `delete from identity.email_activation_tokens where profile_id = $1::uuid`, activationProbeID); err != nil {
		t.Fatal(err)
	}
	handler := &Handler{sqlDB: db, profileAuth: testProfileAuth}
	activate := func(token string) int {
		req := httptest.NewRequest(http.MethodPost, "/api/auth/activate", strings.NewReader(`{"token":"`+token+`"}`))
		rec := httptest.NewRecorder()
		handler.handleActivateAccount(rec, req)
		return rec.Code
	}
	issue := func(token string) {
		if _, err := db.ExecContext(ctx, `
insert into identity.email_activation_tokens (profile_id, email, token_hash, expires_at)
values ($1::uuid, $2, $3, $4)`, activationProbeID, email, hashPasswordResetToken(token), time.Now().Add(time.Hour)); err != nil {
			t.Fatal(err)
		}
	}
	used := func(token string) bool {
		var value bool
		if err := db.QueryRowContext(ctx, `select used_at is not null from identity.email_activation_tokens where token_hash = $1`, hashPasswordResetToken(token)).Scan(&value); err != nil {
			t.Fatal(err)
		}
		return value
	}

	issue("activation-probe-valid")
	if code := activate("activation-probe-valid"); code != http.StatusOK || !used("activation-probe-valid") {
		t.Fatalf("matching token status=%d used=%v", code, used("activation-probe-valid"))
	}
	var verified bool
	if err := db.QueryRowContext(ctx, `select email_verified_at is not null from identity.users where id = $1::uuid`, activationProbeID).Scan(&verified); err != nil || !verified {
		t.Fatalf("matching token verified=%v err=%v", verified, err)
	}
	if code := activate("activation-probe-valid"); code != http.StatusBadRequest {
		t.Fatalf("replayed token status=%d, want 400", code)
	}

	issue("activation-probe-stale-email")
	if _, err := db.ExecContext(ctx, `update identity.users set email = 'changed@linearbits.com', email_verified_at = null where id = $1::uuid`, activationProbeID); err != nil {
		t.Fatal(err)
	}
	if code := activate("activation-probe-stale-email"); code != http.StatusBadRequest || used("activation-probe-stale-email") {
		t.Fatalf("stale email status=%d used=%v", code, used("activation-probe-stale-email"))
	}
	if _, err := db.ExecContext(ctx, `update identity.users set email = $2 where id = $1::uuid`, activationProbeID, email); err != nil {
		t.Fatal(err)
	}
	if code := activate("activation-probe-stale-email"); code != http.StatusOK || !used("activation-probe-stale-email") {
		t.Fatalf("retry after rollback status=%d used=%v", code, used("activation-probe-stale-email"))
	}
}
