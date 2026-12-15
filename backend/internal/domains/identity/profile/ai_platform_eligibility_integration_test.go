package profile

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The platform key goes only where Profile.HasStaffEntitlements says staff,
// including the loader's clamp: an admin role on a non-staff address is a
// member. (An owner role off the platform email is refused by the schema.)
func TestIsAIPlatformEligibleMatchesStaffEntitlements(t *testing.T) {
	ctx, pool := integrationPool(t)
	cases := []struct {
		id        string
		domain    string
		adminRole any
		isAdmin   bool
		want      bool
	}{
		{"30000000-0000-4000-8000-000000000401", "linearbits.com", "admin", false, true},
		{"30000000-0000-4000-8000-000000000402", "linearbits.com", nil, true, true},
		{"30000000-0000-4000-8000-000000000403", "linearbits.com", "support", false, false},
		{"30000000-0000-4000-8000-000000000404", "linearbits.com", "editor", false, false},
		{"30000000-0000-4000-8000-000000000405", "linearbits.com", nil, false, false},
		{"30000000-0000-4000-8000-000000000406", "linearbits.com", "support", true, true},
		{"30000000-0000-4000-8000-000000000407", "example.test", "admin", false, false},
		{"30000000-0000-4000-8000-000000000408", "example.test", nil, true, false},
	}
	cleanup := func() {
		for _, tc := range cases {
			_, _ = pool.Exec(ctx, `delete from public.profiles where id = $1`, tc.id)
		}
	}
	cleanup()
	t.Cleanup(cleanup)
	repo := NewRepository(database.NewDB(pool), testPrivacyPlan(t))
	for _, tc := range cases {
		if _, err := pool.Exec(ctx, `
			insert into public.profiles (id, email, display_name, is_anonymous, admin_role, is_admin)
			values ($1::uuid, 'eligibility-' || right($1::text, 3) || '@' || $4::text, 'Eligibility', false, $2, $3)
		`, tc.id, tc.adminRole, tc.isAdmin, tc.domain); err != nil {
			t.Fatal(err)
		}
		got, err := repo.IsAIPlatformEligible(ctx, tc.id)
		if err != nil || got != tc.want {
			t.Fatalf("%s role=%v is_admin=%v: eligible=%v want=%v err=%v", tc.domain, tc.adminRole, tc.isAdmin, got, tc.want, err)
		}
	}
	if got, err := repo.IsAIPlatformEligible(ctx, "30000000-0000-4000-8000-0000000004ff"); err != nil || got {
		t.Fatalf("missing profile: eligible=%v err=%v", got, err)
	}
}
