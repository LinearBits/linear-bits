package app

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

func (h platformMCP) resources(ctx context.Context, p *identitykit.Profile) []mcp.Resource {
	on := func(key featureflags.Key) bool { return featureflags.Enabled(ctx, h.flags, key) }
	out := append([]mcp.Resource(nil), h.learnResources(ctx, p)...)

	if h.canvas != nil && on(featureflags.StudyCanvas) {
		out = append(out, mcp.Resource{
			URI:         "linearbits://workspace/canvases",
			Name:        "study_canvases",
			Title:       "Study canvases",
			Description: "Saved study canvases in your workspace.",
			MIMEType:    "application/json",
			Scope:       workspaceRead,
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				if !mcpSignedInProfile(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.canvas.ListCanvases(rCtx, p.ID, nil)
				if err != nil {
					return nil, err
				}
				raw, _ := json.MarshalIndent(map[string]any{"canvases": rows}, "", "  ")
				return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
			},
		})
	}

	if h.erp != nil && h.erp.Available(ctx) && (p == nil || (!p.IsAnonymous && p.EmailVerifiedAt != nil && strings.TrimSpace(p.Email) != "")) {
		out = append(out, mcp.Resource{
			URI:         "linearbits://erp/workspaces",
			Name:        "erp_workspaces",
			Title:       "ERP workspaces",
			Description: "ERP workspaces accessible to your verified account.",
			MIMEType:    "application/json",
			Scope:       erpRead,
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				if !mcpSignedInProfile(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.erp.MemberWorkspaces(rCtx, p.ID, p.Email)
				if err != nil {
					return nil, err
				}
				raw, _ := json.MarshalIndent(map[string]any{"workspaces": rows}, "", "  ")
				return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
			},
		})
	}
	return out
}

func (h platformMCP) resourceTemplates(ctx context.Context, p *identitykit.Profile) []mcp.ResourceTemplate {
	on := func(key featureflags.Key) bool { return featureflags.Enabled(ctx, h.flags, key) }
	out := append([]mcp.ResourceTemplate(nil), h.learnResourceTemplates(ctx, p)...)

	if h.canvas != nil && on(featureflags.StudyCanvas) {
		out = append(out, mcp.ResourceTemplate{
			URITemplate: "linearbits://workspace/canvas/{id}",
			Name:        "study_canvas",
			Title:       "Study canvas document",
			Description: "Title and document JSON of an owned study canvas.",
			MIMEType:    "application/json",
			Scope:       workspaceRead,
			Match:       func(uri string) bool { return strings.HasPrefix(uri, "linearbits://workspace/canvas/") },
			Read: func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
				if !mcpSignedInProfile(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				id := strings.TrimPrefix(uri, "linearbits://workspace/canvas/")
				c, err := h.canvas.GetCanvas(rCtx, id)
				if err != nil {
					return nil, err
				}
				if c == nil || c.OwnerProfileID == nil || *c.OwnerProfileID != p.ID {
					return nil, mcp.UserError("Canvas not found.")
				}
				raw, _ := json.MarshalIndent(map[string]any{
					"id": c.ID, "title": c.Title, "doc": c.Doc, "updatedAt": c.UpdatedAt,
				}, "", "  ")
				return &mcp.ResourceContents{URI: uri, MIMEType: "application/json", Text: string(raw)}, nil
			},
			Complete: func(rCtx context.Context, argName, val string) ([]string, error) {
				if argName != "id" || !mcpSignedInProfile(p) {
					return []string{}, nil
				}
				rows, err := h.canvas.ListCanvases(rCtx, p.ID, nil)
				if err != nil {
					//nolint:nilerr // autocomplete degrades to empty list on error
					return []string{}, nil
				}
				prefix := strings.ToLower(strings.TrimSpace(val))
				ids := make([]string, 0, len(rows))
				for _, row := range rows {
					id, _ := row["id"].(string)
					if id != "" && (prefix == "" || strings.Contains(strings.ToLower(id), prefix)) {
						ids = append(ids, id)
					}
				}
				return ids, nil
			},
		})
	}
	return out
}
