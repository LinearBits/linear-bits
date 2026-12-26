package migrate

import (
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/shared/config"
)

// ApprovedThroughEnv names the highest migration an operator has taken a
// restore point for. Production refuses to apply anything past it.
const ApprovedThroughEnv = "MIGRATIONS_APPROVED_THROUGH"

// ErrNotApproved is returned, before any migration is applied, when a
// production run finds pending migrations the operator has not approved.
var ErrNotApproved = errors.New("pending migrations are not approved")

// Approval is the per-release consent to change a production schema.
//
// The pre-deploy snapshot lives in the deploy scripts, but a GitHub push builds
// and boots the backend without running them, and boot is where migrations are
// applied. This is the half of that gate the server can enforce on its own: a
// release whose migrations go past the approved one fails startup, the Railway
// health check never passes, and the previous deployment keeps serving.
type Approval struct {
	// Required is false outside production, where migrations apply unprompted.
	Required bool
	// Through is a migration number ("264") or a migration name
	// ("264_memory_room_asset_inventory", with or without ".sql").
	Through string
}

// ApprovalFromEnv reads the approval the running environment carries.
func ApprovalFromEnv() Approval {
	return ApprovalFrom(config.Get)
}

// ApprovalFrom reads the approval from get, which is os.Getenv for a process.
//
// It is required only for an environment that names itself production
// (config.Environment.NamedProduction). config.IsProduction is deliberately
// not used: it is also true on the Railway development environment
// (RAILWAY_ENVIRONMENT_ID is set there), which has no restore-point
// requirement and must keep migrating on a plain push. A single-unit container
// off Railway that sets no approval migrates unprompted too (self-hosted
// Compose); setting one opts it in.
func ApprovalFrom(get config.Lookup) Approval {
	through := get(ApprovedThroughEnv)
	env := config.Classify(get)
	required := env.NamedProduction
	if env.SingleUnit && !env.Railway && strings.TrimSpace(through) == "" {
		required = false
	}
	return Approval{Required: required, Through: through}
}

func normalizeApproval(raw string) string {
	through := strings.TrimSpace(raw)
	through = strings.TrimPrefix(through, "migrations/")
	return strings.TrimSuffix(through, ".sql")
}

// Number is the numeric prefix of a migration version (within its module if modular).
func Number(version string) (int, bool) {
	_, file := cutModule(version)
	digits := file
	if i := strings.IndexByte(file, '_'); i >= 0 {
		digits = file[:i]
	}
	if digits == "" {
		return 0, false
	}
	for _, r := range digits {
		if r < '0' || r > '9' {
			return 0, false
		}
	}
	n, err := strconv.Atoi(digits)
	if err != nil {
		return 0, false
	}
	return n, true
}

// check decides whether the pending migrations may be applied. pending and
// versions are in apply order; nothing pending needs no approval at all, so an
// ordinary release never has to touch the variable.
func (a Approval) check(pending, versions []string) error {
	if !a.Required || len(pending) == 0 {
		return nil
	}
	through := normalizeApproval(a.Through)
	if through == "" {
		return a.refusal(pending, "is not set")
	}

	var unapproved []string
	tokens := strings.Split(through, ",")
	pos := make(map[string]int, len(versions))
	for i, version := range versions {
		pos[version] = i
	}
	pendingModules := make(map[string]struct{}, 2)
	for _, version := range pending {
		mod, _ := cutModule(version)
		pendingModules[mod] = struct{}{}
	}
	modNumeric := make(map[string]int)
	modExact := make(map[string]int)
	hasLegacyNumeric := false
	legacyNumeric := 0
	globalExactIdx := -1
	seenToken := false
	for _, rawTok := range tokens {
		tok := normalizeApproval(rawTok)
		if tok == "" {
			continue
		}
		seenToken = true
		tokMod, tokFile := cutModule(tok)
		if tokMod != "" {
			if approved, numeric := Number(tok); numeric && !strings.Contains(tokFile, "_") {
				if prev, ok := modNumeric[tokMod]; !ok || approved > prev {
					modNumeric[tokMod] = approved
				}
			} else {
				idx, ok := pos[tok]
				if !ok {
					// A typo must not approve by accident of sort order.
					return a.refusal(pending, fmt.Sprintf("is %q, which is not a migration in this release", through))
				}
				if prev, exists := modExact[tokMod]; !exists || idx > prev {
					modExact[tokMod] = idx
				}
			}
		} else if approved, numeric := Number(tok); numeric && !strings.Contains(tok, "_") {
			// Flat numeric approvals apply only when every pending migration is
			// unmodular or resides in a single module; they never silently
			// authorize pending migrations across multiple schema modules.
			hasLegacyNumeric = true
			if approved > legacyNumeric {
				legacyNumeric = approved
			}
		} else {
			idx, ok := pos[tok]
			if !ok {
				// A typo must not approve by accident of sort order.
				return a.refusal(pending, fmt.Sprintf("is %q, which is not a migration in this release", through))
			}
			if idx > globalExactIdx {
				globalExactIdx = idx
			}
		}
	}
	if !seenToken {
		return a.refusal(pending, "is not set")
	}

	for _, version := range pending {
		mod, _ := cutModule(version)
		approved := false
		if mod != "" {
			if lim, ok := modNumeric[mod]; ok {
				if n, nOK := Number(version); nOK && n <= lim {
					approved = true
				}
			}
			if limIdx, ok := modExact[mod]; ok {
				if p, pOK := pos[version]; pOK && p <= limIdx {
					approved = true
				}
			}
		}
		if !approved && hasLegacyNumeric && len(pendingModules) == 1 {
			if n, nOK := Number(version); nOK && n <= legacyNumeric {
				approved = true
			}
		}
		if !approved && globalExactIdx >= 0 {
			if p, pOK := pos[version]; pOK && p <= globalExactIdx {
				approved = true
			}
		}
		if !approved {
			unapproved = append(unapproved, version)
		}
	}
	if len(unapproved) == 0 {
		return nil
	}
	return a.refusal(unapproved, fmt.Sprintf("is %q", through))
}

func suggestedApproval(unapproved []string) string {
	if len(unapproved) == 0 {
		return ""
	}
	var order []string
	latest := make(map[string]string, len(unapproved))
	modular := false
	for _, version := range unapproved {
		mod, _ := cutModule(version)
		if mod != "" {
			modular = true
		}
		if _, seen := latest[mod]; !seen {
			order = append(order, mod)
		}
		latest[mod] = version
	}
	if !modular || len(order) < 2 {
		return unapproved[len(unapproved)-1]
	}
	out := make([]string, 0, len(order))
	for _, mod := range order {
		out = append(out, latest[mod])
	}
	return strings.Join(out, ",")
}

func (a Approval) refusal(unapproved []string, state string) error {
	last := unapproved[len(unapproved)-1]
	suggested := suggestedApproval(unapproved)
	return fmt.Errorf(
		"%w: %d migration(s) from %s through %s would change this production database, but %s %s. "+
			"Nothing was applied. Take a restore point (docs/DATABASE.md, \"Production migration approval\"), "+
			"then set %s=%s on this service and redeploy",
		ErrNotApproved, len(unapproved), unapproved[0], last,
		ApprovedThroughEnv, state, ApprovedThroughEnv, suggested,
	)
}
