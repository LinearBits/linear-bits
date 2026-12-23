package app

import (
	"context"
	"errors"
	"slices"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

type erpEntityAccess interface {
	SupportsEntityAccess(context.Context) bool
	ListWorkspaceEntities(context.Context, string, string, string, string) ([]erp.ERPEntityDescriptor, error)
	DescribeWorkspaceEntity(context.Context, string, string, string, string, string) (*erp.ERPEntitySchema, error)
	ListWorkspaceRecords(context.Context, string, string, erp.ERPEntityListParams) (*erp.ERPEntityListResult, error)
	GetWorkspaceRecord(context.Context, string, string, string, string, string, string) (*erp.ERPEntityRecordResult, error)
	CreateWorkspaceRecord(context.Context, string, string, erp.ERPEntityWriteParams) (*erp.ERPEntityRecordResult, error)
	UpdateWorkspaceRecord(context.Context, string, string, erp.ERPEntityWriteParams) (*erp.ERPEntityRecordResult, error)
}

func erpUserError(err error) error {
	var clientErr *erp.ClientError
	if errors.As(err, &clientErr) && clientErr.Message != "" {
		return mcp.UserError(clientErr.Message)
	}
	return err
}

func (h platformMCP) erpEntityTools(ctx context.Context, p *jobcontract.Profile) []mcp.Tool {
	if h.erp == nil || !h.erp.Available(ctx) {
		return nil
	}
	if p != nil && (p.IsAnonymous || p.EmailVerifiedAt == nil || strings.TrimSpace(p.Email) == "") {
		return nil
	}
	ea, ok := h.erp.(erpEntityAccess)
	if !ok || !ea.SupportsEntityAccess(ctx) {
		return nil
	}

	tenantField := mcp.Text("Workspace tenant UUID from list_erp_workspaces.", 36)
	companyField := mcp.OptionalText("Optional company UUID from list_erp_workspaces (defaults to your workspace default company).", 36)
	entityField := mcp.Text("ERP entity name from list_erp_entities (e.g. Customer, SalesOrder, Invoice, Product, Employee, Ticket, Document).", 80)
	recordIDField := mcp.Text("Record ID.", 120)

	checkAuthAndTenant := func(args map[string]any) (tenantID, companyID string, err error) {
		if !mcpSignedInJob(p) {
			return "", "", mcp.UserError("Sign in required.")
		}
		if p.EmailVerifiedAt == nil || strings.TrimSpace(p.Email) == "" {
			return "", "", mcp.UserError("Verify your account email before accessing ERP.")
		}
		tenantID = mcpStringArg(args, "tenantId")
		if _, parseErr := database.ParseUUID(tenantID); parseErr != nil {
			return "", "", mcp.UserError("Use a tenant ID from list_erp_workspaces.")
		}
		companyID = mcpStringArg(args, "companyId")
		if companyID != "" {
			if _, parseErr := database.ParseUUID(companyID); parseErr != nil {
				return "", "", mcp.UserError("Invalid companyId.")
			}
		}
		return tenantID, companyID, nil
	}

	return []mcp.Tool{
		{
			Scope:       erpRead,
			Name:        "list_erp_entities",
			Title:       "List ERP entities",
			Description: "List enabled ERP entities visible to your company roles in a workspace, including canRead, canCreate, canEdit flags, and supported filter/sort fields.",
			InputSchema: mcp.Input(mcp.Fields{
				"tenantId":  tenantField,
				"companyId": companyField,
			}, "tenantId"),
			Annotations: mcp.ReadOnly(),
			Run: func(rCtx context.Context, args map[string]any) (any, error) {
				tenantID, companyID, err := checkAuthAndTenant(args)
				if err != nil {
					return nil, err
				}
				entities, err := ea.ListWorkspaceEntities(rCtx, p.ID, p.Email, tenantID, companyID)
				if err != nil {
					return nil, erpUserError(err)
				}
				return struct {
					TenantID  string                    `json:"tenantId"`
					CompanyID string                    `json:"companyId,omitempty"`
					Entities  []erp.ERPEntityDescriptor `json:"entities"`
				}{tenantID, companyID, entities}, nil
			},
		},
		{
			Scope:       erpRead,
			Name:        "describe_erp_entity",
			Title:       "Describe an ERP entity schema",
			Description: "Inspect columns, writable fields, restricted fields, allowed statuses, and lifecycle rules for an ERP entity before reading or writing records.",
			InputSchema: mcp.Input(mcp.Fields{
				"tenantId":  tenantField,
				"companyId": companyField,
				"entity":    entityField,
			}, "tenantId", "entity"),
			Annotations: mcp.ReadOnly(),
			Run: func(rCtx context.Context, args map[string]any) (any, error) {
				tenantID, companyID, err := checkAuthAndTenant(args)
				if err != nil {
					return nil, err
				}
				schema, err := ea.DescribeWorkspaceEntity(rCtx, p.ID, p.Email, tenantID, companyID, mcpStringArg(args, "entity"))
				if err != nil {
					return nil, erpUserError(err)
				}
				return schema, nil
			},
		},
		{
			Scope:       erpRead,
			Name:        "list_erp_records",
			Title:       "List ERP records",
			Description: "List or filter records for an ERP entity visible to your company roles. Supports pagination, search query, sort, and entity filter fields.",
			InputSchema: mcp.Input(mcp.Fields{
				"tenantId":  tenantField,
				"companyId": companyField,
				"entity":    entityField,
				"query":     mcp.OptionalText("Optional search text.", 200),
				"sort":      mcp.OptionalText("Optional sort column (prefix '-' for descending).", 60),
				"filters":   mcp.AnyObject("Optional key/value filters from list_erp_entities filterFields."),
				"limit":     mcp.Integer(1, 50),
				"offset":    mcp.Integer(0, 5000),
			}, "tenantId", "entity"),
			Annotations: mcp.ReadOnly(),
			Run: func(rCtx context.Context, args map[string]any) (any, error) {
				tenantID, companyID, err := checkAuthAndTenant(args)
				if err != nil {
					return nil, err
				}
				limit := 20
				if v, ok := args["limit"].(float64); ok {
					limit = max(1, min(int(v), 50))
				}
				offset := 0
				if v, ok := args["offset"].(float64); ok {
					offset = max(0, min(int(v), 5000))
				}
				filters, _ := args["filters"].(map[string]any)
				res, err := ea.ListWorkspaceRecords(rCtx, p.ID, p.Email, erp.ERPEntityListParams{
					TenantID:  tenantID,
					CompanyID: companyID,
					Entity:    mcpStringArg(args, "entity"),
					Query:     mcpStringArg(args, "query"),
					Sort:      mcpStringArg(args, "sort"),
					Filters:   filters,
					Limit:     limit,
					Offset:    offset,
				})
				if err != nil {
					return nil, erpUserError(err)
				}
				return res, nil
			},
		},
		{
			Scope:       erpRead,
			Name:        "get_erp_record",
			Title:       "Read an ERP record",
			Description: "Inspect one ERP record by entity name and record ID, strictly scoped to your company roles and field permissions.",
			InputSchema: mcp.Input(mcp.Fields{
				"tenantId":  tenantField,
				"companyId": companyField,
				"entity":    entityField,
				"id":        recordIDField,
			}, "tenantId", "entity", "id"),
			Annotations: mcp.ReadOnly(),
			Run: func(rCtx context.Context, args map[string]any) (any, error) {
				tenantID, companyID, err := checkAuthAndTenant(args)
				if err != nil {
					return nil, err
				}
				res, err := ea.GetWorkspaceRecord(rCtx, p.ID, p.Email, tenantID, companyID, mcpStringArg(args, "entity"), mcpStringArg(args, "id"))
				if err != nil {
					return nil, erpUserError(err)
				}
				return res, nil
			},
		},
		{
			Scope:       erpWrite,
			Name:        "create_erp_record",
			Title:       "Create an ERP record",
			Description: "Create a record for an ERP entity (Customer, SalesOrder, Invoice, Product, Employee, Ticket, Document, or any enabled entity from list_erp_entities). Enforces company RBAC, validation, hooks, lifecycle rules, and audit logs. Confirm details before calling.",
			InputSchema: mcp.Input(mcp.Fields{
				"tenantId":  tenantField,
				"companyId": companyField,
				"entity":    entityField,
				"data":      mcp.AnyObject("Field values for the new record (inspect describe_erp_entity first)."),
			}, "tenantId", "entity", "data"),
			Annotations: mcp.Hints{Destructive: false, Idempotent: false, OpenWorld: false},
			Run: func(rCtx context.Context, args map[string]any) (any, error) {
				tenantID, companyID, err := checkAuthAndTenant(args)
				if err != nil {
					return nil, err
				}
				data, _ := args["data"].(map[string]any)
				if len(data) == 0 {
					return nil, mcp.UserError("Provide a nonempty data object.")
				}
				res, err := ea.CreateWorkspaceRecord(rCtx, p.ID, p.Email, erp.ERPEntityWriteParams{
					TenantID:  tenantID,
					CompanyID: companyID,
					Entity:    mcpStringArg(args, "entity"),
					Data:      data,
				})
				if err != nil {
					return nil, erpUserError(err)
				}
				return res, nil
			},
		},
		{
			Scope:       erpWrite,
			Name:        "update_erp_record",
			Title:       "Update an ERP record",
			Description: "Update fields or allowed status on an existing ERP record (no hard deletes). Enforces row locking, company RBAC, lifecycle guards, validation, and audit logs. Confirm details before calling.",
			InputSchema: mcp.Input(mcp.Fields{
				"tenantId":  tenantField,
				"companyId": companyField,
				"entity":    entityField,
				"id":        recordIDField,
				"data":      mcp.AnyObject("Partial field values to update (inspect describe_erp_entity first)."),
			}, "tenantId", "entity", "id", "data"),
			Annotations: mcp.Hints{Destructive: false, Idempotent: true, OpenWorld: false},
			Run: func(rCtx context.Context, args map[string]any) (any, error) {
				tenantID, companyID, err := checkAuthAndTenant(args)
				if err != nil {
					return nil, err
				}
				data, _ := args["data"].(map[string]any)
				if len(data) == 0 {
					return nil, mcp.UserError("Provide a nonempty data object.")
				}
				res, err := ea.UpdateWorkspaceRecord(rCtx, p.ID, p.Email, erp.ERPEntityWriteParams{
					TenantID:  tenantID,
					CompanyID: companyID,
					Entity:    mcpStringArg(args, "entity"),
					ID:        mcpStringArg(args, "id"),
					Data:      data,
				})
				if err != nil {
					return nil, erpUserError(err)
				}
				return res, nil
			},
		},
	}
}

type mcpCompany struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

func mapERPCompanies(companies []erp.CompanySummary) []mcpCompany {
	if len(companies) == 0 {
		return nil
	}
	out := make([]mcpCompany, 0, len(companies))
	for _, c := range companies {
		if strings.TrimSpace(c.ID) == "" {
			continue
		}
		out = append(out, mcpCompany{ID: c.ID, Name: c.Name})
	}
	return slices.Clip(out)
}
