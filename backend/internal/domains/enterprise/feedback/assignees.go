package feedback

import (
	"context"
	"encoding/json"
	"log/slog"
	"sort"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The operator roster behind the triage console's assignee picker.
//
// Ownership used to be a claim you could only make about yourself: the panel
// offered "Assign to me" and nothing else, because the only endpoint that
// listed staff — GET /api/admin/access — is platform-owner only, and gating a
// picker on that would have hidden it from exactly the support operators who
// do the triaging. This is the narrow read that question actually needs: the
// people who can hold a feedback ticket, and only their name, address and role.
//
// The privilege test is the Go predicate, not SQL. Encoding "owner, or an admin
// whose grid has feedback ticked, or legacy support" as a WHERE clause would
// put a second copy of the RBAC rules somewhere that cannot be unit tested
// against CanManageFeedback and would silently drift from it the first time the
// grant model changes — which it did, one migration ago.

// operatorCandidateQuery selects everyone who holds any admin role at all. The
// set is tiny (staff, not users) and the real filter runs in Go below.
const operatorCandidateQuery = `
select id::text, coalesce(email, ''), coalesce(display_name, ''),
       coalesce(admin_role, ''), coalesce(admin_modules, '{}'::jsonb), coalesce(is_admin, false)
from public.profiles
where (coalesce(admin_role, '') <> '' or is_admin = true)
  and is_anonymous = false
  and coalesce(account_status, 'active') = 'active'
limit 500`

// Assignees returns the operators who may own a feedback report, ordered so a
// picker reads sensibly: by role, then by the label it will render.
func (r *Repository) Assignees(ctx context.Context) ([]Assignee, error) {
	if r == nil || r.db == nil {
		return []Assignee{}, nil
	}
	rows, err := r.db.Pool().Query(ctx, operatorCandidateQuery)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]Assignee, 0, 8)
	for rows.Next() {
		var (
			candidate identitykit.Profile
			raw       []byte
		)
		if err := rows.Scan(
			&candidate.ID, &candidate.Email, &candidate.DisplayName,
			&candidate.AdminRole, &raw, &candidate.IsAdmin,
		); err != nil {
			return nil, err
		}
		// Decoded here rather than scanned straight into a map, matching
		// auth.hydrateAdminModules and the access grid. A hand-edited or legacy
		// blob whose values are not strings must cost that one profile its
		// grants — the same fail-closed reading those two take — instead of
		// failing the scan and taking the whole picker down with it.
		var parsed map[string]string
		if len(raw) > 0 {
			if err := json.Unmarshal(raw, &parsed); err != nil {
				slog.Error("feedback: admin module grants malformed",
					"profile", candidate.ID, "error", err)
				parsed = nil
			}
		}
		candidate.AdminModules = identitykit.NormalizeModuleGrants(parsed)
		if row, ok := assigneeFor(&candidate); ok {
			out = append(out, row)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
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
