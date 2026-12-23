package admin

import (
	"context"
	"strconv"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/jackc/pgx/v5"
)

func (h *Handler) queryUnifiedRevenueLedger(
	ctx context.Context,
	f ledgerFilter,
	searchQuery string,
	start, end int,
) ([]unifiedRevenueRow, []unifiedRevenueTotal, int, error) {
	totals := make([]unifiedRevenueTotal, 0, 4)
	out := make([]unifiedRevenueRow, 0, 32)
	total := 0

	err := database.WithBypassRLSTx(ctx, h.db, func(tx pgx.Tx) error {
		if searchQuery != "" {
			matchedTenantIDs, err := erpcontract.SearchTenantIDsByName(ctx, tx, likeContains(searchQuery))
			if err != nil {
				return err
			}
			if len(matchedTenantIDs) > 0 {
				// Expand the trailing text search OR clause to include matching ERP tenants.
				lastIdx := len(f.where) - 1
				if lastIdx >= 0 {
					tph := f.arg(matchedTenantIDs)
					f.where[lastIdx] = "(" + f.where[lastIdx] + " or u.tenant_id::text = any(" + tph + "::text[]))"
				}
			}
		}

		from := `
from billing.unified_revenue_ledger u
where ` + f.sql()

		totalRows, err := tx.Query(ctx, `
			select u.source, u.currency, count(*)::int, coalesce(sum(u.amount_minor), 0)::bigint`+from+`
			group by u.source, u.currency
			order by u.source, u.currency`, f.args...)
		if err != nil {
			return err
		}
		for totalRows.Next() {
			var t unifiedRevenueTotal
			if err := totalRows.Scan(&t.Source, &t.Currency, &t.Count, &t.AmountMinor); err != nil {
				totalRows.Close()
				return err
			}
			total += t.Count
			totals = append(totals, t)
		}
		totalRows.Close()
		if err := totalRows.Err(); err != nil {
			return err
		}

		listArgs := append(append([]any{}, f.args...), start, end-start)
		n := len(f.args)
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
			       to_char(u.posted_at at time zone 'UTC', `+ledgerTimestamp+`)`+from+`
			order by u.occurred_at desc, u.external_id desc
			offset $`+strconv.Itoa(n+1)+` limit $`+strconv.Itoa(n+2), listArgs...)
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
			names, err := erpcontract.TenantNamesByIDs(ctx, tx, ids)
			if err != nil {
				return err
			}
			for i := range out {
				out[i].TenantName = names[out[i].TenantID]
			}
		}
		return nil
	})
	if err != nil {
		return nil, nil, 0, err
	}
	return out, totals, total, nil
}
