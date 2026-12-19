package search

import (
	"strings"
	"testing"
)

// Regression test (F001): core searchSQL runs on the Pad pool (system tenant)
// and must restrict crm_ops.documents strictly to public published platform
// studio articles. Tenant-scoped ERP knowledge base documents belong
// exclusively to h.erp.SearchERP.
func TestSearchSQLRestrictsDocumentsToPublicStudioArticles(t *testing.T) {
	sqlText, ok := buildSearchSQL("")
	if !ok {
		t.Fatal("buildSearchSQL returned no query for empty scope")
	}
	lower := strings.ToLower(sqlText)

	start := strings.Index(lower, "from crm_ops.documents")
	if start < 0 {
		t.Fatal("searchSQL missing crm_ops.documents branch")
	}
	// Isolate the documents branch up to the next UNION ALL.
	branchStart := strings.LastIndex(lower[:start], "(select")
	if branchStart < 0 {
		t.Fatal("could not locate start of crm_ops.documents branch")
	}
	rest := lower[branchStart:]
	branchEnd := strings.Index(rest, "union all")
	if branchEnd < 0 {
		branchEnd = len(rest)
	}
	branch := rest[:branchEnd]

	for _, want := range []string{
		"tenant_id = kernel.system_tenant_id()",
		"doc_kind = 'studio_article'",
		"and is_public",
		"not coalesce(archived, false)",
		"deleted_at is null",
		"status = 'published'",
		"nullif(slug, '') is not null",
		"'/articles/' || slug",
	} {
		if !strings.Contains(branch, want) {
			t.Errorf("crm_ops.documents search branch missing required guard %q:\n%s", want, branch)
		}
	}

	if strings.Contains(lower, "/erp/knowledge/documents/") {
		t.Error("searchSQL must not retain the /erp/knowledge/documents/ URL fallback")
	}
}

func TestBuildSearchSQLScopesBranches(t *testing.T) {
	cases := []struct {
		scope       string
		wantOK      bool
		wantCount   int
		mustContain string
	}{
		{scope: "", wantOK: true, wantCount: 9, mustContain: "from public.prep_plans"},
		{scope: "all", wantOK: true, wantCount: 9, mustContain: "from public.interview_sessions"},
		{scope: "learn", wantOK: true, wantCount: 8, mustContain: "from public.courses"},
		{scope: "jobs", wantOK: true, wantCount: 1, mustContain: "from public.interview_sessions"},
		{scope: "collab", wantOK: true, wantCount: 1, mustContain: "from crm_ops.collab_boards"},
		{scope: "knowledge", wantOK: true, wantCount: 1, mustContain: "from crm_ops.documents"},
		{scope: "support", wantOK: true, wantCount: 1, mustContain: "from crm_ops.tickets"},
		{scope: "bookings", wantOK: true, wantCount: 1, mustContain: "from crm_ops.appointments"},
		{scope: "erp", wantOK: false},
	}
	for _, tc := range cases {
		t.Run("scope_"+tc.scope, func(t *testing.T) {
			sqlText, ok := buildSearchSQL(tc.scope)
			if ok != tc.wantOK {
				t.Fatalf("buildSearchSQL(%q) ok=%v, want %v", tc.scope, ok, tc.wantOK)
			}
			if !tc.wantOK {
				return
			}
			lower := strings.ToLower(sqlText)
			gotBranches := strings.Count(lower, "union all") + 1
			if gotBranches != tc.wantCount {
				t.Fatalf("buildSearchSQL(%q) branches=%d, want %d", tc.scope, gotBranches, tc.wantCount)
			}
			if !strings.Contains(lower, tc.mustContain) {
				t.Fatalf("buildSearchSQL(%q) missing %q", tc.scope, tc.mustContain)
			}
		})
	}
}
