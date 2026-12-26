package mcp

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

type coachExtStubStore struct {
	mcpStore
	servers []externalServerWithSecret
}

func (s *coachExtStubStore) InsertAuditLog(context.Context, string, AuditEntry) error {
	return nil
}

func (s *coachExtStubStore) ListEnabledCoachServers(context.Context, string) ([]externalServerWithSecret, error) {
	return s.servers, nil
}

func (s *coachExtStubStore) GetExternalServer(_ context.Context, _, id string) (*externalServerWithSecret, error) {
	for i := range s.servers {
		if s.servers[i].ID == id {
			return &s.servers[i], nil
		}
	}
	return nil, nil
}

func TestCoachResourcesPromptsAndExternalConfirmGuard(t *testing.T) {
	p := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", IsAnonymous: false}
	store := &coachExtStubStore{
		servers: []externalServerWithSecret{
			{
				ExternalServer: ExternalServer{
					ID:           "ext-1",
					Name:         "Docs Server",
					EndpointURL:  "https://example.com/mcp",
					AuthType:     "none",
					Enabled:      true,
					AllowInCoach: true,
					LastStatus:   "connected",
					CachedTools:  []mcp.RemoteTool{{Name: "lookup", InputSchema: json.RawMessage(`{"type":"object"}`)}},
					CachedResources: []mcp.Resource{
						{URI: "docs://guide", Name: "guide", Description: "External guide"},
					},
					CachedPrompts: []mcp.Prompt{
						{Name: "summarize_doc", Title: "Summarize doc", Description: "Summarize a doc"},
					},
				},
			},
		},
	}
	svc := &Service{
		store: store,
		catalog: func(context.Context, *identitykit.Profile) Catalog {
			return Catalog{
				Resources: []mcp.Resource{
					{
						URI: "linearbits://learn/progress", Name: "progress", Scope: ScopeLearnRead,
						Read: func(context.Context, string) (*mcp.ResourceContents, error) {
							return &mcp.ResourceContents{URI: "linearbits://learn/progress", Text: `{"courses":1}`}, nil
						},
					},
					{
						URI: "linearbits://jobs/private", Name: "private", Scope: ScopeJobsPrivateRead,
						Read: func(context.Context, string) (*mcp.ResourceContents, error) {
							return &mcp.ResourceContents{URI: "linearbits://jobs/private", Text: "secret"}, nil
						},
					},
				},
				Prompts: []mcp.Prompt{
					{
						Name: "continue_learning", Title: "Continue learning", Description: "Next step",
						Render: func(_ context.Context, args map[string]string) (string, error) {
							return "Study " + args["topic"], nil
						},
					},
				},
			}
		},
	}

	ctx := context.Background()
	resources, err := svc.CoachResourceCatalog(ctx, p)
	if err != nil {
		t.Fatal(err)
	}
	if len(resources) != 2 {
		t.Fatalf("expected 1 internal (excluding jobs:private) + 1 external resource, got %+v", resources)
	}

	// Private Jobs resource must never be readable through AI Coach.
	if _, err := svc.ReadCoachResource(ctx, p, coachInternalSource, "linearbits://jobs/private", true); err == nil {
		t.Fatal("expected private resource to be blocked")
	}

	// Internal resource auto-reads.
	res, err := svc.ReadCoachResource(ctx, p, coachInternalSource, "linearbits://learn/progress", false)
	if err != nil || res.RequiresConfirmation || res.Text != `{"courses":1}` {
		t.Fatalf("unexpected internal resource read: %+v err=%v", res, err)
	}

	// External resource always pauses for confirmation when confirmed=false.
	extRes, err := svc.ReadCoachResource(ctx, p, "ext-1", "docs://guide", false)
	if err != nil || !extRes.RequiresConfirmation {
		t.Fatalf("expected external resource read to require confirmation, got %+v err=%v", extRes, err)
	}

	// Prompts catalog and rendering.
	prompts, err := svc.CoachPromptCatalog(ctx, p)
	if err != nil || len(prompts) != 2 {
		t.Fatalf("expected 2 prompts, got %+v err=%v", prompts, err)
	}
	rendered, err := svc.GetCoachPrompt(ctx, p, coachInternalSource, "continue_learning", map[string]string{"topic": "Graphs"})
	if err != nil || rendered != "Study Graphs" {
		t.Fatalf("unexpected prompt render: %q err=%v", rendered, err)
	}

	// External server summary exposes counts without secrets.
	srvs, err := svc.CoachExternalServers(ctx, p)
	if err != nil || len(srvs) != 1 || srvs[0].ToolCount != 1 || srvs[0].ResourceCount != 1 || srvs[0].PromptCount != 1 {
		t.Fatalf("unexpected external server summary: %+v err=%v", srvs, err)
	}
}
