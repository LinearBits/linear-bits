package erpbridge

import (
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// handleListCertifications serves GET /api/erp/certifications.
// Without tenant_id, it returns the signed-in member's own Learn credentials
// synced into ERP HR across all their workspaces, leaving out the workspaces
// whose sign-in or network rules refuse this request. With tenant_id, it verifies
// the caller holds membership in that workspace; workspace administrators see
// every employee's certifications (optionally filtered by employee_id),
// company administrators those of the companies they administer, and other
// members only their own linked employee's certifications.
func (h *Handler) handleListCertifications(w http.ResponseWriter, r *http.Request) {
	if !h.requireRuntime(w, r) {
		return
	}
	p, ok := h.authenticateRequest(w, r)
	if !ok {
		return
	}
	if h.sessions.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "certifications cannot be viewed while impersonating")
		return
	}
	ctx := r.Context()
	tenantID := strings.TrimSpace(r.URL.Query().Get("tenant_id"))
	employeeID := strings.TrimSpace(r.URL.Query().Get("employee_id"))

	var (
		rows []erp.EmployeeCertificationRecord
		err  error
	)
	if tenantID == "" {
		rows, err = h.runtime.ListEmployeeCertificationsForProfile(ctx, p.ID)
		if err == nil {
			rows, err = h.certificationsOpenToCaller(r, p, rows)
		}
	} else {
		if _, parseErr := database.ParseUUID(tenantID); parseErr != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid tenant_id")
			return
		}
		if p.EmailVerifiedAt == nil || strings.TrimSpace(p.Email) == "" {
			httputil.WriteErr(w, http.StatusForbidden, "verified email required")
			return
		}
		workspaces, wsErr := h.runtime.WorkspacePresenceForEmail(ctx, p.Email)
		if wsErr != nil {
			httputil.LogAndWriteErrForRequest(w, r, wsErr, http.StatusInternalServerError, "could not verify workspace membership")
			return
		}
		var matched *erp.PersonWorkspace
		for i := range workspaces {
			if workspaces[i].TenantID == tenantID {
				matched = &workspaces[i]
				break
			}
		}
		if matched == nil && !p.IsPlatformOwner() && !p.CanViewERPPlatform() {
			httputil.WriteErr(w, http.StatusForbidden, "workspace access denied")
			return
		}
		if matched != nil {
			if err := h.runtime.CheckSignIn(h.withCaller(r), tenantID, matched.ERPUserID); err != nil {
				writeRuntimeError(w, r, err, "could not check the workspace's sign-in rules")
				return
			}
		}
		isAdmin := p.IsPlatformOwner() || p.CanViewERPPlatform()
		if matched != nil && erp.AdministersWorkspace(matched.Role) {
			isAdmin = true
		}
		// A company administrator sees the companies they administer, not
		// the workspace's other companies.
		var companyIDs []string
		if !isAdmin && matched != nil {
			for _, c := range matched.Companies {
				if strings.TrimSpace(c.ID) != "" && erp.AdministersRole(c.Role) {
					companyIDs = append(companyIDs, c.ID)
				}
			}
			isAdmin = len(companyIDs) > 0
		}
		if !isAdmin {
			// Non-admin workspace members only see certifications for their own linked employee record(s).
			if matched == nil || len(matched.Employees) == 0 {
				w.Header().Set("Cache-Control", "no-store")
				httputil.WriteJSON(w, http.StatusOK, certificationsResponse{Certifications: []erp.EmployeeCertificationRecord{}})
				return
			}
			if employeeID != "" {
				allowed := false
				for _, employee := range matched.Employees {
					if strings.TrimSpace(employee.ID) == employeeID {
						allowed = true
						break
					}
				}
				if !allowed {
					httputil.WriteErr(w, http.StatusForbidden, "employee certification access denied")
					return
				}
				rows, err = h.runtime.ListWorkspaceEmployeeCertifications(ctx, tenantID, employeeID, companyIDs)
			} else {
				seen := make(map[string]struct{})
				for _, employee := range matched.Employees {
					id := strings.TrimSpace(employee.ID)
					if id == "" {
						continue
					}
					if _, dup := seen[id]; dup {
						continue
					}
					seen[id] = struct{}{}
					part, partErr := h.runtime.ListWorkspaceEmployeeCertifications(ctx, tenantID, id, companyIDs)
					if partErr != nil {
						err = partErr
						break
					}
					rows = append(rows, part...)
				}
				if len(seen) == 0 {
					httputil.WriteErr(w, http.StatusForbidden, "employee certification access denied")
					return
				}
			}
		} else {
			rows, err = h.runtime.ListWorkspaceEmployeeCertifications(ctx, tenantID, employeeID, companyIDs)
		}
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "failed to load certifications")
		return
	}
	if rows == nil {
		rows = []erp.EmployeeCertificationRecord{}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, certificationsResponse{Certifications: rows})
}

// certificationsOpenToCaller keeps the records of the workspaces that accept
// this request: each workspace is asked once, as the member's account there,
// or as nobody when they no longer have one, which a workspace with rules
// refuses.
func (h *Handler) certificationsOpenToCaller(r *http.Request, p *identitykit.Profile, rows []erp.EmployeeCertificationRecord) ([]erp.EmployeeCertificationRecord, error) {
	if len(rows) == 0 {
		return rows, nil
	}
	accounts := map[string]string{}
	if p.EmailVerifiedAt != nil && strings.TrimSpace(p.Email) != "" {
		workspaces, err := h.runtime.ListWorkspacesForEmail(r.Context(), p.Email)
		if err != nil {
			return nil, err
		}
		for _, ws := range workspaces {
			accounts[ws.TenantID] = ws.ERPUserID
		}
	}
	ctx := h.withCaller(r)
	open := map[string]bool{}
	kept := make([]erp.EmployeeCertificationRecord, 0, len(rows))
	for _, row := range rows {
		accepted, asked := open[row.TenantID]
		if !asked {
			err := h.runtime.CheckSignIn(ctx, row.TenantID, accounts[row.TenantID])
			var refused *erp.ClientError
			if err != nil && !(errors.As(err, &refused) && refused.Status >= 400 && refused.Status < 500) {
				return nil, err
			}
			accepted = err == nil
			open[row.TenantID] = accepted
		}
		if accepted {
			kept = append(kept, row)
		}
	}
	return kept, nil
}
