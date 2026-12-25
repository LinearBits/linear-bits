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
	if approved, numeric := Number(through); numeric && !strings.Contains(through, "_") {
		for _, version := range pending {
			if n, ok := Number(version); !ok || n > approved {
				unapproved = append(unapproved, version)
			}
		}
	} else {
		throughIdx := -1
		pos := make(map[string]int, len(versions))
		for i, version := range versions {
			pos[version] = i
			if version == through {
				throughIdx = i
			}
		}
		if throughIdx < 0 {
			// A typo must not approve by accident of sort order.
			return a.refusal(pending, fmt.Sprintf("is %q, which is not a migration in this release", through))
		}
		for _, version := range pending {
			if p, ok := pos[version]; !ok || p > throughIdx {
				unapproved = append(unapproved, version)
			}
		}
	}
	if len(unapproved) == 0 {
		return nil
	}
	return a.refusal(unapproved, fmt.Sprintf("is %q", through))
}

func (a Approval) refusal(unapproved []string, state string) error {
	last := unapproved[len(unapproved)-1]
	return fmt.Errorf(
		"%w: %d migration(s) from %s through %s would change this production database, but %s %s. "+
			"Nothing was applied. Take a restore point (docs/DATABASE.md, \"Production migration approval\"), "+
			"then set %s=%s on this service and redeploy",
		ErrNotApproved, len(unapproved), unapproved[0], last,
		ApprovedThroughEnv, state, ApprovedThroughEnv, last,
	)
}
