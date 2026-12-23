package mcp

import (
	"slices"
	"testing"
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
