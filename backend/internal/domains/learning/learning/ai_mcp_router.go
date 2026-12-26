package learning

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"sort"
	"strings"
	"sync"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

const (
	initialCoachToolBudget = 24
	maxLiveCoachTools      = 48

	metaDiscoverTools = "discover_mcp_tools"
	metaListResources = "list_mcp_resources"
	metaReadResource  = "read_mcp_resource"
	metaListPrompts   = "list_mcp_prompts"
	metaGetPrompt     = "get_mcp_prompt"
)

func classifyCoachToolDomain(t LearningAIMCPTool) string {
	if t.Source != "" && t.Source != "linearbits" {
		return "external"
	}
	name := strings.ToLower(t.Name)
	switch {
	case name == "search" || name == "fetch":
		return "connector"
	case strings.Contains(name, "profile"):
		return "profile"
	case strings.Contains(name, "_erp_") || strings.HasPrefix(name, "search_erp"):
		return "erp"
	case strings.Contains(name, "job") || strings.Contains(name, "application") ||
		strings.Contains(name, "match") || strings.Contains(name, "resume") ||
		strings.Contains(name, "cover_letter") || strings.Contains(name, "contact") ||
		strings.Contains(name, "pipeline") || strings.Contains(name, "autopilot") ||
		strings.Contains(name, "credit") || strings.Contains(name, "unread_mail") ||
		strings.Contains(name, "setup_status") || strings.Contains(name, "follow_up") ||
		name == "get_preferences" || name == "list_answers":
		return "jobs"
	case strings.Contains(name, "canvas") || strings.Contains(name, "booking") ||
		strings.Contains(name, "availability") || strings.Contains(name, "ticket") ||
		name == "search_workspace":
		return "workspace"
	default:
		return "learn"
	}
}

var coachContextCoreTools = map[string][]string{
	"learn": {
		"get_my_profile", "search_learning", "get_learning_progress", "get_course_evidence",
		"get_problem", "get_lesson", "get_skill_mastery", "list_study_plans", "create_study_plan",
		"save_problem_bookmark", "search", "fetch",
	},
	"jobs": {
		"get_my_profile", "get_pipeline_summary", "list_applications", "get_application",
		"list_matches", "get_preferences", "get_credits", "list_resumes", "list_unread_mail",
		"create_application", "update_application", "log_follow_up", "search", "fetch",
	},
	"erp": {
		"get_my_profile", "list_erp_workspaces", "search_erp", "list_erp_entities",
		"describe_erp_entity", "list_erp_records", "get_erp_record", "create_erp_record",
		"update_erp_record", "search", "fetch",
	},
	"workspace": {
		"get_my_profile", "search_workspace", "list_canvases", "get_canvas", "create_canvas",
		"append_canvas_note", "list_bookings", "get_availability", "list_tickets", "search", "fetch",
	},
	"general": {
		"get_my_profile", "search", "fetch", "search_learning", "get_learning_progress",
		"get_skill_mastery", "list_study_plans", "list_canvases", "get_pipeline_summary",
		"list_applications", "list_erp_workspaces", "search_erp", "list_bookings", "get_availability",
	},
}

func coachDomainKeywords(text string) []string {
	lower := strings.ToLower(text)
	var tokens []string
	var cur strings.Builder
	flush := func() {
		if cur.Len() >= 3 {
			tok := cur.String()
			if !slices.Contains(tokens, tok) {
				tokens = append(tokens, tok)
			}
		}
		cur.Reset()
	}
	for _, r := range lower {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			cur.WriteRune(r)
		} else {
			flush()
		}
	}
	flush()
	return tokens
}

func normalizeCoachContextKind(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "learn", "lesson", "problem", "checkpoint", "course":
		return "learn"
	case "jobs", "job", "resume", "application":
		return "jobs"
	case "erp", "workspace_erp", "commerce", "finance":
		return "erp"
	case "workspace", "canvas", "collab", "interview", "booking", "calendar":
		return "workspace"
	default:
		return "general"
	}
}

type coachToolRouter struct {
	bridge       LearningAIMCPBridge
	extBridge    LearningAIMCPExtendedBridge
	owner        *identitykit.Profile
	catalog      []LearningAIMCPTool
	allByName    map[string]LearningAIMCPTool
	mu           sync.Mutex
	loaded       map[string]bool
	loadedOrder  []string
	hasResources bool
	hasPrompts   bool
	domainCounts map[string]int
}

func newCoachToolRouter(
	ctx context.Context,
	bridge LearningAIMCPBridge,
	owner *identitykit.Profile,
	contextKind string,
	queryText string,
	pinnedToolNames []string,
) (*coachToolRouter, error) {
	catalog, err := bridge.CoachTools(ctx, owner)
	if err != nil {
		return nil, err
	}
	ext, _ := bridge.(LearningAIMCPExtendedBridge)
	r := &coachToolRouter{
		bridge:       bridge,
		extBridge:    ext,
		owner:        owner,
		catalog:      catalog,
		allByName:    make(map[string]LearningAIMCPTool, len(catalog)),
		loaded:       map[string]bool{},
		domainCounts: map[string]int{},
	}
	for _, t := range catalog {
		r.allByName[t.QualifiedName] = t
		r.domainCounts[classifyCoachToolDomain(t)]++
	}
	if ext != nil {
		if res, rErr := ext.CoachResources(ctx, owner); rErr == nil && len(res) > 0 {
			r.hasResources = true
		}
		if prs, pErr := ext.CoachPrompts(ctx, owner); pErr == nil && len(prs) > 0 {
			r.hasPrompts = true
		}
	}

	// 1. Always load any tool already used in the conversation thread so resume turns stay valid.
	for _, name := range pinnedToolNames {
		if _, ok := r.allByName[name]; ok {
			r.addLoadedLocked(name, maxLiveCoachTools)
		}
	}

	// 2. Score every authorized tool against context kind and prompt keywords.
	normCtx := normalizeCoachContextKind(contextKind)
	preferred := coachContextCoreTools[normCtx]
	keywords := coachDomainKeywords(queryText)

	type scored struct {
		tool  LearningAIMCPTool
		score int
	}
	ranked := make([]scored, 0, len(catalog))
	for _, t := range catalog {
		score := 0
		domain := classifyCoachToolDomain(t)
		if t.Name == "get_my_profile" || t.Name == "search" || t.Name == "fetch" {
			score += 90
		}
		if slices.Contains(preferred, t.Name) {
			score += 60
		}
		if domain == normCtx {
			score += 25
		}
		if domain == "external" {
			score += 15
		}
		haystack := strings.ToLower(t.Name + " " + t.ServerName + " " + domain + " " + t.Description)
		for _, kw := range keywords {
			if strings.Contains(haystack, kw) {
				score += 20
			}
			// Domain hint boosts for natural language queries across products.
			if (kw == "job" || kw == "jobs" || kw == "resume" || kw == "interview" || kw == "application" || kw == "applications" || kw == "recruiter" || kw == "match" || kw == "matches" || kw == "cover" || kw == "pipeline" || kw == "followup") && domain == "jobs" {
				score += 35
			}
			if (kw == "erp" || kw == "invoice" || kw == "invoices" || kw == "customer" || kw == "customers" || kw == "order" || kw == "orders" || kw == "product" || kw == "products" || kw == "employee" || kw == "payroll" || kw == "inventory" || kw == "sales" || kw == "shop") && domain == "erp" {
				score += 35
			}
			if (kw == "canvas" || kw == "canvases" || kw == "booking" || kw == "bookings" || kw == "calendar" || kw == "schedule" || kw == "availability" || kw == "ticket" || kw == "tickets") && domain == "workspace" {
				score += 35
			}
			if (kw == "course" || kw == "courses" || kw == "lesson" || kw == "problem" || kw == "study" || kw == "plan" || kw == "bookmark" || kw == "skill" || kw == "mastery" || kw == "credential" || kw == "progress") && domain == "learn" {
				score += 35
			}
		}
		ranked = append(ranked, scored{tool: t, score: score})
	}
	sort.SliceStable(ranked, func(i, j int) bool {
		if ranked[i].score != ranked[j].score {
			return ranked[i].score > ranked[j].score
		}
		if ranked[i].tool.ReadOnly != ranked[j].tool.ReadOnly {
			return ranked[i].tool.ReadOnly
		}
		return ranked[i].tool.QualifiedName < ranked[j].tool.QualifiedName
	})
	for _, entry := range ranked {
		if len(r.loadedOrder) >= initialCoachToolBudget {
			break
		}
		r.addLoadedLocked(entry.tool.QualifiedName, initialCoachToolBudget)
	}
	return r, nil
}

func (r *coachToolRouter) addLoadedLocked(qualifiedName string, capLimit int) bool {
	if r.loaded[qualifiedName] || len(r.loadedOrder) >= capLimit {
		return false
	}
	r.loaded[qualifiedName] = true
	r.loadedOrder = append(r.loadedOrder, qualifiedName)
	return true
}

func (r *coachToolRouter) isMetaTool(name string) bool {
	switch name {
	case metaDiscoverTools, metaListResources, metaReadResource, metaListPrompts, metaGetPrompt:
		return true
	default:
		return false
	}
}

func (r *coachToolRouter) lookupTool(qualifiedName string) (LearningAIMCPTool, bool) {
	t, ok := r.allByName[qualifiedName]
	return t, ok
}

func (r *coachToolRouter) hasToolsOrMeta() bool {
	return len(r.catalog) > 0 || r.hasResources || r.hasPrompts
}

func (r *coachToolRouter) resolveServerName(ctx context.Context, source string) string {
	src := strings.TrimSpace(source)
	if src == "" || src == "linearbits" {
		return "LinearBits"
	}
	if r.extBridge != nil {
		if srvs, err := r.extBridge.CoachExternalServers(ctx, r.owner); err == nil {
			for _, srv := range srvs {
				if srv.ID == src && strings.TrimSpace(srv.Name) != "" {
					return srv.Name
				}
			}
		}
	}
	for _, t := range r.catalog {
		if t.Source == src && strings.TrimSpace(t.ServerName) != "" {
			return t.ServerName
		}
	}
	return "External MCP"
}

func (r *coachToolRouter) domainSummary() string {
	keys := make([]string, 0, len(r.domainCounts))
	for k := range r.domainCounts {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, fmt.Sprintf("%s:%d", k, r.domainCounts[k]))
	}
	return strings.Join(parts, ", ")
}

func (r *coachToolRouter) definitions() []resumeopenai.ToolDefinition {
	r.mu.Lock()
	defer r.mu.Unlock()
	defs := make([]resumeopenai.ToolDefinition, 0, len(r.loadedOrder)+5)
	for _, qname := range r.loadedOrder {
		t, ok := r.allByName[qname]
		if !ok {
			continue
		}
		defs = append(defs, resumeopenai.ToolDefinition{
			Name:        t.QualifiedName,
			Description: "[" + t.ServerName + "] " + t.Description,
			Parameters:  t.InputSchema,
		})
	}
	if len(r.catalog) > 0 {
		defs = append(defs, resumeopenai.ToolDefinition{
			Name: metaDiscoverTools,
			Description: fmt.Sprintf(
				"Search and load additional LinearBits or connected external MCP tools into this conversation (%d total tools across %s). Call this when a needed tool is not yet in your tool list.",
				len(r.catalog), r.domainSummary(),
			),
			Parameters: json.RawMessage(`{"type":"object","properties":{"query":{"type":"string","description":"Keyword or tool purpose to search for."},"domain":{"type":"string","enum":["all","profile","learn","workspace","erp","jobs","external","connector"],"description":"Optional domain filter."}}}`),
		})
	}
	if r.hasResources {
		defs = append(defs,
			resumeopenai.ToolDefinition{
				Name:        metaListResources,
				Description: "List readable MCP resources and URI templates (learning progress, study plans, canvases, ERP workspaces, Jobs pipeline, external server resources).",
				Parameters:  json.RawMessage(`{"type":"object","properties":{"domain":{"type":"string","description":"Optional filter keyword."}}}`),
			},
			resumeopenai.ToolDefinition{
				Name:        metaReadResource,
				Description: "Read one MCP resource URI from LinearBits (auto-runs) or an enabled external MCP server (asks user confirmation first).",
				Parameters:  json.RawMessage(`{"type":"object","properties":{"source":{"type":"string","description":"Server source ID ('linearbits' or external server ID)."},"uri":{"type":"string","description":"Exact resource URI to read."}},"required":["uri"]}`),
			},
		)
	}
	if r.hasPrompts {
		defs = append(defs,
			resumeopenai.ToolDefinition{
				Name:        metaListPrompts,
				Description: "List reusable MCP prompt templates across LinearBits Learn, Jobs, and connected external servers.",
				Parameters:  json.RawMessage(`{"type":"object","properties":{}}`),
			},
			resumeopenai.ToolDefinition{
				Name:        metaGetPrompt,
				Description: "Render a LinearBits MCP prompt template with optional arguments.",
				Parameters:  json.RawMessage(`{"type":"object","properties":{"source":{"type":"string"},"name":{"type":"string"},"arguments":{"type":"object","additionalProperties":{"type":"string"}}},"required":["name"]}`),
			},
		)
	}
	return defs
}

func (r *coachToolRouter) exec(ctx context.Context, call resumeopenai.ToolCallRequest) (resumeopenai.ToolCallOutcome, error) {
	args := map[string]any{}
	if trimmed := bytes.TrimSpace(call.Arguments); len(trimmed) > 0 {
		if err := json.Unmarshal(trimmed, &args); err != nil || args == nil {
			return resumeopenai.ToolCallOutcome{ //nolint:nilerr // malformed tool args are surfaced to the model as a tool error
				Content: "Invalid tool arguments JSON: expected a JSON object",
				IsError: true,
			}, nil
		}
	}

	switch call.Name {
	case metaDiscoverTools:
		return r.execDiscover(args), nil
	case metaListResources:
		return r.execListResources(ctx, args), nil
	case metaReadResource:
		return r.execReadResource(ctx, call, args), nil
	case metaListPrompts:
		return r.execListPrompts(ctx), nil
	case metaGetPrompt:
		return r.execGetPrompt(ctx, args), nil
	}

	meta, ok := r.lookupTool(call.Name)
	if !ok {
		return resumeopenai.ToolCallOutcome{Content: "Unknown tool: " + call.Name, IsError: true}, nil
	}
	res, err := r.bridge.ExecuteCoachTool(ctx, r.owner, meta.Source, meta.Name, args, false)
	if err != nil {
		return resumeopenai.ToolCallOutcome{Content: err.Error(), IsError: true}, nil //nolint:nilerr // bridge errors are surfaced to the model as a tool error
	}
	if res.RequiresConfirmation {
		return resumeopenai.ToolCallOutcome{
			PendingConfirmation: &resumeopenai.PendingToolConfirmation{
				ToolCallID: call.ID,
				Name:       call.Name,
				Arguments:  call.Arguments,
			},
		}, nil
	}
	if res.Text != "" {
		return resumeopenai.ToolCallOutcome{Content: res.Text, IsError: res.IsError}, nil
	}
	return resumeopenai.ToolCallOutcome{Content: string(res.Output), IsError: res.IsError}, nil
}

func (r *coachToolRouter) execDiscover(args map[string]any) resumeopenai.ToolCallOutcome {
	query, _ := args["query"].(string)
	domain, _ := args["domain"].(string)
	domain = strings.ToLower(strings.TrimSpace(domain))
	if domain == "" {
		domain = "all"
	}
	keywords := coachDomainKeywords(query)

	type match struct {
		tool   LearningAIMCPTool
		domain string
		score  int
	}
	var matches []match
	for _, t := range r.catalog {
		d := classifyCoachToolDomain(t)
		if domain != "all" && d != domain {
			continue
		}
		score := 0
		if len(keywords) == 0 {
			score = 1
		} else {
			haystack := strings.ToLower(t.Name + " " + t.ServerName + " " + d + " " + t.Description)
			for _, kw := range keywords {
				if strings.Contains(haystack, kw) {
					score += 10
				}
			}
		}
		if score > 0 {
			matches = append(matches, match{tool: t, domain: d, score: score})
		}
	}
	sort.SliceStable(matches, func(i, j int) bool {
		if matches[i].score != matches[j].score {
			return matches[i].score > matches[j].score
		}
		return matches[i].tool.QualifiedName < matches[j].tool.QualifiedName
	})

	r.mu.Lock()
	items := make([]map[string]any, 0, min(len(matches), 16))
	for _, m := range matches {
		if len(items) >= 16 {
			break
		}
		loaded := r.loaded[m.tool.QualifiedName]
		if !loaded {
			loaded = r.addLoadedLocked(m.tool.QualifiedName, maxLiveCoachTools)
		}
		items = append(items, map[string]any{
			"qualifiedName": m.tool.QualifiedName,
			"domain":        m.domain,
			"serverName":    m.tool.ServerName,
			"name":          m.tool.Name,
			"readOnly":      m.tool.ReadOnly,
			"loadedForCall": loaded,
			"description":   clipUTF8(m.tool.Description, 180),
		})
	}
	r.mu.Unlock()

	raw, _ := json.Marshal(map[string]any{
		"totalAuthorizedTools": len(r.catalog),
		"domains":              r.domainCounts,
		"matched":              items,
		"note":                 "Tools with loadedForCall=true are now directly callable in your next turn.",
	})
	return resumeopenai.ToolCallOutcome{Content: string(raw)}
}

func (r *coachToolRouter) execListResources(ctx context.Context, args map[string]any) resumeopenai.ToolCallOutcome {
	if r.extBridge == nil {
		return resumeopenai.ToolCallOutcome{Content: `{"resources":[]}`}
	}
	list, err := r.extBridge.CoachResources(ctx, r.owner)
	if err != nil {
		return resumeopenai.ToolCallOutcome{Content: err.Error(), IsError: true}
	}
	filter, _ := args["domain"].(string)
	filter = strings.ToLower(strings.TrimSpace(filter))
	var out []LearningAIMCPResource
	for _, res := range list {
		if filter != "" && !strings.Contains(strings.ToLower(res.URI+" "+res.Name+" "+res.Description+" "+res.ServerName), filter) {
			continue
		}
		out = append(out, res)
	}
	raw, _ := json.Marshal(map[string]any{"resources": out})
	return resumeopenai.ToolCallOutcome{Content: string(raw)}
}

func (r *coachToolRouter) execReadResource(ctx context.Context, call resumeopenai.ToolCallRequest, args map[string]any) resumeopenai.ToolCallOutcome {
	if r.extBridge == nil {
		return resumeopenai.ToolCallOutcome{Content: "MCP resources are unavailable.", IsError: true}
	}
	source, _ := args["source"].(string)
	source = strings.TrimSpace(source)
	if source == "" {
		source = "linearbits"
	}
	uri, _ := args["uri"].(string)
	uri = strings.TrimSpace(uri)
	if uri == "" {
		return resumeopenai.ToolCallOutcome{Content: "uri is required", IsError: true}
	}
	res, err := r.extBridge.ReadCoachResource(ctx, r.owner, source, uri, false)
	if err != nil {
		return resumeopenai.ToolCallOutcome{Content: err.Error(), IsError: true}
	}
	if res.RequiresConfirmation {
		return resumeopenai.ToolCallOutcome{
			PendingConfirmation: &resumeopenai.PendingToolConfirmation{
				ToolCallID: call.ID,
				Name:       metaReadResource,
				Arguments:  call.Arguments,
			},
		}
	}
	return resumeopenai.ToolCallOutcome{Content: res.Text, IsError: res.IsError}
}

func (r *coachToolRouter) execListPrompts(ctx context.Context) resumeopenai.ToolCallOutcome {
	if r.extBridge == nil {
		return resumeopenai.ToolCallOutcome{Content: `{"prompts":[]}`}
	}
	list, err := r.extBridge.CoachPrompts(ctx, r.owner)
	if err != nil {
		return resumeopenai.ToolCallOutcome{Content: err.Error(), IsError: true}
	}
	raw, _ := json.Marshal(map[string]any{"prompts": list})
	return resumeopenai.ToolCallOutcome{Content: string(raw)}
}

func (r *coachToolRouter) execGetPrompt(ctx context.Context, args map[string]any) resumeopenai.ToolCallOutcome {
	if r.extBridge == nil {
		return resumeopenai.ToolCallOutcome{Content: "MCP prompts are unavailable.", IsError: true}
	}
	source, _ := args["source"].(string)
	name, _ := args["name"].(string)
	pArgs := map[string]string{}
	if rawArgs, ok := args["arguments"].(map[string]any); ok {
		for k, v := range rawArgs {
			if s, ok := v.(string); ok {
				pArgs[k] = s
			}
		}
	}
	rendered, err := r.extBridge.GetCoachPrompt(ctx, r.owner, strings.TrimSpace(source), strings.TrimSpace(name), pArgs)
	if err != nil {
		return resumeopenai.ToolCallOutcome{Content: err.Error(), IsError: true}
	}
	return resumeopenai.ToolCallOutcome{Content: rendered}
}
