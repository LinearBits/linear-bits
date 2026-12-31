//go:build no_learn

package app

import (
	"context"
	"encoding/json"

	"github.com/LinearBits/linear-bits/internal/app/internalapi"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/learncontract/httpport"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

type mcpLearnFields struct {
	fedLearn *httpport.BridgeClient
}

func newMCPLearnFields(_ *database.DB, learn *serviceLearnFields, fed *internalapi.Federation) mcpLearnFields {
	var client *httpport.BridgeClient
	if learn != nil && learn.fedLearn != nil {
		client = learn.fedLearn
	} else if fed != nil && fed.Learn != nil {
		client = fed.Learn
	}
	return mcpLearnFields{fedLearn: client}
}

func learnToolScope(name string) string {
	switch name {
	case "save_problem_bookmark", "create_study_plan":
		return learnWrite
	default:
		return learnRead
	}
}

func (h platformMCP) learnTools(ctx context.Context, p *jobcontract.Profile) []mcp.Tool {
	if h.fedLearn == nil {
		return nil
	}
	profileID := ""
	if p != nil && !p.IsAnonymous {
		profileID = p.ID
	}
	scopes := []string{learnRead, learnWrite}
	contrib, err := h.fedLearn.MCPDiscover(ctx, profileID, scopes)
	if err != nil {
		return nil
	}
	out := make([]mcp.Tool, 0, len(contrib.Tools))
	for _, rt := range contrib.Tools {
		tool := rt
		var schema mcp.Schema
		_ = json.Unmarshal(tool.InputSchema, &schema)
		out = append(out, mcp.Tool{
			Scope:       learnToolScope(tool.Name),
			Name:        tool.Name,
			Title:       tool.Title,
			Description: tool.Description,
			InputSchema: schema,
			Annotations: tool.Annotations,
			Run: func(callCtx context.Context, args map[string]any) (any, error) {
				res, callErr := h.fedLearn.MCPCallTool(callCtx, profileID, scopes, tool.Name, args)
				if callErr != nil {
					return nil, callErr
				}
				if res.StructuredContent != nil {
					return res.StructuredContent, nil
				}
				if len(res.Content) > 0 {
					return res.Content[0].Text, nil
				}
				return map[string]any{}, nil
			},
		})
	}
	return out
}

func (h platformMCP) learnResources(ctx context.Context, p *identitykit.Profile) []mcp.Resource {
	if h.fedLearn == nil {
		return nil
	}
	profileID := ""
	if mcpSignedInProfile(p) {
		profileID = p.ID
	}
	scopes := []string{learnRead}
	contrib, err := h.fedLearn.MCPDiscover(ctx, profileID, scopes)
	if err != nil {
		return nil
	}
	out := make([]mcp.Resource, 0, len(contrib.Resources))
	for _, res := range contrib.Resources {
		r := res
		r.Scope = learnRead
		r.Read = func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
			return h.fedLearn.MCPReadResource(rCtx, profileID, scopes, uri)
		}
		out = append(out, r)
	}
	return out
}

func (h platformMCP) learnResourceTemplates(ctx context.Context, p *identitykit.Profile) []mcp.ResourceTemplate {
	if h.fedLearn == nil {
		return nil
	}
	profileID := ""
	if mcpSignedInProfile(p) {
		profileID = p.ID
	}
	scopes := []string{learnRead}
	contrib, err := h.fedLearn.MCPDiscover(ctx, profileID, scopes)
	if err != nil {
		return nil
	}
	out := make([]mcp.ResourceTemplate, 0, len(contrib.ResourceTemplates))
	for _, tpl := range contrib.ResourceTemplates {
		t := tpl
		t.Scope = learnRead
		t.Read = func(rCtx context.Context, uri string) (*mcp.ResourceContents, error) {
			return h.fedLearn.MCPReadResource(rCtx, profileID, scopes, uri)
		}
		out = append(out, t)
	}
	return out
}

func (h platformMCP) prompts(ctx context.Context, p *identitykit.Profile) []mcp.Prompt {
	out := mcp.PromptsFrom(h.erpPrompts(p))
	if h.fedLearn == nil {
		return out
	}
	profileID := ""
	if mcpSignedInProfile(p) {
		profileID = p.ID
	}
	scopes := []string{learnRead}
	contrib, err := h.fedLearn.MCPDiscover(ctx, profileID, scopes)
	if err != nil {
		return out
	}
	for _, pr := range contrib.Prompts {
		remotePrompt := pr
		remotePrompt.Render = func(pCtx context.Context, args map[string]string) (string, error) {
			return h.fedLearn.MCPGetPrompt(pCtx, profileID, scopes, remotePrompt.Name, args)
		}
		out = append(out, remotePrompt)
	}
	return out
}
