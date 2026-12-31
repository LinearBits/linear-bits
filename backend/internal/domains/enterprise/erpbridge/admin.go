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
	httputil.WriteJSON(w, http.StatusOK, erpStatusResponse{
		Mounted:             mounted,
		Enabled:             mounted && h.erpFlagOn(r.Context()),
		SelfServeWorkspaces: mounted && h.selfServeFlagOn(r.Context()),
		ModuleCount:         moduleCount,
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
	tenantSummary := erpTenantSummary{}
	tenantsAvailable := false
	tenantsError := ""
	if mounted {
		list, err := h.runtime.ListAllTenants(r.Context(), 100)
		if err != nil {
			slog.WarnContext(r.Context(), "erpbridge: list admin tenants failed", "error", err)
			tenantsError = "tenant list temporarily unavailable"
		} else {
			tenantsAvailable = true
			if list != nil {
				tenants = list
				tenantSummary.Total = len(list)
				for _, t := range list {
					switch t.TenantType {
					case "system":
						tenantSummary.System++
					case "personal":
						tenantSummary.Personal++
					default:
						tenantSummary.Organization++
					}
				}
			}
		}
	}

	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, erpAdminOverviewResponse{
		Mounted:             mounted,
		Enabled:             mounted && h.erpFlagOn(r.Context()),
		SelfServeWorkspaces: mounted && h.selfServeFlagOn(r.Context()),
		CanManage:           canManagePlatformAdmin(p),
		IsPlatformOwner:     isPlatformOwner(p),
		Runtime:             rtStatus,
		Tenants:             tenants,
		TenantSummary:       tenantSummary,
		TenantsAvailable:    tenantsAvailable,
		TenantsError:        tenantsError,
	})
}
