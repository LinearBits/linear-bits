package app

import (
	"context"
	"encoding/json"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	hostmcp "github.com/LinearBits/linear-bits/internal/domains/enterprise/mcp"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

const (
	profileRead    = hostmcp.ScopeProfileRead
	learnRead      = hostmcp.ScopeLearnRead
	learnWrite     = hostmcp.ScopeLearnWrite
	workspaceRead  = hostmcp.ScopeWorkspaceRead
	workspaceWrite = hostmcp.ScopeWorkspaceWrite
	erpRead        = hostmcp.ScopeERPRead
	erpWrite       = hostmcp.ScopeERPWrite
)

type mcpContentGate interface {
	ItemLockedForProfile(ctx context.Context, p *identitykit.Profile, item *content.ContentItem) bool
	ProblemLockedForProfile(ctx context.Context, p *identitykit.Profile, problemID string) bool
	GateProblemForProfile(ctx context.Context, p *identitykit.Profile, prob *content.ContentProblem) *content.ContentProblem
}

// Keep host tools on the same authenticated transport without giving a
// product access to another product's database or a caller's HTTP session.
type platformMCP struct {
	appURL string
	flags  featureflags.Gate
	search interface {
		SearchKinds(context.Context, string, string, int, []string) ([]search.Hit, error)
	}
	learning interface {
		ListEnrollments(context.Context, string, int) ([]learning.EnrollmentDTO, error)
		CourseEvidence(context.Context, string, string) (learning.CourseEvidence, error)
	}
	learningExtra interface {
		SkillMastery(context.Context, string, int) ([]learning.SkillMasteryStat, error)
		ApplyBookmarkDelta(context.Context, string, []string, []string) ([]string, error)
	}
	content interface {
		ContentCatalog(context.Context) ([]content.ContentCourse, error)
		PublicContentItemByID(context.Context, string) (*content.ContentItem, error)
		ContentProblemByIDWithSecrets(context.Context, string, bool) (*content.ContentProblem, error)
	}
	contentGate mcpContentGate
	prep        interface {
		ListPrepPlans(context.Context, string) ([]prep.PrepPlanSummary, error)
		GetPrepPlan(context.Context, string, string) (*prep.PrepPlan, error)
		CreatePrepPlan(context.Context, string, string, string, *string, json.RawMessage, []string) (*prep.PrepPlan, error)
	}
	canvas interface {
		ListCanvases(context.Context, string, *canvas.CanvasCursor) ([]map[string]any, error)
		GetCanvas(context.Context, string) (*canvas.Canvas, error)
		CreateCanvas(context.Context, string, string, json.RawMessage, *string) (string, time.Time, error)
		UpdateCanvas(context.Context, string, string, json.RawMessage, *string, *string, *time.Time) (time.Time, bool, error)
	}
	calendly interface {
		ListBookings(context.Context, string) ([]calendly.Booking, error)
	}
	openTimes interface {
		OpenTimes(context.Context, string, calendly.OpenTimesQuery) (*calendly.OpenTimes, error)
	}
	feedback interface {
		ListForProfile(context.Context, string, int) ([]feedback.Item, error)
	}
	credentials interface {
		List(context.Context, string) ([]credential.Credential, error)
	}
	profileSettings interface {
		GetProfileSettings(context.Context, string) (json.RawMessage, error)
	}
	entitlements interface {
		Resolve(context.Context, entitlementkit.ResolveOptions) (*entitlementkit.Resolved, error)
	}
	erp interface {
		Available(context.Context) bool
		MemberWorkspaces(context.Context, string, string) ([]erp.WorkspaceSummary, error)
		SearchWorkspaceEntities(context.Context, string, string, string, string, int) ([]erp.ERPSearchHit, error)
	}
	jobs *jobsBridge
}

func wireMCP(hub *jobsBridge, host platformMCP) {
	if hub != nil {
		if connector, ok := hub.rt.(jobcontract.MCPConnector); ok {
			connector.SetMCPProvider(host.tools)
		}
	}
}

func dedupeCatalog(cat hostmcp.Catalog) hostmcp.Catalog {
	seenTools := make(map[string]struct{}, len(cat.Tools))
	tools := make([]mcp.Tool, 0, len(cat.Tools))
	for _, t := range cat.Tools {
		if _, dup := seenTools[t.Name]; dup {
			continue
		}
		seenTools[t.Name] = struct{}{}
		tools = append(tools, t)
	}
	seenRes := make(map[string]struct{}, len(cat.Resources))
	resources := make([]mcp.Resource, 0, len(cat.Resources))
	for _, r := range cat.Resources {
		if _, dup := seenRes[r.URI]; dup {
			continue
		}
		seenRes[r.URI] = struct{}{}
		resources = append(resources, r)
	}
	seenTpls := make(map[string]struct{}, len(cat.ResourceTemplates))
	tpls := make([]mcp.ResourceTemplate, 0, len(cat.ResourceTemplates))
	for _, tpl := range cat.ResourceTemplates {
		if _, dup := seenTpls[tpl.URITemplate]; dup {
			continue
		}
		seenTpls[tpl.URITemplate] = struct{}{}
		tpls = append(tpls, tpl)
	}
	seenPrompts := make(map[string]struct{}, len(cat.Prompts))
	prompts := make([]mcp.Prompt, 0, len(cat.Prompts))
	for _, pr := range cat.Prompts {
		if _, dup := seenPrompts[pr.Name]; dup {
			continue
		}
		seenPrompts[pr.Name] = struct{}{}
		prompts = append(prompts, pr)
	}
	return hostmcp.Catalog{
		Tools:             tools,
		Resources:         resources,
		ResourceTemplates: tpls,
		Prompts:           prompts,
	}
}

func (h platformMCP) catalog(ctx context.Context, p *identitykit.Profile) hostmcp.Catalog {
	jp := profileToContract(p)
	cat := hostmcp.Catalog{
		Tools:             h.tools(ctx, jp),
		Resources:         h.resources(ctx, p),
		ResourceTemplates: h.resourceTemplates(ctx, p),
		Prompts:           h.prompts(ctx, p),
	}
	if h.jobs != nil && h.jobs.Mounted() {
		if contributor, ok := h.jobs.rt.(jobcontract.MCPHostContributor); ok {
			jobsDiscovery := featureflags.Enabled(ctx, h.flags, featureflags.Jobs) &&
				featureflags.Enabled(ctx, h.flags, featureflags.JobsConnectors)
			if (jp == nil && jobsDiscovery) || (jp != nil && contributor.MCPConnectorAllowed(ctx, jp)) {
				jobsCat := contributor.MCPContribution(ctx, jp)
				cat.Tools = append(cat.Tools, jobsCat.Tools...)
				cat.Resources = append(cat.Resources, jobsCat.Resources...)
				cat.ResourceTemplates = append(cat.ResourceTemplates, jobsCat.ResourceTemplates...)
				cat.Prompts = append(cat.Prompts, jobsCat.Prompts...)
			}
		}
	}
	return withUsablePrompts(dedupeCatalog(cat))
}

// withUsablePrompts drops prompts whose tools are switched off. The MCP server
// checks this again with scopes, but AI Coach, the playground and the public
// server card list the catalog as it is.
func withUsablePrompts(cat hostmcp.Catalog) hostmcp.Catalog {
	names := make(map[string]struct{}, len(cat.Tools))
	for _, t := range cat.Tools {
		names[t.Name] = struct{}{}
	}
	cat.Prompts = slices.DeleteFunc(cat.Prompts, func(pr mcp.Prompt) bool {
		return slices.ContainsFunc(pr.Requires, func(name string) bool {
			_, ok := names[name]
			return !ok
		})
	})
	return cat
}

func mcpSignedInProfile(p *identitykit.Profile) bool {
	return p != nil && !p.IsAnonymous && p.AccountStatus != "suspended"
}

func mcpSignedInJob(p *jobcontract.Profile) bool {
	return p != nil && !p.IsAnonymous
}

// A nil member is used only to advertise supported scopes during discovery.
// The actual list and each call resolve flags and verification status afresh.
func (h platformMCP) tools(ctx context.Context, p *jobcontract.Profile) []mcp.Tool {
	on := func(key featureflags.Key) bool { return featureflags.Enabled(ctx, h.flags, key) }
	var tools []mcp.Tool
	add := func(scope, name, title, description string, input mcp.Schema, run func(context.Context, map[string]any) (any, error)) {
		tools = append(tools, mcp.Tool{Scope: scope, Name: name, Title: title, Description: description,
			InputSchema: input, Annotations: mcp.ReadOnly(), Run: run})
	}
	limit := mcp.Integer(1, 25)
	query := mcp.Text("Search terms.", 200)
	query.MinLength = 2
	page := mcp.Input(mcp.Fields{"limit": limit})
	if h.learning != nil && on(featureflags.Learn) {
		add(learnRead, "get_learning_progress", "Review course progress",
			"List recent course enrollments, recorded progress from 0 to 1 and last items. Use get_course_evidence to check remaining requirements.",
			page, func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.learning.ListEnrollments(ctx, p.ID, mcpLimit(args))
				return struct {
					Courses []learning.EnrollmentDTO `json:"courses"`
				}{rows}, err
			})
		add(learnRead, "get_course_evidence", "Check course requirements",
			"Check server-verified course completion and the first remaining lessons, checkpoints and problems. Use an ID from get_learning_progress or search_learning.",
			mcp.Input(mcp.Fields{"courseId": mcp.Text("LinearBits course ID.", 200), "limit": limit}, "courseId"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				id := itemalias.CanonicalCourse(mcpStringArg(args, "courseId"))
				if id == "" {
					return nil, mcp.UserError("Provide a course ID.")
				}
				ev, err := h.learning.CourseEvidence(ctx, p.ID, id)
				if err != nil {
					return nil, err
				}
				if len(ev.Items) == 0 {
					return nil, mcp.UserError("No requirements found. Check the course ID.")
				}
				out := courseChecklist{CourseID: ev.CourseID, Complete: ev.Complete, Required: len(ev.Items), Next: []learning.CourseEvidenceItem{}}
				for _, item := range ev.Items {
					if item.Complete {
						out.Completed++
					} else if len(out.Next) < mcpLimit(args) {
						out.Next = append(out.Next, item)
					}
				}
				return out, nil
			})
		if h.credentials != nil && on(featureflags.Credentials) {
			add(learnRead, "list_credentials", "List earned credentials",
				"Find issued, unrevoked credentials and their verification links, newest first.", page,
				func(ctx context.Context, args map[string]any) (any, error) {
					if !mcpSignedInJob(p) {
						return nil, mcp.UserError("Sign in required.")
					}
					rows, err := h.credentials.List(ctx, p.ID)
					if err != nil {
						return nil, err
					}
					items := []earnedCredential{}
					for _, c := range rows {
						if c.Status != credential.StatusIssued || c.RevokedAt != nil || c.ProfileID != p.ID {
							continue
						}
						items = append(items, earnedCredential{c.SubjectKind, c.SubjectID, c.IssuedAt, c.VerifyPath})
						if len(items) == mcpLimit(args) {
							break
						}
					}
					return struct {
						Credentials []earnedCredential `json:"credentials"`
					}{items}, nil
				})
		}
	}

	if h.search != nil && on(featureflags.GlobalSearch) {
		// Filter in SQL before ranking and again at the result boundary. Never
		// include private subtitles, room codes or arbitrary module search hits.
		for _, group := range []struct {
			scope, name, title string
			sources            []searchSource
		}{
			{learnRead, "search_learning", "Search learning materials", []searchSource{
				{featureflags.Learn, []string{"course", "lesson", "problem"}},
				{featureflags.Articles, []string{"article"}},
				{featureflags.Plans, []string{"plan"}},
			}},
			{workspaceRead, "search_workspace", "Search my workspace", []searchSource{
				{featureflags.StudyCanvas, []string{"canvas", "room"}},
				{featureflags.Interview, []string{"interview", "booking"}},
				{featureflags.Feedback, []string{"ticket"}},
			}},
		} {
			var kinds []string
			for _, source := range group.sources {
				if on(source.flag) {
					kinds = append(kinds, source.kinds...)
				}
			}
			if len(kinds) == 0 {
				continue
			}
			schema := mcp.Input(mcp.Fields{"query": query, "kind": mcp.Choice(kinds...), "limit": limit}, "query")
			add(group.scope, group.name, group.title, "Find matching titles and IDs by kind. Available kinds include "+strings.Join(kinds, ", ")+".", schema,
				func(ctx context.Context, args map[string]any) (any, error) {
					if !mcpSignedInJob(p) {
						return nil, mcp.UserError("Sign in required.")
					}
					selected := kinds
					if kind := mcpStringArg(args, "kind"); kind != "" {
						selected = []string{kind}
					}
					q := mcpStringArg(args, "query")
					if q == "" {
						return nil, mcp.UserError("Provide a search query.")
					}
					rows, err := h.search.SearchKinds(ctx, p.ID, q, mcpLimit(args), selected)
					if err != nil {
						return nil, err
					}
					items := []mcpHit{}
					for _, hit := range rows {
						if !slices.Contains(selected, hit.Kind) {
							continue
						}
						item := mcpHit{Kind: hit.Kind, ID: hit.ID, Title: hit.Title}
						if hit.Kind != "room" {
							item.Path = localMCPPath(hit.URL)
						}
						items = append(items, item)
						if len(items) == mcpLimit(args) {
							break
						}
					}
					return mcpResults{items}, nil
				})
		}
	}

	if h.erp != nil && h.erp.Available(ctx) && (p == nil || (!p.IsAnonymous && p.EmailVerifiedAt != nil && strings.TrimSpace(p.Email) != "")) {
		add(erpRead, "list_erp_workspaces", "List ERP workspaces",
			"Find workspaces available to your verified account and the tenant IDs required by search_erp.", page,
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.erp.MemberWorkspaces(ctx, p.ID, p.Email)
				if err != nil {
					return nil, err
				}
				items := []mcpWorkspace{}
				for _, ws := range rows {
					items = append(items, mcpWorkspace{
						TenantID:         ws.TenantID,
						Name:             ws.TenantName,
						Role:             ws.Role,
						Path:             localMCPPath(ws.LaunchPath),
						DefaultCompanyID: ws.DefaultCompanyID,
						Companies:        mapERPCompanies(ws.Companies),
					})
					if len(items) == mcpLimit(args) {
						break
					}
				}
				return struct {
					Workspaces []mcpWorkspace `json:"workspaces"`
				}{items}, nil
			})
		if on(featureflags.GlobalSearch) {
			add(erpRead, "search_erp", "Search ERP records",
				"Find records visible to your company roles in one workspace, including customers, products, orders, invoices and documents. Choose a tenant from list_erp_workspaces.",
				mcp.Input(mcp.Fields{"tenantId": mcp.Text("Workspace UUID.", 36), "query": query, "limit": limit}, "tenantId", "query"),
				func(ctx context.Context, args map[string]any) (any, error) {
					if !mcpSignedInJob(p) {
						return nil, mcp.UserError("Sign in required.")
					}
					tenant := mcpStringArg(args, "tenantId")
					if _, err := database.ParseUUID(tenant); err != nil {
						return nil, mcp.UserError("Use a tenant ID from list_erp_workspaces.")
					}
					q := mcpStringArg(args, "query")
					if q == "" {
						return nil, mcp.UserError("Provide a search query.")
					}
					rows, err := h.erp.SearchWorkspaceEntities(ctx, p.ID, p.Email, tenant, q, mcpLimit(args))
					if err != nil {
						return nil, err
					}
					items := []mcpHit{}
					for _, hit := range rows {
						if hit.TenantID != tenant {
							continue
						}
						items = append(items, mcpHit{Kind: hit.Kind, ID: hit.ID, Title: hit.Title, Path: localMCPPath(hit.URL), TenantID: hit.TenantID, CompanyID: hit.CompanyID})
						if len(items) == mcpLimit(args) {
							break
						}
					}
					return mcpResults{items}, nil
				})
		}
	}

	tools = append(tools, h.profileTools(ctx, p)...)
	tools = append(tools, h.erpEntityTools(ctx, p)...)
	tools = append(tools, h.extendedLearnAndWorkspaceTools(ctx, p)...)
	tools = append(tools, h.connectorSearchAndFetchTools(ctx, p)...)
	return tools
}

func mcpStringArg(args map[string]any, key string) string {
	s, _ := args[key].(string)
	return strings.TrimSpace(s)
}

func mcpLimit(args map[string]any) int {
	if limit, ok := args["limit"].(float64); ok {
		return max(1, min(int(limit), 25))
	}
	return 10
}

func (h platformMCP) absURL(path string) string {
	local := localMCPPath(path)
	base := strings.TrimRight(strings.TrimSpace(h.appURL), "/")
	if base == "" {
		base = strings.TrimRight(strings.TrimSpace(config.LoadOrigins().AppURL), "/")
	}
	if base == "" {
		base = "https://linearbits.com"
	}
	if local == "" {
		return base
	}
	return base + local
}

func localMCPPath(path string) string {
	u, err := url.Parse(path)
	if err != nil || !strings.HasPrefix(u.Path, "/") || strings.HasPrefix(u.Path, "//") || strings.Contains(u.Path, "\\") || u.IsAbs() || u.Host != "" {
		return ""
	}
	return path
}

type searchSource struct {
	flag  featureflags.Key
	kinds []string
}
type mcpHit struct {
	Kind      string `json:"kind"`
	ID        string `json:"id"`
	Title     string `json:"title"`
	Path      string `json:"path,omitempty"`
	TenantID  string `json:"tenantId,omitempty"`
	CompanyID string `json:"companyId,omitempty"`
}
type mcpResults struct {
	Results []mcpHit `json:"results"`
}
type mcpWorkspace struct {
	TenantID         string       `json:"tenantId"`
	Name             string       `json:"name"`
	Role             string       `json:"role"`
	Path             string       `json:"path,omitempty"`
	DefaultCompanyID string       `json:"defaultCompanyId,omitempty"`
	Companies        []mcpCompany `json:"companies,omitempty"`
}
type courseChecklist struct {
	CourseID  string                        `json:"courseId"`
	Complete  bool                          `json:"complete"`
	Required  int                           `json:"required"`
	Completed int                           `json:"completed"`
	Next      []learning.CourseEvidenceItem `json:"next"`
}
type earnedCredential struct {
	Kind       string    `json:"kind"`
	SubjectID  string    `json:"subjectId"`
	IssuedAt   time.Time `json:"issuedAt"`
	VerifyPath string    `json:"verifyPath"`
}
