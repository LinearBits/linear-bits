package feedback

import (
	"context"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The operator roster behind the triage console's assignee picker.
//
// The privilege test is the Go predicate, not SQL. Encoding "owner, or an admin
// whose grid has feedback ticked, or legacy support" as a WHERE clause would
// put a second copy of the RBAC rules somewhere that cannot be unit tested
// against CanManageFeedback and would silently drift from it the first time the
// grant model changes.

// Assignees returns the operators who may own a feedback report, ordered so a
// picker reads sensibly: by role, then by the label it will render.
func (r *Repository) Assignees(ctx context.Context) ([]Assignee, error) {
	if r.profiles == nil {
		return []Assignee{}, nil
	}
	candidates, err := r.profiles.ListAdminCandidates(ctx, 500)
	if err != nil {
		return nil, err
	}
	out := make([]Assignee, 0, 8)
	for i := range candidates {
		if row, ok := assigneeFor(&candidates[i]); ok {
			out = append(out, row)
		}
	}
	sortAssignees(out)
	return out, nil
}

// assigneeFor answers whether one candidate may hold a ticket, and what the
// picker should call them. Split out from the row loop so the privilege rule is
// unit-testable without a Postgres — the whole reason it is expressed in Go
// rather than as a WHERE clause.
func assigneeFor(candidate *identitykit.Profile) (Assignee, bool) {
	// The same call the request gate makes. An editor — who holds an admin role
	// and no feedback access — is filtered out here rather than being offered as
	// an assignee who would never see the ticket.
	if !candidate.CanManageFeedback() {
		return Assignee{}, false
	}
	return Assignee{
		ID:    candidate.ID,
		Name:  candidate.DisplayName,
		Email: candidate.Email,
		Role:  candidate.ResolvedAdminRole(),
	}, true
}

// sortAssignees orders the roster the way a picker reads: by role, then by the
// label that will actually be rendered.
func sortAssignees(rows []Assignee) {
	sort.SliceStable(rows, func(a, b int) bool {
		ra, rb := assigneeRoleRank(rows[a].Role), assigneeRoleRank(rows[b].Role)
		if ra != rb {
			return ra < rb
		}
		return strings.ToLower(assigneeLabel(rows[a])) < strings.ToLower(assigneeLabel(rows[b]))
	})
}

func assigneeRoleRank(role string) int {
	switch role {
	case identitykit.RoleOwner:
		return 0
	case identitykit.RoleAdmin:
		return 1
	case identitykit.RoleSupport:
		return 2
	default:
		return 3
	}
}

// assigneeLabel is what the picker shows, and therefore what it must sort on —
// sorting on the address while rendering the name produces a list that looks
// shuffled.
func assigneeLabel(a Assignee) string {
	if name := strings.TrimSpace(a.Name); name != "" {
		return name
	}
	return a.Email
}

// assigneeStore is an optional capability, matching the auditRecorder seam in
// admin.go. Handler tests drive a Store double that has no roster, and a
// missing one answers "no operators to pick from" rather than failing the page.
type assigneeStore interface {
	Assignees(ctx context.Context) ([]Assignee, error)
}
