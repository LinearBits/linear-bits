package admin

import (
	"context"
	"net/http"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type unifiedRevenueRow struct {
	Source           string  `json:"source"`
	ExternalID       string  `json:"external_id"`
	EntryKind        string  `json:"entry_kind"`
	TenantID         string  `json:"tenant_id"`
	TenantName       string  `json:"tenant_name,omitempty"`
	AmountMinor      int64   `json:"amount_minor"`
	Currency         string  `json:"currency"`
	ERPInvoiceID     *string `json:"erp_invoice_id,omitempty"`
	ERPInvoiceNumber *string `json:"erp_invoice_number,omitempty"`
	Status           string  `json:"status"`
	OccurredAt       string  `json:"occurred_at"`
	PostedAt         *string `json:"posted_at,omitempty"`
}

type unifiedRevenueTotal struct {
	Source      string `json:"source"`
	Currency    string `json:"currency"`
	Count       int    `json:"count"`
	AmountMinor int64  `json:"amount_minor"`
}

type unifiedRevenueLedgerResponse struct {
	Rows      []unifiedRevenueRow   `json:"rows"`
	Total     int                   `json:"total"`
	Totals    []unifiedRevenueTotal `json:"totals"`
	Truncated bool                  `json:"truncated,omitempty"`
}

// handleUnifiedRevenueLedger serves GET /api/admin/billing/unified-ledger by
// merging Pad Stripe postings (`billing.unified_revenue_ledger`) and ERP SaaS
// subscription invoices (`erpcontract.SaaSRevenueReader`) in Go — zero
// cross-schema SQL view required.
func (h *Handler) handleUnifiedRevenueLedger(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if !h.hasDatabasePool() {
		httputil.WriteErrForRequest(w, r, http.StatusServiceUnavailable, "database_unavailable", "database unavailable")
		return
	}
	source := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("source")))
	if source == "all" {
		source = ""
	}
	if source != "" && source != "pad_stripe" && source != "erp_saas" {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_source", "invalid source (want all, pad_stripe, or erp_saas)")
		return
	}
	since, err := parseLedgerSince(r.URL.Query().Get("since"))
	if err != nil {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_since", err.Error())
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if utf8.RuneCountInString(q) > ledgerMaxQueryLen {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "query_too_long", errLedgerQueryTooLong.Error())
		return
	}

	start, end := parsePagination(r)
	out, totals, total, truncated, err := h.mergeUnifiedRevenueLedger(r.Context(), source, since, q, start, end)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "unified revenue ledger failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, unifiedRevenueLedgerResponse{
		Rows:      out,
		Total:     total,
		Totals:    totals,
		Truncated: truncated,
	})
}

func (h *Handler) mergeUnifiedRevenueLedger(
	ctx context.Context,
	source string,
	since time.Time,
	searchQuery string,
	start, end int,
) ([]unifiedRevenueRow, []unifiedRevenueTotal, int, bool, error) {
	var merged []unifiedRevenueRow
	type totKey struct{ source, currency string }
	totMap := map[totKey]*unifiedRevenueTotal{}
	total := 0
	truncated := false

	if source == "" || source == "pad_stripe" {
		var f ledgerFilter
		f.add("u.source = 'pad_stripe'")
		if !since.IsZero() {
			f.add("u.occurred_at >= " + f.arg(since))
		}
		if searchQuery != "" {
			ph := f.arg(likeContains(searchQuery))
			f.add("(coalesce(u.external_id, '') ilike " + ph + ` escape '\'` +
				" or coalesce(u.erp_invoice_number, '') ilike " + ph + ` escape '\'` +
				" or u.entry_kind ilike " + ph + ` escape '\')`)
		}
		padRows, padTotals, padTotal, padTruncated, err := h.queryPadRevenueLedger(ctx, f, searchQuery)
		if err != nil {
			return nil, nil, 0, false, err
		}
		merged = append(merged, padRows...)
		total += padTotal
		truncated = truncated || padTruncated
		for _, pt := range padTotals {
			k := totKey{source: pt.Source, currency: pt.Currency}
			cur, ok := totMap[k]
			if !ok {
				cur = &unifiedRevenueTotal{Source: pt.Source, Currency: pt.Currency}
				totMap[k] = cur
			}
			cur.Count += pt.Count
			cur.AmountMinor += pt.AmountMinor
		}
	}

	if (source == "" || source == "erp_saas") && h.erpRevenue != nil {
		saasRows, err := h.erpRevenue.ListSaaSRevenueEntries(ctx, since, searchQuery)
		if err != nil {
			return nil, nil, 0, false, err
		}
		total += len(saasRows)
		for _, entry := range saasRows {
			row := formatUnifiedRevenueEntry(entry)
			merged = append(merged, row)
			k := totKey{source: row.Source, currency: row.Currency}
			cur, ok := totMap[k]
			if !ok {
				cur = &unifiedRevenueTotal{Source: row.Source, Currency: row.Currency}
				totMap[k] = cur
			}
			cur.Count++
			cur.AmountMinor += row.AmountMinor
		}
	}

	sort.SliceStable(merged, func(i, j int) bool {
		if merged[i].OccurredAt != merged[j].OccurredAt {
			return merged[i].OccurredAt > merged[j].OccurredAt
		}
		return merged[i].ExternalID > merged[j].ExternalID
	})

	totals := make([]unifiedRevenueTotal, 0, len(totMap))
	for _, t := range totMap {
		totals = append(totals, *t)
	}
	sort.Slice(totals, func(i, j int) bool {
		if totals[i].Source != totals[j].Source {
			return totals[i].Source < totals[j].Source
		}
		return totals[i].Currency < totals[j].Currency
	})

	if start >= len(merged) {
		return []unifiedRevenueRow{}, totals, total, truncated, nil
	}
	if end > len(merged) {
		end = len(merged)
	}
	return merged[start:end], totals, total, truncated, nil
}

func formatUnifiedRevenueEntry(e erpcontract.UnifiedRevenueEntry) unifiedRevenueRow {
	var posted *string
	if e.PostedAt != nil && !e.PostedAt.IsZero() {
		s := e.PostedAt.UTC().Format("2006-01-02T15:04:05.000Z")
		posted = &s
	}
	return unifiedRevenueRow{
		Source:           e.Source,
		ExternalID:       e.ExternalID,
		EntryKind:        e.EntryKind,
		TenantID:         e.TenantID,
		TenantName:       e.TenantName,
		AmountMinor:      e.AmountMinor,
		Currency:         e.Currency,
		ERPInvoiceID:     e.ERPInvoiceID,
		ERPInvoiceNumber: e.ERPInvoiceNumber,
		Status:           e.Status,
		OccurredAt:       e.OccurredAt.UTC().Format("2006-01-02T15:04:05.000Z"),
		PostedAt:         posted,
	}
}
