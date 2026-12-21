package admin

import (
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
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
	Rows   []unifiedRevenueRow   `json:"rows"`
	Total  int                   `json:"total"`
	Totals []unifiedRevenueTotal `json:"totals"`
}

// handleUnifiedRevenueLedger serves GET /api/admin/billing/unified-ledger across
// both Linear Pad Stripe postings and ERP SaaS subscription invoices via
// billing.unified_revenue_ledger.
func (h *Handler) handleUnifiedRevenueLedger(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	source := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("source")))
	if source == "all" {
		source = ""
	}
	if source != "" && source != "pad_stripe" && source != "erp_saas" {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid source (want all, pad_stripe, or erp_saas)")
		return
	}
	since, err := parseLedgerSince(r.URL.Query().Get("since"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if utf8.RuneCountInString(q) > ledgerMaxQueryLen {
		httputil.WriteErr(w, http.StatusBadRequest, errLedgerQueryTooLong.Error())
		return
	}

	var f ledgerFilter
	if source != "" {
		f.add("u.source = " + f.arg(source))
	}
	if !since.IsZero() {
		f.add("u.occurred_at >= " + f.arg(since))
	}
	if q != "" {
		ph := f.arg(likeContains(q))
		f.add("(coalesce(u.external_id, '') ilike " + ph + ` escape '\'` +
			" or coalesce(u.erp_invoice_number, '') ilike " + ph + ` escape '\'` +
			" or coalesce(t.name, '') ilike " + ph + ` escape '\'` +
			" or u.entry_kind ilike " + ph + ` escape '\')`)
	}

	start, end := parsePagination(r)
	out, totals, total, err := h.queryUnifiedRevenueLedger(r.Context(), f, start, end)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "unified revenue ledger failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, unifiedRevenueLedgerResponse{
		Rows:   out,
		Total:  total,
		Totals: totals,
	})
}
