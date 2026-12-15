package feedback

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The roster's privilege rule is expressed in Go rather than as a WHERE clause
// precisely so it can be checked against CanManageFeedback here, instead of
// drifting from it in a copy of the RBAC rules nothing can test.
func TestAssigneeForFollowsTheFeedbackGate(t *testing.T) {
	cases := []struct {
		name      string
		candidate identitykit.Profile
		want      bool
		role      string
	}{
		{
			name:      "owner holds every module",
			candidate: identitykit.Profile{ID: "1", AdminRole: identitykit.RoleOwner},
			want:      true,
			role:      identitykit.RoleOwner,
		},
		{
			name: "granted admin",
			candidate: identitykit.Profile{
				ID:           "2",
				AdminRole:    identitykit.RoleAdmin,
				AdminModules: map[string]string{identitykit.ModuleFeedback: identitykit.GrantView},
			},
			want: true,
			role: identitykit.RoleAdmin,
		},
		{
			// The case a SQL predicate would have got wrong: the role says admin,
			// the grid says no.
			name: "admin without the feedback grant",
			candidate: identitykit.Profile{
				ID:           "3",
				AdminRole:    identitykit.RoleAdmin,
				AdminModules: map[string]string{identitykit.ModuleContent: identitykit.GrantManage},
			},
			want: false,
		},
		{
			name:      "support triages feedback",
			candidate: identitykit.Profile{ID: "4", AdminRole: identitykit.RoleSupport},
			want:      true,
			role:      identitykit.RoleSupport,
		},
		{
			name:      "editor never sees the inbox",
			candidate: identitykit.Profile{ID: "5", AdminRole: identitykit.RoleEditor},
			want:      false,
		},
		{
			name:      "no admin role at all",
			candidate: identitykit.Profile{ID: "6"},
			want:      false,
		},
		{
			// A bare legacy flag is a grant-limited admin since migration 335.
			name:      "legacy is_admin without a feedback grant",
			candidate: identitykit.Profile{ID: "7", IsAdmin: true},
			want:      false,
		},
		{
			name: "legacy is_admin with a feedback grant",
			candidate: identitykit.Profile{
				ID: "8", IsAdmin: true,
				AdminModules: map[string]string{identitykit.ModuleFeedback: identitykit.GrantView},
			},
			want: true,
			role: identitykit.RoleAdmin,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := assigneeFor(&tc.candidate)
			if ok != tc.want {
				t.Fatalf("eligible=%v want %v", ok, tc.want)
			}
			if ok && got.Role != tc.role {
				t.Fatalf("role=%q want %q", got.Role, tc.role)
			}
			if ok && got.ID != tc.candidate.ID {
				t.Fatalf("id=%q want %q", got.ID, tc.candidate.ID)
			}
		})
	}
}

// A picker sorted on the address while rendering the name looks shuffled.
func TestSortAssigneesOrdersByRoleThenRenderedLabel(t *testing.T) {
	rows := []Assignee{
		{ID: "1", Email: "zoe@example.com", Role: identitykit.RoleSupport},
		{ID: "2", Name: "Ada", Email: "zzz@example.com", Role: identitykit.RoleAdmin},
		{ID: "3", Name: "Robin", Email: "aaa@example.com", Role: identitykit.RoleAdmin},
		{ID: "4", Name: "Priya", Role: identitykit.RoleOwner},
		{ID: "5", Name: "ada", Email: "b@example.com", Role: identitykit.RoleAdmin},
	}
	sortAssignees(rows)

	got := make([]string, 0, len(rows))
	for _, row := range rows {
		got = append(got, row.ID)
	}
	// Owner first, then the admins by name (case-insensitively, and stable
	// between the two Adas), then support — which sorts on the address because
	// that row has no name to render.
	want := []string{"4", "2", "5", "3", "1"}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("order=%v want %v", got, want)
		}
	}
}

func TestAssigneeLabelFallsBackToTheAddress(t *testing.T) {
	if got := assigneeLabel(Assignee{Name: "  ", Email: "ops@example.com"}); got != "ops@example.com" {
		t.Fatalf("label=%q — a whitespace-only name is not a name", got)
	}
	if got := assigneeLabel(Assignee{Name: "Ops", Email: "ops@example.com"}); got != "Ops" {
		t.Fatalf("label=%q want the name", got)
	}
}
