package admin

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// isBillingCatalogConstraintErr reports Postgres foreign-key, check, or not-null
// violations triggered by unknown referenced IDs or invalid enum values on
// billing catalog writes so handlers answer 400 instead of 500.
func isBillingCatalogConstraintErr(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}
	switch pgErr.Code {
	case "23502", "23503", "23514", "22P02":
		return true
	}
	return false
}

func (h *Handler) commitBillingCatalogMutation(
	ctx context.Context,
	actor *identitykit.Profile,
	req *http.Request,
	mutate func(pgx.Tx) (auditEntry, error),
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	entry, err := mutate(tx)
	if err != nil {
		return err
	}
	if err := insertAudit(ctx, tx, actor, req, entry); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	if h.engine != nil {
		h.engine.InvalidateCatalog()
	}
	if h.catalogCache != nil {
		h.catalogCache.InvalidateCatalogCache()
	}
	return nil
}

func isInvalidInputValue(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}
	switch pgErr.Code {
	case "22P02", "22007", "22008", "22003":
		return true
	}
	return false
}

func (h *Handler) loadAdminPlanPrices(ctx context.Context) ([]adminPlanPrice, error) {
	rows, err := h.h1.Billing.ListAdminPlanPrices(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]adminPlanPrice, len(rows))
	for i, p := range rows {
		out[i] = adminPlanPrice{
			PlanID: p.PlanID, PriceBook: p.PriceBook, Interval: p.Interval,
			PriceCents: p.PriceCents, Currency: p.Currency, StripePriceID: p.StripePriceID,
			TrialDays: p.TrialDays, SortOrder: p.SortOrder, Visible: p.Visible, Active: p.Active,
		}
	}
	return out, nil
}

func lockProPlanPriceMutation(ctx context.Context, tx pgx.Tx, planID string) error {
	if planID != billing.PlanPro {
		return nil
	}
	_, err := tx.Exec(ctx, `select pg_advisory_xact_lock($1)`, proPlanPriceMutationLockKey)
	return err
}

func (h *Handler) guardActiveAccessBook(ctx context.Context, tx pgx.Tx, priceBook string, mutation accessBookMutation) error {
	if priceBook != billing.PriceBookAccess || mutation == accessBookPreserve {
		return nil
	}
	active, err := h.h1.Billing.HasActiveAccessBook(ctx, tx)
	if err != nil {
		return err
	}
	if active {
		return errActiveAccessBookMutation
	}
	return nil
}

type adminPlanPatch struct {
	Name        *string
	Currency    *string
	Interval    *string
	Description *string
	Highlight   *bool
	SortOrder   *int
	Visible     *bool
	Active      *bool
}

func (h *Handler) upsertPlanPriceTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	planID, priceBook, interval, stripeID string,
	body adminPlanPrice,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		if err := lockProPlanPriceMutation(ctx, tx, planID); err != nil {
			return auditEntry{}, err
		}
		mutation := accessBookPreserve
		if priceBook == billing.PriceBookAccess && !body.Active {
			mutation = accessBookDeactivate
		}
		if err := h.guardActiveAccessBook(ctx, tx, priceBook, mutation); err != nil {
			return auditEntry{}, err
		}
		if stripeID != "" {
			collision, err := h.h1.Billing.HasStripePriceCollisionForPlanPrice(ctx, tx, stripeID, planID, priceBook, interval)
			if err != nil {
				return auditEntry{}, err
			}
			if collision {
				return auditEntry{}, errStripePriceCatalogCollision
			}
		}
		before, err := h.h1.Billing.PlanPriceJSONTx(ctx, tx, planID, priceBook, interval, true)
		if err != nil {
			return auditEntry{}, err
		}
		if err := h.h1.Billing.UpsertPlanPriceRowTx(ctx, tx, H1PlanPrice{
			PlanID: planID, PriceBook: priceBook, Interval: interval,
			PriceCents: body.PriceCents, Currency: body.Currency, StripePriceID: stripeID,
			TrialDays: body.TrialDays, SortOrder: body.SortOrder, Visible: body.Visible,
			Active: body.Active && priceBook == "standard",
		}); err != nil {
			return auditEntry{}, err
		}
		if priceBook == "access" {
			if !body.Active {
				err = h.h1.Billing.UpdateAccessBookActiveTx(ctx, tx, planID, false)
			} else {
				var rows, configured, distinctIDs int
				rows, configured, distinctIDs, err = h.h1.Billing.AccessBookCompleteness(ctx, tx, planID)
				if err == nil && (rows != 3 || configured != 3 || distinctIDs != 3) {
					return auditEntry{}, errAccessPriceBookIncomplete
				}
				if err == nil {
					candidates, queryErr := h.h1.Billing.LoadProPriceCandidates(ctx, tx, "access", true)
					if queryErr != nil {
						return auditEntry{}, queryErr
					}
					standardCandidates, queryErr := h.h1.Billing.LoadProPriceCandidates(ctx, tx, "standard", false)
					if queryErr != nil {
						return auditEntry{}, queryErr
					}
					if h.regionalPriceValidator == nil {
						return auditEntry{}, errAccessStripeNotReady
					}
					if validationErr := h.regionalPriceValidator.ValidateRegionalAccessPriceBook(ctx, candidates, standardCandidates); validationErr != nil {
						return auditEntry{}, fmt.Errorf("%w: %w", errAccessStripeNotReady, validationErr)
					}
				}
				if err == nil {
					err = h.h1.Billing.UpdateAccessBookActiveTx(ctx, tx, planID, true)
				}
			}
			if err != nil {
				return auditEntry{}, err
			}
		}
		if planID == "pro" && priceBook == "standard" && body.Active {
			if h.regionalPriceValidator == nil {
				return auditEntry{}, errStandardStripeNotReady
			}
			candidates, candidateErr := h.h1.Billing.LoadProPriceCandidates(ctx, tx, "standard", false)
			if candidateErr != nil {
				return auditEntry{}, candidateErr
			}
			activeAccess, accessErr := h.h1.Billing.LoadProPriceCandidates(ctx, tx, "access", false)
			if accessErr != nil {
				return auditEntry{}, accessErr
			}
			if validationErr := h.regionalPriceValidator.ValidateStandardPriceBook(ctx, candidates, activeAccess); validationErr != nil {
				return auditEntry{}, fmt.Errorf("%w: %w", errStandardStripeNotReady, validationErr)
			}
		}
		after, err := h.h1.Billing.PlanPriceJSONTx(ctx, tx, planID, priceBook, interval, false)
		return auditEntry{
			Action: "billing.plan_price_upsert", Resource: "billing_plan_price",
			RecordID: planID + ":" + priceBook + ":" + interval,
			Summary:  "Upserted " + priceBook + " " + interval + " price for plan " + planID,
			Before:   before, After: after,
		}, err
	})
}

func (h *Handler) deletePlanPriceTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	planID, priceBook, interval string,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		if err := lockProPlanPriceMutation(ctx, tx, planID); err != nil {
			return auditEntry{}, err
		}
		if err := h.guardActiveAccessBook(ctx, tx, priceBook, accessBookDelete); err != nil {
			return auditEntry{}, err
		}
		before, err := h.h1.Billing.PlanPriceJSONTx(ctx, tx, planID, priceBook, interval, true)
		if err != nil {
			return auditEntry{}, err
		}
		if priceBook == "access" {
			if err := h.h1.Billing.UpdateAccessBookActiveTx(ctx, tx, planID, false); err != nil {
				return auditEntry{}, err
			}
		}
		if err := h.h1.Billing.DeletePlanPriceRowTx(ctx, tx, planID, priceBook, interval); err != nil {
			return auditEntry{}, err
		}
		return auditEntry{
			Action: "billing.plan_price_delete", Resource: "billing_plan_price",
			RecordID: planID + ":" + priceBook + ":" + interval,
			Summary:  "Stopped selling " + priceBook + " " + interval + " on plan " + planID,
			Before:   before,
		}, nil
	})
}

func (h *Handler) upsertPlanTx(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	id string,
	body adminPlanPatch,
) error {
	return h.commitBillingCatalogMutation(ctx, actor, r, func(tx pgx.Tx) (auditEntry, error) {
		before, after, err := h.h1.Billing.UpsertPlanTx(ctx, tx, id, H1PlanPatch{
			Name: body.Name, Currency: body.Currency, Interval: body.Interval, Description: body.Description,
			Highlight: body.Highlight, SortOrder: body.SortOrder, Visible: body.Visible, Active: body.Active,
		})
		return auditEntry{
			Action: "billing.plan_upsert", Resource: "billing_plan", RecordID: id,
			Summary: "Upserted plan " + id, Before: before, After: after,
		}, err
	})
}
