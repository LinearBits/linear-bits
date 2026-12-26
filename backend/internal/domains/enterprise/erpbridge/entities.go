package erpbridge

import (
	"context"
	"strings"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

func (h *Handler) entityPort(ctx context.Context, profileID, verifiedEmail string) (erp.EntityAccessPort, bool) {
	if !h.Available(ctx) || strings.TrimSpace(profileID) == "" || strings.TrimSpace(verifiedEmail) == "" {
		return nil, false
	}
	if h.sessions != nil && h.sessions.IsImpersonating(ctx) {
		return nil, false
	}
	port, ok := h.runtime.(erp.EntityAccessPort)
	return port, ok
}

// SupportsEntityAccess reports whether the mounted ERP runtime exposes entity
// discovery, read, create, and update operations for MCP.
func (h *Handler) SupportsEntityAccess(ctx context.Context) bool {
	if !h.Available(ctx) {
		return false
	}
	_, ok := h.runtime.(erp.EntityAccessPort)
	return ok
}

// ListWorkspaceEntities lists enabled, RBAC-accessible ERP entities in a company.
func (h *Handler) ListWorkspaceEntities(ctx context.Context, profileID, verifiedEmail, tenantID, companyID string) ([]erp.ERPEntityDescriptor, error) {
	port, ok := h.entityPort(ctx, profileID, verifiedEmail)
	if !ok {
		return nil, ErrUnavailable
	}
	return port.ListWorkspaceEntities(h.withSignIn(ctx), profileID, verifiedEmail, tenantID, companyID)
}

// DescribeWorkspaceEntity describes one ERP entity's fields, constraints, and status rules.
func (h *Handler) DescribeWorkspaceEntity(ctx context.Context, profileID, verifiedEmail, tenantID, companyID, entity string) (*erp.ERPEntitySchema, error) {
	port, ok := h.entityPort(ctx, profileID, verifiedEmail)
	if !ok {
		return nil, ErrUnavailable
	}
	return port.DescribeWorkspaceEntity(h.withSignIn(ctx), profileID, verifiedEmail, tenantID, companyID, entity)
}

// ListWorkspaceRecords lists paginated, RBAC-filtered records for one ERP entity.
func (h *Handler) ListWorkspaceRecords(ctx context.Context, profileID, verifiedEmail string, params erp.ERPEntityListParams) (*erp.ERPEntityListResult, error) {
	port, ok := h.entityPort(ctx, profileID, verifiedEmail)
	if !ok {
		return nil, ErrUnavailable
	}
	return port.ListWorkspaceRecords(h.withSignIn(ctx), profileID, verifiedEmail, params)
}

// GetWorkspaceRecord returns one RBAC-filtered ERP record.
func (h *Handler) GetWorkspaceRecord(ctx context.Context, profileID, verifiedEmail, tenantID, companyID, entity, id string) (*erp.ERPEntityRecordResult, error) {
	port, ok := h.entityPort(ctx, profileID, verifiedEmail)
	if !ok {
		return nil, ErrUnavailable
	}
	return port.GetWorkspaceRecord(h.withSignIn(ctx), profileID, verifiedEmail, tenantID, companyID, entity, id)
}

// CreateWorkspaceRecord creates an ERP record through the member's RBAC and validation rules.
func (h *Handler) CreateWorkspaceRecord(ctx context.Context, profileID, verifiedEmail string, params erp.ERPEntityWriteParams) (*erp.ERPEntityRecordResult, error) {
	port, ok := h.entityPort(ctx, profileID, verifiedEmail)
	if !ok {
		return nil, ErrUnavailable
	}
	return port.CreateWorkspaceRecord(h.withSignIn(ctx), profileID, verifiedEmail, params)
}

// UpdateWorkspaceRecord updates an ERP record through the member's RBAC and validation rules.
func (h *Handler) UpdateWorkspaceRecord(ctx context.Context, profileID, verifiedEmail string, params erp.ERPEntityWriteParams) (*erp.ERPEntityRecordResult, error) {
	port, ok := h.entityPort(ctx, profileID, verifiedEmail)
	if !ok {
		return nil, ErrUnavailable
	}
	return port.UpdateWorkspaceRecord(h.withSignIn(ctx), profileID, verifiedEmail, params)
}
