package admin

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type creditsAtomicAdjuster interface {
	AdjustCreditsWithAudit(
		context.Context, string, int, string, string, int,
		func(context.Context, pgx.Tx, int) error,
	) (balance int, ok bool, err error)
}

func (h *Handler) adjustUserCredits(
	ctx context.Context,
	actor *identitykit.Profile,
	meta audit.RequestMeta,
	id string,
	delta int,
	reason, refID string,
	initialGrant int,
) (balance int, adjusted, auditedAtomically bool, err error) {
	if atomic, ok := h.credits.(creditsAtomicAdjuster); ok {
		balance, adjusted, err = atomic.AdjustCreditsWithAudit(
			ctx, id, delta, reason, refID, initialGrant,
			func(ctx context.Context, tx pgx.Tx, nextBalance int) error {
				before, _ := json.Marshal(map[string]any{"balance": nextBalance - delta})
				after, _ := json.Marshal(map[string]any{
					"balance": nextBalance, "delta": delta, "reason": reason,
					"operationRef": refID,
				})
				return insertAuditWithMeta(ctx, tx, actor, meta, auditEntry{
					Action: auditCredit, Resource: "user_credits", RecordID: id,
					Summary: fmt.Sprintf("Adjusted credits for %s by %+d (%s) → balance %d", id, delta, reason, nextBalance),
					Before:  before, After: after,
				})
			},
		)
		return balance, adjusted, true, err
	}
	balance, adjusted, err = h.credits.AdjustCredits(ctx, id, delta, reason, refID, initialGrant)
	return balance, adjusted, false, err
}
