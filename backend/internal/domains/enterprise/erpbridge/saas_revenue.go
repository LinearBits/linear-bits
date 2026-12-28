package erpbridge

import (
	"context"
	"time"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

// ListSaaSRevenueEntries delegates to the embedded ERP runtime when it
// implements erpcontract.SaaSRevenueReader.
func (h *Handler) ListSaaSRevenueEntries(ctx context.Context, since time.Time, searchQuery string) ([]erp.UnifiedRevenueEntry, error) {
	if h == nil || h.runtime == nil {
		return []erp.UnifiedRevenueEntry{}, nil
	}
	reader, ok := h.runtime.(erp.SaaSRevenueReader)
	if !ok {
		return []erp.UnifiedRevenueEntry{}, nil
	}
	return reader.ListSaaSRevenueEntries(ctx, since, searchQuery)
}
