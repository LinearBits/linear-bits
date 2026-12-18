package mcp

import (
	"net/http"
	"slices"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

const (
	serverCardSchemaURL = "https://static.modelcontextprotocol.io/schemas/server-card/v1.json"
	canonicalServerName = "com.linearbits/linearbits"
	serverCardSummary   = "AI-ready access to LinearBits learning progress, coding problems, study plans, workspace canvases, ERP, and Jobs."
)

type serverCardIcon struct {
	Src      string   `json:"src"`
	MIMEType string   `json:"mimeType"`
	Sizes    []string `json:"sizes,omitempty"`
}

type serverCardHeader struct {
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
	Required    bool   `json:"required"`
}

type serverCardRemote struct {
	Type    string             `json:"type"`
	URL     string             `json:"url"`
	Headers []serverCardHeader `json:"headers,omitempty"`
}

type serverCardToolSummary struct {
	Name        string     `json:"name"`
	Title       string     `json:"title,omitempty"`
	Description string     `json:"description"`
	Scope       string     `json:"scope,omitempty"`
	Annotations mcp.Hints  `json:"annotations"`
	InputSchema mcp.Schema `json:"inputSchema"`
}

type serverCardResourceSummary struct {
	URI         string `json:"uri"`
	Name        string `json:"name"`
	Title       string `json:"title,omitempty"`
	Description string `json:"description,omitempty"`
	MIMEType    string `json:"mimeType,omitempty"`
	Scope       string `json:"scope,omitempty"`
}

type serverCardTemplateSummary struct {
	URITemplate string `json:"uriTemplate"`
	Name        string `json:"name"`
	Title       string `json:"title,omitempty"`
	Description string `json:"description,omitempty"`
	MIMEType    string `json:"mimeType,omitempty"`
	Scope       string `json:"scope,omitempty"`
}

type serverCardPromptSummary struct {
	Name        string               `json:"name"`
	Title       string               `json:"title,omitempty"`
	Description string               `json:"description,omitempty"`
	Arguments   []mcp.PromptArgument `json:"arguments,omitempty"`
}

type serverCardResponse struct {
	Schema            string                      `json:"$schema"`
	Name              string                      `json:"name"`
	Title             string                      `json:"title"`
	Version           string                      `json:"version"`
	Description       string                      `json:"description"`
	WebsiteURL        string                      `json:"websiteUrl"`
	DocumentationURL  string                      `json:"documentationUrl"`
	Icons             []serverCardIcon            `json:"icons"`
	Repository        map[string]string           `json:"repository"`
	ProtocolVersions  []string                    `json:"protocolVersions"`
	Remotes           []serverCardRemote          `json:"remotes"`
	Authentication    map[string]any              `json:"authentication"`
	Capabilities      map[string]any              `json:"capabilities"`
	Scopes            []ScopeInfo                 `json:"scopes"`
	Tools             []serverCardToolSummary     `json:"tools"`
	Resources         []serverCardResourceSummary `json:"resources"`
	ResourceTemplates []serverCardTemplateSummary `json:"resourceTemplates"`
	Prompts           []serverCardPromptSummary   `json:"prompts"`
}

// handleServerCard serves the public MCP Server Card (SEP-2127 / Smithery / directories)
// at /.well-known/mcp/server-card.json and /.well-known/mcp.json.
func (h *Handler) handleServerCard(w http.ResponseWriter, r *http.Request) {
	apiBase := h.apiBaseURL(r)
	appBase := h.appBaseURL(r)
	ctx := r.Context()

	var cat Catalog
	if h.svc != nil && h.svc.catalog != nil {
		cat = h.svc.catalog(ctx, nil)
	}
	supported := h.svc.memberScopes(ctx, nil)
	scopes := make([]ScopeInfo, 0, len(supported))
	for _, info := range ScopeCatalog() {
		if slices.Contains(supported, info.Scope) {
			scopes = append(scopes, info)
		}
	}

	tools := make([]serverCardToolSummary, 0, len(cat.Tools))
	for _, t := range cat.Tools {
		tools = append(tools, serverCardToolSummary{
			Name:        t.Name,
			Title:       t.Title,
			Description: t.Description,
			Scope:       t.Scope,
			Annotations: t.Annotations,
			InputSchema: t.InputSchema,
		})
	}
	resources := make([]serverCardResourceSummary, 0, len(cat.Resources))
	for _, res := range cat.Resources {
		resources = append(resources, serverCardResourceSummary{
			URI:         res.URI,
			Name:        res.Name,
			Title:       res.Title,
			Description: res.Description,
			MIMEType:    res.MIMEType,
			Scope:       res.Scope,
		})
	}
	templates := make([]serverCardTemplateSummary, 0, len(cat.ResourceTemplates))
	for _, tpl := range cat.ResourceTemplates {
		templates = append(templates, serverCardTemplateSummary{
			URITemplate: tpl.URITemplate,
			Name:        tpl.Name,
			Title:       tpl.Title,
			Description: tpl.Description,
			MIMEType:    tpl.MIMEType,
			Scope:       tpl.Scope,
		})
	}
	prompts := make([]serverCardPromptSummary, 0, len(cat.Prompts))
	for _, pr := range cat.Prompts {
		prompts = append(prompts, serverCardPromptSummary{
			Name:        pr.Name,
			Title:       pr.Title,
			Description: pr.Description,
			Arguments:   pr.Arguments,
		})
	}

	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Cache-Control", "public, max-age=300")
	httputil.WriteJSON(w, http.StatusOK, serverCardResponse{
		Schema:           serverCardSchemaURL,
		Name:             canonicalServerName,
		Title:            "LinearBits",
		Version:          mcp.ServerVersion,
		Description:      serverCardSummary,
		WebsiteURL:       appBase,
		DocumentationURL: appBase + "/mcp",
		Icons: []serverCardIcon{
			{Src: appBase + "/brand-mark.svg", MIMEType: "image/svg+xml", Sizes: []string{"any"}},
			{Src: appBase + "/apple-touch-icon.png", MIMEType: "image/png", Sizes: []string{"180x180"}},
		},
		Repository: map[string]string{
			"url":    "https://github.com/LinearBits/linear-mcp",
			"source": "github",
		},
		ProtocolVersions: mcp.SupportedProtocolVersions(),
		Remotes: []serverCardRemote{
			{
				Type: "streamable-http",
				URL:  apiBase + "/api/mcp",
				Headers: []serverCardHeader{
					{
						Name:        "Authorization",
						Description: "OAuth 2.1 Bearer access token or scoped Personal Access Token (lb_pat_...).",
						Required:    false,
					},
				},
			},
		},
		Authentication: map[string]any{
			"required":                  true,
			"schemes":                   []string{"oauth2", "bearer"},
			"protectedResourceMetadata": apiBase + "/.well-known/oauth-protected-resource/api/mcp",
			"authorizationServer":       apiBase + "/.well-known/oauth-authorization-server",
			"scopesSupported":           supported,
		},
		Capabilities: map[string]any{
			"tools":       map[string]any{},
			"resources":   map[string]any{},
			"prompts":     map[string]any{},
			"completions": map[string]any{},
			"logging":     map[string]any{},
		},
		Scopes:            scopes,
		Tools:             tools,
		Resources:         resources,
		ResourceTemplates: templates,
		Prompts:           prompts,
	})
}

// handleRegistryAuth serves the Official MCP Registry HTTP domain-verification proof
// (e.g. `v=MCPv1; k=ed25519; p=<base64>`) at /.well-known/mcp-registry-auth when configured.
func (h *Handler) handleRegistryAuth(w http.ResponseWriter, _ *http.Request) {
	if h.svc == nil || h.svc.registryAuth == "" {
		http.NotFound(w, nil)
		return
	}
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=300")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(h.svc.registryAuth + "\n"))
}
