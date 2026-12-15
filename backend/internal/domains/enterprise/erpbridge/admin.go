package erpbridge

import (
	"log/slog"
	"net/http"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// handleStatus is readable on every deployment: without a runtime it
// reports mounted=false and enabled=false rather than 404.
func (h *Handler) handleStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	mounted := h.Mounted()
	moduleCount := 0
	if mounted {
		moduleCount = len(h.runtime.Modules())
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"mounted":             mounted,
		"enabled":             mounted && h.erpFlagOn(r.Context()),
		"selfServeWorkspaces": mounted && h.selfServeFlagOn(r.Context()),
		"moduleCount":         moduleCount,
	})
}

func (h *Handler) handleAdminOverview(w http.ResponseWriter, r *http.Request) {
	p, ok := h.requireERPPlatformViewer(w, r)
	if !ok {
		return
	}

	mounted := h.Mounted()
	rtStatus := h.Status(r.Context())
	tenants := []erp.TenantOverview{}
	tenantSummary := map[string]int{
		"total":        0,
		"system":       0,
		"personal":     0,
		"organization": 0,
	}
	if mounted {
		list, err := h.runtime.ListAllTenants(r.Context(), 100)
		if err != nil {
			slog.Warn("erpbridge: list admin tenants failed", "error", err)
		} else if list != nil {
			tenants = list
			tenantSummary["total"] = len(list)
			for _, t := range list {
				switch t.TenantType {
				case "system":
					tenantSummary["system"]++
				case "personal":
					tenantSummary["personal"]++
				default:
					tenantSummary["organization"]++
				}
			}
		}
	}

	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"mounted":             mounted,
		"enabled":             mounted && h.erpFlagOn(r.Context()),
		"selfServeWorkspaces": mounted && h.selfServeFlagOn(r.Context()),
		"canManage":           canManagePlatformAdmin(p),
		"isPlatformOwner":     isPlatformOwner(p),
		"runtime":             rtStatus,
		"tenants":             tenants,
		"tenantSummary":       tenantSummary,
	})
}
