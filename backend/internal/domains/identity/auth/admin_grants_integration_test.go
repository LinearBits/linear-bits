//go:build integration

package auth

import (
	"context"
	"database/sql"
	"os"
	"testing"

	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const grantProbeID = "7f000000-0000-4000-8000-0000000000a1"

// The console decides what to render from the profile the API hands it, so a
// grant that never leaves the database is the same as no grant at all: the
// operator signs in, is told they are an admin, and sees an empty console.
// hydrateAccountFlags is what puts the column on the wire, and it is reached
// from the response paths (profileAndEpoch, handleMe, issueSessionWithProfile)
// that each load the profile through sqlc, which does not carry the column.
func TestHydrateAccountFlagsPutsGrantsAndVerificationOnTheProfile(t *testing.T) {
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

	if _, err := db.ExecContext(ctx, `
insert into identity.users (id, display_name, avatar_seed, email, is_anonymous)
values ($1::uuid, 'Grant Probe', 'probe', 'grant-probe@linearbits.com', false)
on conflict (id) do nothing`,
		grantProbeID); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, `
insert into identity.user_roles (user_id, role, granted_modules)
values ($1::uuid, 'admin', '{"content":"manage","flags":"view","nope":"manage","users":"wat"}'::jsonb)
on conflict (user_id) do update set role = excluded.role,
                                    granted_modules = excluded.granted_modules`,
		grantProbeID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = db.ExecContext(ctx, `delete from identity.users where id = $1::uuid`, grantProbeID)
	})

	handler := &Handler{sqlDB: db, profileAuth: testProfileAuth}

	staff := &identitykit.Profile{ID: grantProbeID, AdminRole: identitykit.RoleAdmin}
	handler.hydrateAccountFlags(ctx, staff)
	if got := staff.AdminModules[identitykit.ModuleContent]; got != identitykit.GrantManage {
		t.Fatalf("content grant = %q, want manage", got)
	}
	if got := staff.AdminModules[identitykit.ModuleFlags]; got != identitykit.GrantView {
		t.Fatalf("flags grant = %q, want view", got)
	}
	// Junk stored in the column must not become access: an unknown module id and
	// an unknown level are both dropped rather than trusted.
	if _, ok := staff.AdminModules["nope"]; ok {
		t.Fatal("an unknown module id survived normalization")
	}
	if _, ok := staff.AdminModules[identitykit.ModuleUsers]; ok {
		t.Fatal("an unknown grant level survived normalization")
	}
	if !staff.CanManageModule(identitykit.ModuleContent) || staff.CanManageModule(identitykit.ModuleFlags) {
		t.Fatal("hydrated grants did not drive the access predicates")
	}
	if staff.CanBrowseDatabase() {
		t.Fatal("an ungranted module must stay closed after hydration")
	}

	// A learner never pays for the lookup, and an absent map must not read as
	// anything other than "no console access".
	learner := &identitykit.Profile{ID: grantProbeID}
	handler.hydrateAccountFlags(ctx, learner)
	if learner.AdminModules != nil {
		t.Fatalf("hydrated a non-admin profile: %v", learner.AdminModules)
	}
}
