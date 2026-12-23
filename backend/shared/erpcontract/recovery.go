package erpcontract

import (
	"context"
	"errors"
	"time"
)

// ErrDeletedWorkspaceNotFound says there is no deleted workspace of that id the
// member may restore.
var ErrDeletedWorkspaceNotFound = errors.New("erp deleted workspace not found")

// WorkspaceRecoveryPort is a Runtime whose owners can bring back a workspace
// they deleted. A deleted workspace refuses every sign-in, so its owner reaches
// it from their list of workspaces. The host asks for this with a type
// assertion: a runtime without it offers no restore.
type WorkspaceRecoveryPort interface {
	// DeletedWorkspacesForProfile lists the deleted workspaces the member owned
	// and can still restore.
	DeletedWorkspacesForProfile(ctx context.Context, profileID, verifiedEmail string) ([]DeletedWorkspace, error)
	// RestoreWorkspaceForProfile brings one of them back as it was.
	RestoreWorkspaceForProfile(ctx context.Context, profileID, verifiedEmail, tenantID string) (*RestoredWorkspace, error)
}

// DeletedWorkspace is a workspace its owner can restore until RestoreUntil.
type DeletedWorkspace struct {
	TenantID     string    `json:"tenantId"`
	TenantName   string    `json:"tenantName"`
	DeletedAt    time.Time `json:"deletedAt"`
	RestoreUntil time.Time `json:"restoreUntil"`
}

// RestoredWorkspace is a workspace that is open again. LostHost is the web
// address another workspace took in the meantime; it came back without one.
type RestoredWorkspace struct {
	TenantID   string `json:"tenantId"`
	TenantName string `json:"tenantName"`
	LostHost   string `json:"lostHost,omitempty"`
}
