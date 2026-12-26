package mcp

import (
	"context"
	"slices"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

func TestScopeCatalogAndNormalizeIncludesProfileAndERPWrite(t *testing.T) {
	cat := ScopeCatalog()
	found := map[string]ScopeInfo{}
	for _, info := range cat {
		found[info.Scope] = info
	}
	prof, ok := found[ScopeProfileRead]
	if !ok || prof.IsWrite {
		t.Fatalf("expected non-write profile:read scope, got %+v", prof)
	}
	erpw, ok := found[ScopeERPWrite]
	if !ok || !erpw.IsWrite || erpw.ImpliesRead != ScopeERPRead {
		t.Fatalf("expected erp:write implying erp:read, got %+v", erpw)
	}

	supported := []string{ScopeProfileRead, ScopeLearnRead, ScopeERPRead, ScopeERPWrite, ScopeJobsRead, ScopeJobsWrite}
	got, valid := normalizeScopes("erp:write", supported)
	if !valid {
		t.Fatal("expected erp:write to normalize validly")
	}
	parts := slices.Sorted(slices.Values(splitFields(got)))
	if !slices.Equal(parts, []string{ScopeERPRead, ScopeERPWrite}) {
		t.Fatalf("expected erp:write to imply erp:read, got %q", got)
	}
}

func TestCoachNeverListsOrExecutesPrivateJobsTools(t *testing.T) {
	p := &identitykit.Profile{ID: "u-1", Email: "admin@example.com", AccountStatus: "active"}
	privateTool := mcp.Tool{
		Scope:       ScopeJobsPrivateRead,
		Name:        "get_private_follow_ups",
		Annotations: mcp.ReadOnly(),
		Run: func(context.Context, map[string]any) (any, error) {
			t.Fatal("private tool MUST NOT execute via AI Coach")
			return nil, nil
		},
	}
	svc := &Service{
		catalog: func(context.Context, *identitykit.Profile) Catalog {
			return Catalog{Tools: []mcp.Tool{privateTool}}
		},
	}
	tools, err := svc.CoachToolCatalog(context.Background(), p)
	if err != nil {
		t.Fatalf("CoachToolCatalog: %v", err)
	}
	for _, tool := range tools {
		if tool.Name == "get_private_follow_ups" {
			t.Fatalf("AI Coach leaked private tool: %+v", tool)
		}
	}
	if _, err := svc.ExecuteCoachTool(context.Background(), p, coachInternalSource, "get_private_follow_ups", nil, true); err == nil {
		t.Fatal("expected ExecuteCoachTool to reject private tool")
	}
}

func splitFields(s string) []string {
	var out []string
	cur := ""
	for _, r := range s {
		if r == ' ' || r == '\t' || r == '\n' {
			if cur != "" {
				out = append(out, cur)
				cur = ""
			}
			continue
		}
		cur += string(r)
	}
	if cur != "" {
		out = append(out, cur)
	}
	return out
}
