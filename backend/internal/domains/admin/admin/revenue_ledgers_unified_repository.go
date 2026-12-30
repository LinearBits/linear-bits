package admin

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
)

func (h *Handler) queryPadRevenueLedger(
	ctx context.Context,
	f ledgerFilter,
	searchQuery string,
) ([]unifiedRevenueRow, error) {
	out := make([]unifiedRevenueRow, 0, 32)
	err := database.WithBypassRLSTx(ctx, h.db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, "SET LOCAL search_path = erp, public"); err != nil {
			return err
		}
		if searchQuery != "" {
			matchedTenantIDs, err := erpcontract.SearchTenantIDsByName(ctx, tx, likeContains(searchQuery))
			if err != nil {
				return err
			}
			if len(matchedTenantIDs) > 0 {
				lastIdx := len(f.where) - 1
				if lastIdx >= 0 {
					tph := f.arg(matchedTenantIDs)
					f.where[lastIdx] = "(" + f.where[lastIdx] + " or u.tenant_id::text = any(" + tph + "::text[]))"
				}
			}
		}

		rows, err := tx.Query(ctx, `
			select u.source,
			       coalesce(u.external_id, ''),
			       u.entry_kind,
			       u.tenant_id::text,
			       u.amount_minor,
			       u.currency,
			       u.erp_invoice_id,
			       u.erp_invoice_number,
			       u.status,
			       to_char(u.occurred_at at time zone 'UTC', `+ledgerTimestamp+`),
			       to_char(u.posted_at at time zone 'UTC', `+ledgerTimestamp+`)
			from billing.unified_revenue_ledger u
			where `+f.sql()+`
			order by u.occurred_at desc, u.external_id desc
			limit 5000`, f.args...)
		if err != nil {
			return err
		}
		defer rows.Close()
		tenantIDSet := map[string]struct{}{}
		for rows.Next() {
			var row unifiedRevenueRow
			if err := rows.Scan(
				&row.Source, &row.ExternalID, &row.EntryKind, &row.TenantID,
				&row.AmountMinor, &row.Currency, &row.ERPInvoiceID, &row.ERPInvoiceNumber,
				&row.Status, &row.OccurredAt, &row.PostedAt,
			); err != nil {
				return err
			}
			if row.TenantID != "" {
				tenantIDSet[row.TenantID] = struct{}{}
			}
			out = append(out, row)
		}
		if err := rows.Err(); err != nil {
			return err
		}
		if len(tenantIDSet) > 0 {
			ids := make([]string, 0, len(tenantIDSet))
			for id := range tenantIDSet {
				ids = append(ids, id)
			}
			if names, err := erpcontract.TenantNamesByIDs(ctx, tx, ids); err == nil {
				for i := range out {
					out[i].TenantName = names[out[i].TenantID]
				}
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return out, nil
}
