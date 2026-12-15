//go:build integration

package entitlement

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Postgres text refuses NUL in a grant or revocation reason.
func TestAdminGrantReasonsDropNULAgainstPostgres(t *testing.T) {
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
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('admin grant text test', false)
returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, profileID)
	})

	engine := NewEngine(database.NewDB(pool))
	amount := 3
	grant, err := engine.AdminCreateGrantWithAudit(ctx, AdminCreateGrantParams{
		ProfileID: profileID, ActorProfileID: profileID, EntitlementKey: entitlementkit.MeterAIRequests,
		MeterAmount: &amount, Reason: "goodwill\x00 credit", OperationRef: "nul-reason:" + profileID,
	}, nil)
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if strings.ContainsRune(grant.Reason, 0) {
		t.Fatalf("reason kept a NUL: %q", grant.Reason)
	}
	revoked, err := engine.AdminRevokeGrant(ctx, grant.ID, profileID, "entered\x00 twice", nil)
	if err != nil {
		t.Fatalf("revoke: %v", err)
	}
	if revoked.RevocationReason != "entered twice" {
		t.Fatalf("revocation reason = %q", revoked.RevocationReason)
	}
}
