package admin

import (
	"errors"
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// An operator's reach over an account follows the admin tiers: a tier may act on
// its own and below, never above. Before this, a legacy support operator (or any
// admin ticked to users:manage) could suspend or sign out the owner, so a lower
// tier could take a higher one offline.

func operator(role string) *identitykit.Profile { return &identitykit.Profile{AdminRole: role} }

func targetWithRole(role string) accountTarget {
	return accountTarget{Status: "active", AdminRole: role, IsAdmin: role == identitykit.RoleOwner || role == identitykit.RoleAdmin}
}

func TestStatusChangeRefusesATargetThatOutranksTheOperator(t *testing.T) {
	// none < support = editor < admin < owner
	const none = ""
	cases := []struct {
		actor, target string
		refused       bool
	}{
		{identitykit.RoleSupport, identitykit.RoleOwner, true},
		{identitykit.RoleSupport, identitykit.RoleAdmin, true},
		{identitykit.RoleSupport, identitykit.RoleSupport, false},
		{identitykit.RoleSupport, identitykit.RoleEditor, false},
		{identitykit.RoleSupport, none, false},
		{identitykit.RoleAdmin, identitykit.RoleOwner, true},
		{identitykit.RoleAdmin, identitykit.RoleAdmin, false},
		{identitykit.RoleAdmin, identitykit.RoleSupport, false},
		{identitykit.RoleAdmin, none, false},
		{identitykit.RoleOwner, identitykit.RoleOwner, false},
		{identitykit.RoleOwner, identitykit.RoleAdmin, false},
		{identitykit.RoleOwner, none, false},
	}
	for _, next := range []string{"suspended", "active"} {
		for _, tc := range cases {
			target := targetWithRole(tc.target)
			// The opposite status, so the change is not refused as a no-op.
			target.Status = map[string]string{"suspended": "active", "active": "suspended"}[next]
			refusal, err := accountChangeRefusal(operator(tc.actor), target, next, func() (int, error) { return 5, nil })
			if err != nil {
				t.Fatalf("%s -> %s: %v", tc.actor, tc.target, err)
			}
			if tc.refused {
				if refusal == nil || refusal.Status != http.StatusForbidden {
					t.Errorf("%s %s %s: refusal = %+v, want 403", tc.actor, next, tc.target, refusal)
				}
			} else if refusal != nil {
				t.Errorf("%s %s %s: refused (%+v), want allowed", tc.actor, next, tc.target, refusal)
			}
		}
	}
}

func TestStatusChangeRanksTheLegacyAdminFlagAsScopedAdmin(t *testing.T) {
	legacyAdmin := &identitykit.Profile{IsAdmin: true}
	target := accountTarget{Status: "active", IsAdmin: true}
	if refusal, _ := accountChangeRefusal(operator(identitykit.RoleSupport), target, "suspended",
		func() (int, error) { return 5, nil }); refusal == nil || refusal.Status != http.StatusForbidden {
		t.Fatalf("support suspending a legacy admin: %+v, want 403", refusal)
	}
	if refusal, _ := accountChangeRefusal(legacyAdmin, targetWithRole(identitykit.RoleOwner), "suspended",
		func() (int, error) { return 5, nil }); refusal == nil || refusal.Status != http.StatusForbidden {
		t.Fatalf("a legacy admin suspending the owner: %+v, want 403", refusal)
	}
}

func TestStatusChangeKeepsTheLastAdminAndStateRules(t *testing.T) {
	count := func(n int) func() (int, error) { return func() (int, error) { return n, nil } }
	active := targetWithRole(identitykit.RoleAdmin)

	if refusal, _ := accountChangeRefusal(operator(identitykit.RoleOwner), active, "suspended", count(1)); refusal == nil ||
		refusal.Status != http.StatusConflict || refusal.Message != "cannot suspend the last active full admin" {
		t.Errorf("the last full admin: %+v, want the 409 last-admin refusal", refusal)
	}
	if refusal, _ := accountChangeRefusal(operator(identitykit.RoleOwner), active, "suspended", count(2)); refusal != nil {
		t.Errorf("one of two admins: %+v, want allowed", refusal)
	}

	// Reactivating never removes an admin, and a non-admin is never counted.
	suspended := active
	suspended.Status = "suspended"
	notCounted := func() (int, error) { t.Error("the admin count was read when it could not matter"); return 0, nil }
	if refusal, _ := accountChangeRefusal(operator(identitykit.RoleOwner), suspended, "active", notCounted); refusal != nil {
		t.Errorf("reactivating: %+v, want allowed", refusal)
	}
	if refusal, _ := accountChangeRefusal(operator(identitykit.RoleAdmin), accountTarget{Status: "active"}, "suspended", notCounted); refusal != nil {
		t.Errorf("suspending an ordinary user: %+v, want allowed", refusal)
	}

	if refusal, _ := accountChangeRefusal(operator(identitykit.RoleOwner), accountTarget{Status: "active", IsAnonymous: true}, "suspended", notCounted); refusal == nil ||
		refusal.Status != http.StatusConflict {
		t.Errorf("anonymous target: %+v, want 409", refusal)
	}
	if refusal, _ := accountChangeRefusal(operator(identitykit.RoleOwner), accountTarget{Status: "suspended"}, "suspended", notCounted); refusal == nil ||
		refusal.Message != "account is already suspended" {
		t.Errorf("already suspended: %+v", refusal)
	}

	boom := errors.New("count failed")
	if _, err := accountChangeRefusal(operator(identitykit.RoleOwner), active, "suspended",
		func() (int, error) { return 0, boom }); !errors.Is(err, boom) {
		t.Errorf("count error = %v, want it passed up", err)
	}
}

// A refusal on rank is the same answer whatever the account's state, so the
// reply does not tell a lower tier whether an owner is currently suspended.
func TestStatusChangeRefusesOnRankBeforeState(t *testing.T) {
	owner := targetWithRole(identitykit.RoleOwner)
	owner.Status = "suspended"
	refusal, _ := accountChangeRefusal(operator(identitykit.RoleSupport), owner, "suspended", func() (int, error) { return 5, nil })
	if refusal == nil || refusal.Status != http.StatusForbidden {
		t.Fatalf("refusal = %+v, want 403 rather than \"already suspended\"", refusal)
	}
}
