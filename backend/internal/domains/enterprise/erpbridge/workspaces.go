package erpbridge

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
)

type workspaceDTO struct {
	erp.WorkspaceSummary
	LinkSource string `json:"linkSource,omitempty"`
}

type workspaceDirectoryDTO struct {
	Workspaces             []workspaceDTO            `json:"workspaces"`
	Invitations            []erp.WorkspaceInvitation `json:"invitations"`
	DeletedWorkspaces      []erp.DeletedWorkspace    `json:"deletedWorkspaces,omitempty"`
	CanCreateWorkspace     bool                      `json:"canCreateWorkspace"`
	OwnedWorkspaceCount    int                       `json:"ownedWorkspaceCount,omitempty"`
	MaxOwnedWorkspaces     int                       `json:"maxOwnedWorkspaces,omitempty"`
	BaseDomain             string                    `json:"baseDomain,omitempty"`
	CanLaunchPlatformAdmin bool                      `json:"canLaunchPlatformAdmin"`
	CanManagePlatformAdmin bool                      `json:"canManagePlatformAdmin"`
	ModuleCount            int                       `json:"moduleCount"`
}

func workspaceLinkSource(profileLinked bool) string {
	if profileLinked {
		return "profile_link"
	}
	return "email_match"
}

// Invitations to another company in an existing workspace still count.
func invitationsForUnjoinedCompanies(workspaces []erp.WorkspaceSummary, pending []erp.WorkspaceInvitation) []erp.WorkspaceInvitation {
	type companyKey struct {
		tenantID  string
		companyID string
	}
	joined := make(map[companyKey]struct{})
	for _, ws := range workspaces {
		for _, company := range ws.Companies {
			joined[companyKey{ws.TenantID, company.ID}] = struct{}{}
		}
	}

	invitations := make([]erp.WorkspaceInvitation, 0, len(pending))
	for _, invitation := range pending {
		if _, ok := joined[companyKey{invitation.TenantID, invitation.CompanyID}]; !ok {
			invitations = append(invitations, invitation)
		}
	}
	return invitations
}

func (h *Handler) handleListWorkspaces(w http.ResponseWriter, r *http.Request) {
	if !h.requireRuntime(w, r) {
		return
	}
	p, ok := h.requireVerifiedMember(w, r)
	if !ok {
		return
	}

	impersonating := h.sessions != nil && h.sessions.IsImpersonating(r.Context())
	padID := padIdentity(p, impersonating)

	var (
		workspaces []erp.WorkspaceSummary
		pending    []erp.WorkspaceInvitation
		deleted    []erp.DeletedWorkspace
		quota      erp.WorkspaceCreationQuota
		canCreate  bool
	)

	g, _ := safe.NewErrGroup(r.Context())

	g.Go("erpbridge:list-workspaces", func(gctx context.Context) error {
		ws, err := h.runtime.ListWorkspacesForProfile(gctx, p.ID, p.Email)
		if err != nil {
			return err
		}
		if !impersonating && canLaunchPlatformAdmin(p) {
			if port, ok := h.runtime.(erp.PlatformWorkspacePort); ok {
				platformWS, pwErr := port.EnsurePlatformWorkspace(gctx, padID)
				if pwErr != nil {
					slog.WarnContext(gctx, "erpbridge: ensure platform workspace failed", "profile_id", p.ID, "error", pwErr)
				} else if platformWS != nil {
					filtered := make([]erp.WorkspaceSummary, 0, len(ws)+1)
					filtered = append(filtered, *platformWS)
					for _, item := range ws {
						if item.TenantID != platformWS.TenantID {
							filtered = append(filtered, item)
						}
					}
					ws = filtered
				}
			}
		}
		workspaces = ws
		return nil
	})

	g.Go("erpbridge:list-invitations", func(gctx context.Context) error {
		list, err := h.runtime.ListInvitationsForEmail(gctx, p.Email)
		if err != nil {
			slog.WarnContext(gctx, "erpbridge: list invitations failed", "profile_id", p.ID, "error", err)
			return nil
		}
		pending = list
		return nil
	})

	if recovery := h.recoveryPort(); recovery != nil && !impersonating {
		g.Go("erpbridge:list-deleted-workspaces", func(gctx context.Context) error {
			list, err := recovery.DeletedWorkspacesForProfile(gctx, p.ID, p.Email)
			if err != nil {
				slog.WarnContext(gctx, "erpbridge: list deleted workspaces failed", "profile_id", p.ID, "error", err)
				return nil
			}
			deleted = list
			return nil
		})
	}

	if isPlatformOwner(p) || h.selfServeFlagOn(r.Context()) {
		g.Go("erpbridge:workspace-quota", func(gctx context.Context) error {
			var q erp.WorkspaceCreationQuota
			var err error
			if port, ok := h.runtime.(erp.PlatformWorkspacePort); ok {
				q, err = port.WorkspaceCreationQuotaForIdentity(gctx, padID)
			} else {
				q, err = h.runtime.WorkspaceCreationQuotaForProfile(gctx, p.ID, p.Email)
			}
			if err != nil {
				return err
			}
			quota = q
			canCreate = q.CanCreate
			return nil
		})
	}

	if err := g.Wait(); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "failed to load ERP workspaces")
		return
	}

	out := make([]workspaceDTO, 0, len(workspaces))
	for _, ws := range workspaces {
		out = append(out, workspaceDTO{
			WorkspaceSummary: ws,
			LinkSource:       workspaceLinkSource(ws.ProfileLinked),
		})
	}

	invitations := invitationsForUnjoinedCompanies(workspaces, pending)
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, workspaceDirectoryDTO{
		Workspaces:             out,
		Invitations:            invitations,
		DeletedWorkspaces:      deleted,
		CanCreateWorkspace:     canCreate,
		OwnedWorkspaceCount:    quota.Owned,
		MaxOwnedWorkspaces:     quota.Limit,
		BaseDomain:             quota.BaseDomain,
		CanLaunchPlatformAdmin: !impersonating && canLaunchPlatformAdmin(p),
		CanManagePlatformAdmin: !impersonating && canManagePlatformAdmin(p),
		ModuleCount:            len(h.runtime.Modules()),
	})
}

// handleHostContext resolves the request Host (wildcard subdomain
// <slug>.<baseDomain> or <slug>.localhost) to public workspace identity so
// unauthenticated pages (login, POS terminal) know which tenant they serve.
func (h *Handler) handleHostContext(w http.ResponseWriter, r *http.Request) {
	if !h.requireRuntime(w, r) {
		return
	}
	host := strings.TrimSpace(r.URL.Query().Get("host"))
	if host == "" {
		host = r.Host
	}
	if len(host) > 255 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid host")
		return
	}
	info, err := h.runtime.ResolveWorkspaceHost(r.Context(), host)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "failed to resolve workspace host")
		return
	}
	if info == nil {
		info = &erp.WorkspaceHostInfo{Matched: false}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, info)
}

type provisionWorkspaceInput struct {
	StoreName        string   `json:"storeName"`
	Host             string   `json:"host"`
	Currency         string   `json:"currency"`
	Timezone         string   `json:"timezone"`
	Industry         string   `json:"industry"`
	Country          string   `json:"country"`
	Phone            string   `json:"phone"`
	SalesTaxRate     *float64 `json:"salesTaxRate"`
	PricesIncludeTax *bool    `json:"pricesIncludeTax"`
	OwnerPOSPIN      string   `json:"ownerPosPin"`
	EnabledModules   []string `json:"enabledModules,omitempty"`
}

func (h *Handler) handleProvisionWorkspace(w http.ResponseWriter, r *http.Request) {
	if !h.requireRuntime(w, r) {
		return
	}
	p, ok := h.requireVerifiedMember(w, r)
	if !ok {
		return
	}
	owner := isPlatformOwner(p)
	if !owner && !h.selfServeFlagOn(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "self-service ERP workspace creation is not enabled")
		return
	}

	var input provisionWorkspaceInput
	if !decodeStrictJSON(w, r, 32<<10, &input, "invalid workspace creation payload") {
		return
	}
	input.StoreName = strings.TrimSpace(input.StoreName)
	input.Host = strings.ToLower(strings.TrimSpace(input.Host))
	if input.StoreName == "" || input.Host == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "storeName and host are required")
		return
	}

	res, err := h.runtime.ProvisionWorkspaceForPadUser(r.Context(), erp.ProvisionWorkspaceRequest{
		ProfileID:        p.ID,
		Email:            p.Email,
		DisplayName:      p.DisplayName,
		IsPlatformOwner:  owner,
		StoreName:        input.StoreName,
		Host:             input.Host,
		Currency:         input.Currency,
		Timezone:         input.Timezone,
		Industry:         input.Industry,
		Country:          input.Country,
		Phone:            input.Phone,
		SalesTaxRate:     input.SalesTaxRate,
		PricesIncludeTax: input.PricesIncludeTax,
		OwnerPOSPIN:      input.OwnerPOSPIN,
		EnabledModules:   input.EnabledModules,
	})
	if err != nil {
		var clientErr *erp.ClientError
		if errors.As(err, &clientErr) && clientErr.Status >= 400 && clientErr.Status < 500 {
			httputil.WriteErr(w, clientErr.Status, clientErr.Message)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "failed to provision ERP workspace")
		return
	}

	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusCreated, provisionWorkspaceResponse{
		Workspace: res,
	})
}

type restoreWorkspaceInput struct {
	TenantID string `json:"tenantId"`
}

// handleRestoreWorkspace brings back a workspace its owner deleted, until the
// date the list gave. A support agent signed in as the owner cannot.
func (h *Handler) handleRestoreWorkspace(w http.ResponseWriter, r *http.Request) {
	if !h.requireRuntime(w, r) {
		return
	}
	p, ok := h.requireVerifiedMember(w, r)
	if !ok {
		return
	}
	if h.sessions.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "only the workspace owner can restore the workspace")
		return
	}
	var input restoreWorkspaceInput
	if !decodeStrictJSON(w, r, 4<<10, &input, "invalid restore request") {
		return
	}
	recovery := h.recoveryPort()
	if recovery == nil {
		httputil.WriteErr(w, http.StatusNotFound, "this workspace can no longer be restored")
		return
	}
	restored, err := recovery.RestoreWorkspaceForProfile(r.Context(), p.ID, p.Email, strings.TrimSpace(input.TenantID))
	if err != nil {
		var clientErr *erp.ClientError
		switch {
		case errors.Is(err, erp.ErrDeletedWorkspaceNotFound):
			httputil.WriteErr(w, http.StatusNotFound, "this workspace can no longer be restored")
		case errors.As(err, &clientErr) && clientErr.Status >= 400 && clientErr.Status < 500:
			httputil.WriteErr(w, clientErr.Status, clientErr.Message)
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "failed to restore ERP workspace")
		}
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, restored)
}

type acceptInvitationInput struct {
	InvitationID string `json:"invitationId"`
}

// handleAcceptInvitation joins the verified Pad member to the workspace a
// pending invitation names so the direct Pad-session workspace can open it.
func (h *Handler) handleAcceptInvitation(w http.ResponseWriter, r *http.Request) {
	if !h.requireRuntime(w, r) {
		return
	}
	p, ok := h.requireVerifiedMember(w, r)
	if !ok {
		return
	}
	var input acceptInvitationInput
	if !decodeStrictJSON(w, r, 4<<10, &input, "invalid invitation request") {
		return
	}
	if strings.TrimSpace(input.InvitationID) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "invitationId is required")
		return
	}
	res, err := h.runtime.AcceptInvitationForEmail(r.Context(), erp.AcceptInvitationRequest{
		ProfileID:    p.ID,
		Email:        p.Email,
		DisplayName:  p.DisplayName,
		InvitationID: strings.TrimSpace(input.InvitationID),
	})
	if err != nil {
		var clientErr *erp.ClientError
		switch {
		case errors.Is(err, erp.ErrInvitationNotFound):
			httputil.WriteErr(w, http.StatusNotFound, "this invitation is no longer valid")
		case errors.As(err, &clientErr) && clientErr.Status >= 400 && clientErr.Status < 500:
			httputil.WriteErr(w, clientErr.Status, clientErr.Message)
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "failed to accept ERP invitation")
		}
		return
	}
	writeInvitationAccepted(w, res)
}

// writeInvitationAccepted answers with where to open the workspace the member
// just joined. ERP links erp.workspace_members.user_id directly during acceptance.
func writeInvitationAccepted(w http.ResponseWriter, res *erp.AcceptInvitationResult) {
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, invitationAcceptedResponse{
		TenantID:  res.TenantID,
		CompanyID: res.CompanyID,
	})
}
