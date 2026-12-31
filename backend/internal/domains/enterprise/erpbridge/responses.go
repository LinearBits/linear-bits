package erpbridge

import (
	"time"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

type erpStatusResponse struct {
	Mounted             bool `json:"mounted"`
	Enabled             bool `json:"enabled"`
	SelfServeWorkspaces bool `json:"selfServeWorkspaces"`
	ModuleCount         int  `json:"moduleCount"`
}

type erpTenantSummary struct {
	Total        int `json:"total"`
	System       int `json:"system"`
	Personal     int `json:"personal"`
	Organization int `json:"organization"`
}

type erpAdminOverviewResponse struct {
	Mounted             bool                 `json:"mounted"`
	Enabled             bool                 `json:"enabled"`
	SelfServeWorkspaces bool                 `json:"selfServeWorkspaces"`
	CanManage           bool                 `json:"canManage"`
	IsPlatformOwner     bool                 `json:"isPlatformOwner"`
	Runtime             erp.RuntimeStatus    `json:"runtime"`
	Tenants             []erp.TenantOverview `json:"tenants"`
	TenantSummary       erpTenantSummary     `json:"tenantSummary"`
	TenantsAvailable    bool                 `json:"tenantsAvailable"`
	TenantsError        string               `json:"tenantsError,omitempty"`
}

type adminUserWorkspacesResponse struct {
	Workspaces         []adminWorkspaceDTO  `json:"workspaces"`
	PendingInvitations []adminInvitationDTO `json:"pendingInvitations"`
	EmailVerified      bool                 `json:"emailVerified"`
}

type certificationsResponse struct {
	Certifications []erp.EmployeeCertificationRecord `json:"certifications"`
}

type invitationByTokenResponse struct {
	TenantName   string    `json:"tenantName"`
	CompanyName  string    `json:"companyName"`
	InvitedEmail string    `json:"invitedEmail"`
	EmailMatches bool      `json:"emailMatches"`
	Status       string    `json:"status"`
	Role         string    `json:"role"`
	ExpiresAt    time.Time `json:"expiresAt"`
}

type importLearnCoursesResponse struct {
	Courses []erp.ImportedLearnCourse `json:"courses"`
	Missing []string                  `json:"missing"`
}

type provisionWorkspaceResponse struct {
	Workspace *erp.ProvisionWorkspaceResult `json:"workspace"`
}

type invitationAcceptedResponse struct {
	TenantID  string `json:"tenantId"`
	CompanyID string `json:"companyId"`
}
