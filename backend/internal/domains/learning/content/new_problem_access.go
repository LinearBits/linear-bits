package content

import (
	"context"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"
)

// Problem access defaults from difficulty: Easy problems are Free, while
// Medium/Hard/unrated problems open behind a Pro read-tier preview paywall.
// Operators can override the initial tier via access ("free" | "pro") or
// adjust paywalls later in Admin → Billing Catalog → Content Access.
const (
	newProblemAccessPro  = "pro"
	newProblemAccessFree = "free"
)

var errNewProblemAccess = errors.New(`access must be "pro" or "free"`)

func isEasyDifficulty(difficulty string) bool {
	return strings.EqualFold(strings.TrimSpace(difficulty), "Easy")
}

func defaultAccessForDifficulty(difficulty string) string {
	if isEasyDifficulty(difficulty) {
		return newProblemAccessFree
	}
	return newProblemAccessPro
}

// resolveNewProblemAccess validates explicit access overrides ("pro" or "free")
// and otherwise derives the default tier from the problem's difficulty.
func resolveNewProblemAccess(raw, difficulty string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case newProblemAccessPro:
		return newProblemAccessPro, nil
	case newProblemAccessFree:
		return newProblemAccessFree, nil
	case "":
		return defaultAccessForDifficulty(difficulty), nil
	default:
		return "", errNewProblemAccess
	}
}

// applyNewProblemAccess writes a problem's tier inside its write transaction.
// Pro adds the plan paywall and leaves any row already on the ref (an offer,
// an operator's tuning) as it is; Free removes only a plan paywall, so it can
// never drop something that is sold separately.
func applyNewProblemAccess(ctx context.Context, tx pgx.Tx, problemID, access, difficulty string) error {
	resolved, err := resolveNewProblemAccess(access, difficulty)
	if err != nil {
		return err
	}
	if resolved == newProblemAccessFree {
		_, err = tx.Exec(ctx, `
delete from billing.paywalls
where ref_type = 'problem' and ref_id = $1
  and required_entitlement = 'premium_content'
  and coalesce(btrim(required_offer_id), '') = ''`, problemID)
		return err
	}
	_, err = tx.Exec(ctx, `
insert into billing.paywalls (ref_type, ref_id, required_entitlement, preview)
values ('problem', $1, 'premium_content', true)
on conflict (ref_type, ref_id) do nothing`, problemID)
	return err
}

// syncProblemDifficultyAccess updates the plan-level paywall only when a
// problem's difficulty actually changes (preserving manual admin overrides when
// unrelated fields are edited).
func syncProblemDifficultyAccess(ctx context.Context, tx pgx.Tx, problemID, prevDifficulty, nextDifficulty string) error {
	if strings.EqualFold(strings.TrimSpace(prevDifficulty), strings.TrimSpace(nextDifficulty)) {
		return nil
	}
	return applyNewProblemAccess(ctx, tx, problemID, "", nextDifficulty)
}

func optionalDifficultyValue(difficulty *string) string {
	if difficulty == nil {
		return ""
	}
	return *difficulty
}

// invalidatePaywalls makes a create's paywall row visible to this replica's
// gates now rather than after the registry TTL.
func (h *Handler) invalidatePaywalls() {
	if h != nil && h.engine != nil && h.engine.Registry != nil {
		h.engine.Registry.Invalidate()
	}
}
