package search

import (
	"os"
	"strings"
	"testing"
)

// Regression test (F001): core article search runs on the Pad pool (system
// tenant) and must restrict crm_ops.documents strictly to public published
// platform studio articles. Tenant-scoped ERP knowledge base documents belong
// exclusively to h.erp.SearchERP.
func TestSearchSQLRestrictsDocumentsToPublicStudioArticles(t *testing.T) {
	body, err := os.ReadFile("../../admin/youtubestudio/ownership_search_port.go")
	if err != nil {
		t.Fatal(err)
	}
	lower := strings.ToLower(string(body))

	for _, want := range []string{
		"from crm_ops.documents",
		"tenant_id = kernel.system_tenant_id()",
		"doc_kind = 'studio_article'",
		"and is_public",
		"not coalesce(archived, false)",
		"deleted_at is null",
		"status = 'published'",
		"nullif(slug, '') is not null",
		"'/articles/' || slug",
	} {
		if !strings.Contains(lower, want) {
			t.Errorf("crm_ops.documents search branch missing required guard %q:\n%s", want, lower)
		}
	}

	if strings.Contains(lower, "/erp/knowledge/documents/") {
		t.Error("article search port must not retain the /erp/knowledge/documents/ URL fallback")
	}
}

func TestBuildSearchSQLScopesBranches(t *testing.T) {
	repo := &Repository{}
	cases := []struct {
		scope     string
		wantOK    bool
		wantCount int
		wantKind  string
	}{
		{scope: "", wantOK: true, wantCount: 7, wantKind: "course"},
		{scope: "all", wantOK: true, wantCount: 7, wantKind: "interview"},
		{scope: "learn", wantOK: true, wantCount: 6, wantKind: "course"},
		{scope: "jobs", wantOK: true, wantCount: 1, wantKind: "interview"},
		{scope: "collab", wantOK: true, wantCount: 1, wantKind: "room"},
		{scope: "knowledge", wantOK: true, wantCount: 1, wantKind: "article"},
		{scope: "support", wantOK: true, wantCount: 1, wantKind: "ticket"},
		{scope: "bookings", wantOK: true, wantCount: 1, wantKind: "booking"},
		{scope: "erp", wantOK: false},
	}
	for _, tc := range cases {
		t.Run("scope_"+tc.scope, func(t *testing.T) {
			branches, ok := repo.branchesForScope(tc.scope)
			if ok != tc.wantOK {
				t.Fatalf("branchesForScope(%q) ok=%v, want %v", tc.scope, ok, tc.wantOK)
			}
			if !tc.wantOK {
				return
			}
			if len(branches) != tc.wantCount {
				t.Fatalf("branchesForScope(%q) branches=%d, want %d", tc.scope, len(branches), tc.wantCount)
			}
			found := false
			for _, b := range branches {
				for _, k := range b.kinds {
					if k == tc.wantKind {
						found = true
					}
				}
			}
			if !found {
				t.Fatalf("branchesForScope(%q) missing kind %q", tc.scope, tc.wantKind)
			}
		})
	}
}
