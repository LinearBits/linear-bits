package admin

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

func (h *Handler) updateTokenPrice(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	action string,
	body tokenPriceUpdate,
) error {
	// Rows are SEEDED by migration, never created here: target_kind decides
	// whether a spend writes a grant or merely debits, and inventing one from
	// an admin form is how a consumable becomes an unlimited unlock.
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, err := optionalJSONRow(tx.QueryRow(ctx,
			`select to_jsonb(p) from billing.token_prices p where action_key = $1 for update`, action))
		if err != nil {
			return auditEntry{}, err
		}
		if before == nil {
			return auditEntry{}, errNoTokenPriceRow
		}
		if _, err := tx.Exec(ctx, `
update billing.token_prices set
  cost = coalesce($2, cost),
  active = coalesce($3, active),
  display_name = coalesce($4, display_name),
  description = coalesce($5, description),
  updated_at = now()
where action_key = $1`,
			action, body.Cost, body.Active, body.DisplayName, body.Description); err != nil {
			return auditEntry{}, err
		}
		after, err := optionalJSONRow(tx.QueryRow(ctx,
			`select to_jsonb(p) from billing.token_prices p where action_key = $1`, action))
		return auditEntry{
			Action: "billing.token_price_update", Resource: "billing_token_price",
			RecordID: action, Summary: "Updated token price " + action,
			Before: before, After: after,
		}, err
	})
}
