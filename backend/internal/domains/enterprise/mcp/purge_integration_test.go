//go:build integration

package mcp

import (
	"context"
	"os"
	"slices"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPurgeDeletesOnlyExpiredGrants(t *testing.T) {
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
	var profileID string
	if err := pool.QueryRow(ctx, `insert into public.profiles (display_name) values ('MCP retention') returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id=$1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from public.mcp_oauth_clients where client_id='retention-client'`)
	})
	if _, err := pool.Exec(ctx, `insert into public.mcp_oauth_clients (client_id, client_name, redirect_uris)
values ('retention-client', 'Retention', array['https://a.example.test/cb']) on conflict do nothing`); err != nil {
		t.Fatal(err)
	}
	old, ahead := time.Now().Add(-400*24*time.Hour), time.Now().Add(24*time.Hour)
	for hash, expires := range map[string]time.Time{"code-old": old, "code-live": ahead} {
		if _, err := pool.Exec(ctx, `
insert into public.mcp_oauth_codes (code_hash, client_id, profile_id, redirect_uri, code_challenge, scope, expires_at)
values ($1, 'retention-client', $2::uuid, 'https://a.example.test/cb', '', 'learn:read', $3)`, hash, profileID, expires); err != nil {
			t.Fatal(err)
		}
	}
	for _, token := range []struct {
		hash          string
		access        time.Time
		refresh, gone *time.Time
	}{
		{"token-expired", old, &old, nil},
		{"token-revoked-unexpired", old, &ahead, &old},
		{"token-no-expiry", old, nil, nil},
		{"token-live", ahead, &ahead, nil},
	} {
		if _, err := pool.Exec(ctx, `
insert into public.mcp_oauth_tokens (client_id, profile_id, access_hash, refresh_hash, scope, access_expires_at, refresh_expires_at, revoked_at)
values ('retention-client', $1::uuid, $2, $2, 'learn:read', $3, $4, $5)`,
			profileID, token.hash, token.access, token.refresh, token.gone); err != nil {
			t.Fatal(err)
		}
	}

	db, cutoff := database.NewDB(pool), time.Now().Add(-30*24*time.Hour)
	if n, err := PurgeExpiredCodes(ctx, db, cutoff, 1000); err != nil || n < 1 {
		t.Fatalf("codes purged = %d, %v", n, err)
	}
	if n, err := PurgeExpiredTokens(ctx, db, cutoff, 1000); err != nil || n < 1 {
		t.Fatalf("tokens purged = %d, %v", n, err)
	}

	var left []string
	if err := pool.QueryRow(ctx, `select array_agg(h order by h) from (
 select code_hash as h from public.mcp_oauth_codes where profile_id=$1::uuid
 union all select access_hash from public.mcp_oauth_tokens where profile_id=$1::uuid) s`, profileID).Scan(&left); err != nil {
		t.Fatal(err)
	}
	want := []string{"code-live", "token-live", "token-no-expiry", "token-revoked-unexpired"}
	if !slices.Equal(left, want) {
		t.Fatalf("left = %v, want %v", left, want)
	}
}
