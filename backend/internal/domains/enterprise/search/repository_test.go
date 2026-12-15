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
	lower := strings.ToLower(searchSQL)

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
