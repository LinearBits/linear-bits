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
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, after, found, err := h.h1.Billing.UpdateTokenPriceTx(ctx, tx, action, H1TokenPricePatch{
			Cost: body.Cost, Active: body.Active, DisplayName: body.DisplayName, Description: body.Description,
		})
		if err != nil {
			return auditEntry{}, err
		}
		if !found {
			return auditEntry{}, errNoTokenPriceRow
		}
		return auditEntry{
			Action: "billing.token_price_update", Resource: "billing_token_price",
			RecordID: action, Summary: "Updated token price " + action,
			Before: before, After: after,
		}, nil
	})
}
