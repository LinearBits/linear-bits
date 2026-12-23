package content

import (
	"context"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"
)

// Problem access defaults to Free for all difficulties: every problem and
// solution opens to signed-in Free accounts, while signed-out guests retain
// the curated Easy + Free Practice Plan taster. Operators can still override
// the initial tier via access ("free" | "pro") or adjust paywalls later in
// Admin → Billing Catalog → Content Access.
const (
	newProblemAccessPro  = "pro"
	newProblemAccessFree = "free"
)

var errNewProblemAccess = errors.New(`access must be "pro" or "free"`)

func defaultAccessForDifficulty(_ string) string {
	return newProblemAccessFree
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
func applyNewProblemAccess(ctx context.Context, tx pgx.Tx, writer ProblemPaywallWriter, problemID, access, difficulty string) error {
	resolved, err := resolveNewProblemAccess(access, difficulty)
	if err != nil {
		return err
	}
	if writer == nil {
		return errors.New("content paywall writer port not configured")
	}
	if resolved == newProblemAccessFree {
		return writer.DeleteProblemPlanPaywallTx(ctx, tx, problemID)
	}
	return writer.EnsureProblemPlanPaywallTx(ctx, tx, problemID)
}

// syncProblemDifficultyAccess preserves existing paywalls across difficulty
// edits now that all difficulties default to Free.
func syncProblemDifficultyAccess(_ context.Context, _ pgx.Tx, _, _, _ string) error {
	return nil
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
	if h != nil && h.engine != nil && h.engine.HasPaywallRegistry() {
		h.engine.InvalidatePaywallCatalog()
	}
}
