package erpcontract

import "context"

// ERPEntityDescriptor summarizes one ERP entity accessible to the caller in a
// workspace company, including RBAC action flags.
type ERPEntityDescriptor struct {
	Entity        string   `json:"entity"`
	Module        string   `json:"module,omitempty"`
	TenantScoped  bool     `json:"tenantScoped"`
	CompanyScoped bool     `json:"companyScoped"`
	Archivable    bool     `json:"archivable,omitempty"`
	Voidable      bool     `json:"voidable,omitempty"`
	SoftDeletable bool     `json:"softDeletable,omitempty"`
	CanRead       bool     `json:"canRead"`
	CanCreate     bool     `json:"canCreate"`
	CanEdit       bool     `json:"canEdit"`
	FilterFields  []string `json:"filterFields,omitempty"`
	SortFields    []string `json:"sortFields,omitempty"`
}

// ERPEntityColumn describes one column of an ERP entity table exposed to MCP.
type ERPEntityColumn struct {
	Name       string `json:"name"`
	DataType   string `json:"dataType"`
	Nullable   bool   `json:"nullable"`
	Default    string `json:"default,omitempty"`
	Writable   bool   `json:"writable"`
	Restricted bool   `json:"restricted,omitempty"`
}

// ERPEntitySchema describes an ERP entity's fields, constraints, and status rules.
type ERPEntitySchema struct {
	ERPEntityDescriptor
	ReadableFields   []string          `json:"readableFields,omitempty"`
	WritableFields   []string          `json:"writableFields,omitempty"`
	RestrictedFields []string          `json:"restrictedFields,omitempty"`
	InitialStatuses  []string          `json:"initialStatuses,omitempty"`
	HasLifecycleRule bool              `json:"hasLifecycleRule,omitempty"`
	Columns          []ERPEntityColumn `json:"columns,omitempty"`
	Notes            string            `json:"notes,omitempty"`
}

// ERPEntityListParams configures a paginated ERP entity listing.
type ERPEntityListParams struct {
	TenantID  string
	CompanyID string
	Entity    string
	Query     string
	Sort      string
	Filters   map[string]any
	Limit     int
	Offset    int
}

// ERPEntityListResult holds one page of RBAC-filtered ERP entity records.
type ERPEntityListResult struct {
	Entity    string           `json:"entity"`
	TenantID  string           `json:"tenantId"`
	CompanyID string           `json:"companyId"`
	Records   []map[string]any `json:"records"`
	Total     int64            `json:"total"`
	Limit     int              `json:"limit"`
	Offset    int              `json:"offset"`
}

// ERPEntityRecordResult holds a single RBAC-filtered ERP entity record.
type ERPEntityRecordResult struct {
	Entity    string         `json:"entity"`
	TenantID  string         `json:"tenantId"`
	CompanyID string         `json:"companyId"`
	Record    map[string]any `json:"record"`
}

// ERPEntityWriteParams carries a create or partial update payload for an ERP entity.
type ERPEntityWriteParams struct {
	TenantID  string
	CompanyID string
	Entity    string
	ID        string
	Data      map[string]any
}

// EntityAccessPort is an optional extension interface implemented by embedded
// ERP runtimes to expose RBAC-scoped entity discovery, reads, creates, and
// updates (no hard deletes) to the LinearBits MCP host.
type EntityAccessPort interface {
	ListWorkspaceEntities(ctx context.Context, profileID, verifiedEmail, tenantID, companyID string) ([]ERPEntityDescriptor, error)
	DescribeWorkspaceEntity(ctx context.Context, profileID, verifiedEmail, tenantID, companyID, entity string) (*ERPEntitySchema, error)
	ListWorkspaceRecords(ctx context.Context, profileID, verifiedEmail string, params ERPEntityListParams) (*ERPEntityListResult, error)
	GetWorkspaceRecord(ctx context.Context, profileID, verifiedEmail, tenantID, companyID, entity, id string) (*ERPEntityRecordResult, error)
	CreateWorkspaceRecord(ctx context.Context, profileID, verifiedEmail string, params ERPEntityWriteParams) (*ERPEntityRecordResult, error)
	UpdateWorkspaceRecord(ctx context.Context, profileID, verifiedEmail string, params ERPEntityWriteParams) (*ERPEntityRecordResult, error)
}
