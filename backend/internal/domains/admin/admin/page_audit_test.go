package admin

import (
	"bytes"
	"encoding/json"
	"go/ast"
	"go/parser"
	"go/printer"
	"go/token"
	"strings"
	"testing"
)

// handlerBodies renders the source of every func in the given file keyed by
// name so page mutation audit wiring can be guarded structurally.
func handlerBodies(t *testing.T, filename string) map[string]string {
	t.Helper()
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, filename, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	out := map[string]string{}
	for _, decl := range file.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok || fn.Body == nil {
			continue
		}
		var buf bytes.Buffer
		if err := printer.Fprint(&buf, fset, fn.Body); err != nil {
			t.Fatal(err)
		}
		out[fn.Name.Name] = buf.String()
	}
	return out
}

// TestPageMutationsAreAudited guards the audit blind spot: pages are public
// marketing surface, and create/update/delete/publication left no trace of who
// changed them even though the audit verbs already existed.
func TestPageMutationsAreAudited(t *testing.T) {
	handler := handlerBodies(t, "handler.go")
	store := handlerBodies(t, "handler_store.go")
	calls := map[string]string{
		"handleCreatePage":    "createPageWithAudit",
		"handleUpdatePage":    "updatePageWithAudit",
		"handleDeletePage":    "deletePageWithAudit",
		"handlePagePublished": "setPagePublishedWithAudit",
	}
	for name, storeFn := range calls {
		body, ok := handler[name]
		if !ok {
			t.Fatalf("%s not found in handler.go", name)
		}
		if !strings.Contains(body, storeFn+"(") {
			t.Errorf("%s does not delegate to %s", name, storeFn)
		}
		storeBody, ok := store[storeFn]
		if !ok {
			t.Fatalf("%s not found in handler_store.go", storeFn)
		}
		if !strings.Contains(storeBody, "commitPageMutationWithMeta(") {
			t.Errorf("%s does not atomically commit its audit row", storeFn)
		}
	}
	commitBody := store["commitPageMutationWithMeta"]
	insertAuditIndex := strings.Index(commitBody, "insertAuditWithMeta(")
	commitIndex := strings.Index(commitBody, "tx.Commit(")
	if insertAuditIndex < 0 || commitIndex < insertAuditIndex {
		t.Error("commitPageMutationWithMeta must insert the audit row before committing")
	}
}

// TestPagePublicationUsesExplicitVerbs keeps both publication verbs from going dead.
func TestPagePublicationUsesExplicitVerbs(t *testing.T) {
	bodies := handlerBodies(t, "handler_store.go")
	body := bodies["setPagePublishedWithAudit"]
	for _, verb := range []string{"auditPagePublish", "auditPageUnpublish"} {
		if !strings.Contains(body, verb) {
			t.Errorf("setPagePublishedWithAudit should record %s", verb)
		}
	}
}

func TestPageAuditStateIncludesSummaryAndContentHash(t *testing.T) {
	t.Parallel()
	page := &PageRecord{
		ID: "page-1", Slug: "guide", Title: "Guide", Summary: "Reference",
		Content: json.RawMessage(`{"version":1,"root":[]}`),
	}
	var first map[string]any
	if err := json.Unmarshal(pageAuditState(page), &first); err != nil {
		t.Fatal(err)
	}
	if first["summary"] != page.Summary {
		t.Fatalf("summary = %v, want %q", first["summary"], page.Summary)
	}
	hash, ok := first["content_sha256"].(string)
	if !ok || len(hash) != 64 {
		t.Fatalf("content_sha256 = %v, want a SHA-256 hex digest", first["content_sha256"])
	}

	page.Content = json.RawMessage(`{"version":1,"root":[{"id":"a","pluginId":"text","data":{}}]}`)
	var second map[string]any
	if err := json.Unmarshal(pageAuditState(page), &second); err != nil {
		t.Fatal(err)
	}
	if second["content_sha256"] == hash {
		t.Fatal("content hash did not change with page content")
	}
}

func TestPageRecordAlwaysSerializesEmptySummary(t *testing.T) {
	t.Parallel()
	raw, err := json.Marshal(PageRecord{})
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(raw, []byte(`"summary":""`)) {
		t.Fatalf("empty summary omitted from page response: %s", raw)
	}
}
