package admin

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
)

const unifiedRevenueMaxPadRows = 5000

func (h *Handler) queryPadRevenueLedger(
	ctx context.Context,
	f ledgerFilter,
	searchQuery string,
) (rowsOut []unifiedRevenueRow, totalsOut []unifiedRevenueTotal, totalCount int, truncated bool, err error) {
	out := make([]unifiedRevenueRow, 0, 32)
	totals := make([]unifiedRevenueTotal, 0, 4)
	err = database.WithBypassRLSTx(ctx, h.db, func(tx pgx.Tx) error {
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

		whereSQL := f.sql()
		aggRows, err := tx.Query(ctx, `
			select u.source, u.currency, count(*)::int, coalesce(sum(u.amount_minor), 0)::bigint
			from billing.unified_revenue_ledger u
			where `+whereSQL+`
			group by u.source, u.currency`, f.args...)
		if err != nil {
			return err
		}
		defer aggRows.Close()
		for aggRows.Next() {
			var tot unifiedRevenueTotal
			if err := aggRows.Scan(&tot.Source, &tot.Currency, &tot.Count, &tot.AmountMinor); err != nil {
				return err
			}
			totalCount += tot.Count
			totals = append(totals, tot)
		}
		if err := aggRows.Err(); err != nil {
			return err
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
			where `+whereSQL+`
			order by u.occurred_at desc, u.external_id desc
			limit 5001`, f.args...)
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
		if len(out) > unifiedRevenueMaxPadRows {
			truncated = true
			out = out[:unifiedRevenueMaxPadRows]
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
		return nil, nil, 0, false, err
	}
	return out, totals, totalCount, truncated, nil
}
