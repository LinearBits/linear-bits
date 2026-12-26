package mcp

import (
	"context"
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

const (
	ScopeProfileRead      = "profile:read"
	ScopeLearnRead        = "learn:read"
	ScopeLearnWrite       = "learn:write"
	ScopeWorkspaceRead    = "workspace:read"
	ScopeWorkspaceWrite   = "workspace:write"
	ScopeERPRead          = "erp:read"
	ScopeERPWrite         = "erp:write"
	ScopeJobsRead         = "jobs:read"
	ScopeJobsWrite        = "jobs:write"
	ScopeJobsPrivateRead  = "jobs:private:read"
	ScopeJobsPrivateWrite = "jobs:private:write"
)

// ScopeInfo describes one LinearBits MCP permission scope for consent and UI.
type ScopeInfo struct {
	Scope       string `json:"scope"`
	Label       string `json:"label"`
	Detail      string `json:"detail"`
	Category    string `json:"category"`
	IsWrite     bool   `json:"isWrite"`
	ImpliesRead string `json:"impliesRead,omitempty"`
}

// ScopeCatalog returns the canonical LinearBits MCP scopes in display order.
func ScopeCatalog() []ScopeInfo {
	return []ScopeInfo{
		{
			Scope:    ScopeProfileRead,
			Label:    "Read Profile",
			Detail:   "Read your LinearBits account profile (name, email, verification status, account ID, roles, plan, entitlements, and safe preferences). Also unlocks contact details on get_resume when paired with jobs:read.",
			Category: "Account",
		},
		{
			Scope:    ScopeLearnRead,
			Label:    "Read Learn",
			Detail:   "Search and read courses, lessons, problems, articles, study plans, learning progress, skill mastery, and earned credentials.",
			Category: "Learn",
		},
		{
			Scope:       ScopeLearnWrite,
			Label:       "Write Learn",
			Detail:      "Create study plans and bookmark or unbookmark problems.",
			Category:    "Learn",
			IsWrite:     true,
			ImpliesRead: ScopeLearnRead,
		},
		{
			Scope:    ScopeWorkspaceRead,
			Label:    "Read Workspace",
			Detail:   "Search and inspect study canvases, rooms, interviews, bookings, open booking times, and support tickets.",
			Category: "Workspace",
		},
		{
			Scope:       ScopeWorkspaceWrite,
			Label:       "Write Workspace",
			Detail:      "Create study canvases and append notes to canvases.",
			Category:    "Workspace",
			IsWrite:     true,
			ImpliesRead: ScopeWorkspaceRead,
		},
		{
			Scope:    ScopeERPRead,
			Label:    "Read ERP",
			Detail:   "List verified ERP workspaces, browse enabled entities and schemas, search records, and inspect records visible to your company roles.",
			Category: "ERP",
		},
		{
			Scope:       ScopeERPWrite,
			Label:       "Write ERP",
			Detail:      "Create and update ERP records (including finance, sales, inventory, HR, CRM, tickets, and documents) visible to your company roles. No hard deletes.",
			Category:    "ERP",
			IsWrite:     true,
			ImpliesRead: ScopeERPRead,
		},
		{
			Scope:    ScopeJobsRead,
			Label:    "Read Jobs",
			Detail:   "Search jobs and read matches, applications, follow-ups, contacts, timelines, reminders, résumés, cover letters, preferences, credits, and unread mail summaries.",
			Category: "Jobs",
		},
		{
			Scope:       ScopeJobsWrite,
			Label:       "Act in Jobs",
			Detail:      "Add external applications, update application stages/details/notes/follow-ups, log outside follow-up outreach, manage contacts and reminders, save jobs, approve or decline matches (starts AI Apply and spends one credit), and pause legacy matching.",
			Category:    "Jobs",
			IsWrite:     true,
			ImpliesRead: ScopeJobsRead,
		},
	}
}

// Catalog holds the per-request MCP tools, resources, templates, and prompts
// contributed by the host and embedded vertical runtimes.
type Catalog struct {
	Tools             []mcp.Tool
	Resources         []mcp.Resource
	ResourceTemplates []mcp.ResourceTemplate
	Prompts           []mcp.Prompt
}

// CatalogProvider builds the request-scoped Catalog for a member (or nil for public scope discovery).
type CatalogProvider func(ctx context.Context, p *identitykit.Profile) Catalog

// ConnectorAccessChecker optionally restricts a member from MCP access (e.g. Jobs preview checks).
type ConnectorAccessChecker func(ctx context.Context, p *identitykit.Profile) bool

// OAuthClient is a dynamically registered (DCR) or metadata-discovered (CIMD) OAuth client.
type OAuthClient struct {
	ClientID                string     `json:"client_id"`
	ClientName              string     `json:"client_name"`
	RedirectURIs            []string   `json:"redirect_uris"`
	ClientKind              string     `json:"client_kind,omitempty"`
	TokenEndpointAuthMethod string     `json:"token_endpoint_auth_method,omitempty"`
	ClientSecretHash        string     `json:"-"`
	MetadataURL             string     `json:"metadata_url,omitempty"`
	LogoURI                 string     `json:"logo_uri,omitempty"`
	ClientURI               string     `json:"client_uri,omitempty"`
	RefreshedAt             *time.Time `json:"-"`
	ScopesSupported         []string   `json:"scopes_supported,omitempty"`
}

// ConnectedApp is an active OAuth grant held by a member.
type ConnectedApp struct {
	ClientID    string     `json:"clientId"`
	ClientName  string     `json:"clientName"`
	ClientKind  string     `json:"clientKind,omitempty"`
	ClientURI   string     `json:"clientUri,omitempty"`
	Scopes      []string   `json:"scopes"`
	ConnectedAt time.Time  `json:"connectedAt"`
	LastUsedAt  *time.Time `json:"lastUsedAt,omitempty"`
}

// PersonalToken is a scoped Personal Access Token (`lb_pat_...`) for CLI/IDE MCP clients.
type PersonalToken struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	TokenPrefix string     `json:"tokenPrefix"`
	Scopes      []string   `json:"scopes"`
	ExpiresAt   *time.Time `json:"expiresAt,omitempty"`
	LastUsedAt  *time.Time `json:"lastUsedAt,omitempty"`
	CreatedAt   time.Time  `json:"createdAt"`
}

// ExternalServer is a user-configured external Streamable HTTP MCP server.
type ExternalServer struct {
	ID              string           `json:"id"`
	Name            string           `json:"name"`
	EndpointURL     string           `json:"endpointUrl"`
	AuthType        string           `json:"authType"`
	SecretHint      string           `json:"secretHint,omitempty"`
	Enabled         bool             `json:"enabled"`
	AllowInCoach    bool             `json:"allowInCoach"`
	CachedTools     []mcp.RemoteTool `json:"tools"`
	CachedResources []mcp.Resource   `json:"resources"`
	CachedPrompts   []mcp.Prompt     `json:"prompts"`
	ServerInfo      map[string]any   `json:"serverInfo,omitempty"`
	LastStatus      string           `json:"lastStatus,omitempty"`
	LastError       string           `json:"lastError,omitempty"`
	LastSyncedAt    *time.Time       `json:"lastSyncedAt,omitempty"`
	CreatedAt       time.Time        `json:"createdAt"`
	UpdatedAt       time.Time        `json:"updatedAt"`
}

type externalServerWithSecret struct {
	ExternalServer
	SecretEnc []byte
}

// AuditEntry is a persisted MCP RPC audit event (without arguments or sensitive payloads).
type AuditEntry struct {
	ID           string    `json:"id"`
	Direction    string    `json:"direction"`
	ActorName    string    `json:"actorName"`
	Method       string    `json:"method"`
	Target       string    `json:"target"`
	Scope        string    `json:"scope,omitempty"`
	OK           bool      `json:"ok"`
	ErrorCode    int       `json:"errorCode,omitempty"`
	ErrorSummary string    `json:"errorSummary,omitempty"`
	DurationMs   int       `json:"durationMs"`
	CreatedAt    time.Time `json:"createdAt"`
}

// TokenGrant is the authenticated identity & scope set for an incoming bearer token.
type TokenGrant struct {
	Kind      string // "oauth" or "pat"
	TokenID   string
	ProfileID string
	ClientID  string
	ActorName string
	Scopes    []string
}

// CoachToolSpec describes a tool (internal or external) available to AI Coach.
type CoachToolSpec struct {
	QualifiedName string          `json:"qualifiedName"`
	Source        string          `json:"source"` // "linearbits" or external server ID
	ServerName    string          `json:"serverName"`
	Name          string          `json:"name"`
	Title         string          `json:"title,omitempty"`
	Description   string          `json:"description"`
	InputSchema   json.RawMessage `json:"inputSchema"`
	ReadOnly      bool            `json:"readOnly"`
	Destructive   bool            `json:"destructive"`
}

// CoachToolInvocation is the result of invoking a tool from AI Coach.
type CoachToolInvocation struct {
	QualifiedName        string          `json:"qualifiedName"`
	Source               string          `json:"source"`
	ServerName           string          `json:"serverName"`
	Name                 string          `json:"name"`
	ReadOnly             bool            `json:"readOnly"`
	RequiresConfirmation bool            `json:"requiresConfirmation,omitempty"`
	Output               json.RawMessage `json:"output,omitempty"`
	Text                 string          `json:"text,omitempty"`
	IsError              bool            `json:"isError,omitempty"`
}

// CoachResourceSpec describes a readable MCP resource or URI template exposed to AI Coach.
type CoachResourceSpec struct {
	Source      string `json:"source"`
	ServerName  string `json:"serverName"`
	URI         string `json:"uri"`
	IsTemplate  bool   `json:"isTemplate,omitempty"`
	Name        string `json:"name"`
	Title       string `json:"title,omitempty"`
	Description string `json:"description"`
	MIMEType    string `json:"mimeType,omitempty"`
}

// CoachPromptSpec describes a reusable MCP prompt exposed to AI Coach.
type CoachPromptSpec struct {
	Source      string               `json:"source"`
	ServerName  string               `json:"serverName"`
	Name        string               `json:"name"`
	Title       string               `json:"title,omitempty"`
	Description string               `json:"description"`
	Arguments   []mcp.PromptArgument `json:"arguments,omitempty"`
}

// CoachExternalServerSummary exposes non-secret status metadata for external MCP servers enabled in Coach.
type CoachExternalServerSummary struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	Status        string `json:"status,omitempty"`
	ToolCount     int    `json:"toolCount"`
	ResourceCount int    `json:"resourceCount"`
	PromptCount   int    `json:"promptCount"`
}
