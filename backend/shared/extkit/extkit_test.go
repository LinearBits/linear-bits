package extkit

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/extcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgkit"
)

type stubAuth struct {
	viewer extcontract.Viewer
	code   int
	msg    string
}

func (a stubAuth) ViewerFromRequest(context.Context, *http.Request) (extcontract.Viewer, int, string) {
	return a.viewer, a.code, a.msg
}

func serveJSON(mux *http.ServeMux, method, path string, body any) *httptest.ResponseRecorder {
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestHandlerKitGuardsFlagAndViewer(t *testing.T) {
	flagOn := false
	kit := HandlerKit{
		Module:  "demo",
		FlagKey: "ext_demo_enabled",
		Auth:    stubAuth{viewer: extcontract.Viewer{ID: "u-1"}},
		Gate:    func(context.Context, string) bool { return flagOn },
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/ext/demo/ping", kit.ViewerRoute(func(w http.ResponseWriter, _ *http.Request, viewer extcontract.Viewer) {
		_, _ = w.Write([]byte(viewer.ID))
	}))

	if rec := serveJSON(mux, http.MethodGet, "/api/ext/demo/ping", nil); rec.Code != http.StatusNotFound {
		t.Fatalf("flag off status = %d, want 404", rec.Code)
	}
	flagOn = true
	if rec := serveJSON(mux, http.MethodGet, "/api/ext/demo/ping", nil); rec.Code != http.StatusOK || rec.Body.String() != "u-1" {
		t.Fatalf("signed in status = %d body = %q", rec.Code, rec.Body.String())
	}

	anonKit := kit
	anonKit.Auth = stubAuth{viewer: extcontract.Viewer{ID: "anon-1", IsAnonymous: true}}
	anonMux := http.NewServeMux()
	anonMux.HandleFunc("GET /api/ext/demo/ping", anonKit.ViewerRoute(func(w http.ResponseWriter, _ *http.Request, _ extcontract.Viewer) {}))
	if rec := serveJSON(anonMux, http.MethodGet, "/api/ext/demo/ping", nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous status = %d, want 401", rec.Code)
	}
}

func TestRegisterResourceRoutesCRUDAndConcurrency(t *testing.T) {
	mux := http.NewServeMux()
	store := NewMemoryDocumentStore()
	kit := HandlerKit{
		Module:  "demo",
		FlagKey: "ext_demo_enabled",
		Auth:    stubAuth{viewer: extcontract.Viewer{ID: "u-1"}},
		Gate:    func(context.Context, string) bool { return true },
	}
	RegisterResourceRoutes(mux, kit, "/api/ext/demo/notes", store)

	// Create two notes.
	rec1 := serveJSON(mux, http.MethodPost, "/api/ext/demo/notes", map[string]any{
		"title":  "Sliding Window",
		"status": "open",
	})
	if rec1.Code != http.StatusCreated {
		t.Fatalf("create status = %d body = %s", rec1.Code, rec1.Body.String())
	}
	var created map[string]any
	if err := json.Unmarshal(rec1.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	id, _ := created["id"].(string)
	updatedAt, _ := created["updatedAt"].(string)

	_ = serveJSON(mux, http.MethodPost, "/api/ext/demo/notes", map[string]any{
		"title":  "Union Find",
		"status": "done",
	})

	// List with filter + query.
	listRec := serveJSON(mux, http.MethodGet, `/api/ext/demo/notes?q=sliding&filter={"status":"open"}`, nil)
	if listRec.Code != http.StatusOK {
		t.Fatalf("list status = %d", listRec.Code)
	}
	var page ListPage[map[string]any]
	if err := json.Unmarshal(listRec.Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	if page.Total != 1 || len(page.Items) != 1 || page.Items[0]["id"] != id {
		t.Fatalf("unexpected page = %+v", page)
	}

	// Optimistic concurrency rejection with wrong timestamp.
	badPut := serveJSON(mux, http.MethodPut, "/api/ext/demo/notes/"+id, map[string]any{
		"status":            "done",
		"expectedUpdatedAt": "1999-01-01T00:00:00Z",
	})
	if badPut.Code != http.StatusPreconditionFailed {
		t.Fatalf("stale put status = %d, want 412", badPut.Code)
	}

	// Valid update.
	goodPut := serveJSON(mux, http.MethodPut, "/api/ext/demo/notes/"+id, map[string]any{
		"status":            "done",
		"expectedUpdatedAt": updatedAt,
	})
	if goodPut.Code != http.StatusOK {
		t.Fatalf("valid put status = %d body = %s", goodPut.Code, goodPut.Body.String())
	}

	// Delete + verify 404 afterwards.
	delRec := serveJSON(mux, http.MethodDelete, "/api/ext/demo/notes/"+id, nil)
	if delRec.Code != http.StatusNoContent {
		t.Fatalf("delete status = %d", delRec.Code)
	}
	missing := serveJSON(mux, http.MethodGet, "/api/ext/demo/notes/"+id, nil)
	if missing.Code != http.StatusNotFound {
		t.Fatalf("get after delete status = %d, want 404", missing.Code)
	}

	oversize := bytes.Repeat([]byte("a"), int(httputil.DefaultMaxJSONBodyBytes)+64)
	req := httptest.NewRequest(http.MethodPost, "/api/ext/demo/notes", bytes.NewReader(append([]byte(`{"title":"`), append(oversize, `"}`...)...)))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversize body status = %d, want 413", rec.Code)
	}

	if got := pgkit.EscapeLike(`entity:a_b%c\d:`); got != `entity:a\_b\%c\\d:` {
		t.Fatalf("EscapeLike() = %q", got)
	}
	if !strings.Contains(pgkit.EscapeLike("entity:job_1:"), `\_`) {
		t.Fatal("expected escaped underscore")
	}
	if isValidRecordID(".") || isValidRecordID("..") || !isValidRecordID("note-1.v2") {
		t.Fatal("isValidRecordID failed dot-segment check")
	}
	if cc := listRec.Header().Get("Cache-Control"); cc != "no-store" {
		t.Fatalf("Cache-Control = %q, want no-store", cc)
	}
}

func TestPGKVStoreBuildListSQL(t *testing.T) {
	s := NewPGKVStore(nil, "notes", "item")
	q, args, ok := s.buildListSQL("uid-1", ListParams{
		Query:        "foo_bar",
		SearchFields: []string{"title"},
		Filter:       map[string]any{"status": "open"},
		Sort:         "-title",
		Page:         2,
		Size:         50,
	})
	if !ok {
		t.Fatal("expected buildListSQL ok")
	}
	if !strings.Contains(q, "count(*) over()") || !strings.Contains(q, "limit") || !strings.Contains(q, "offset") {
		t.Fatalf("missing SQL pagination/count: %s", q)
	}
	if len(args) < 6 {
		t.Fatalf("expected parameterized args, got %v", args)
	}
	if _, _, ok := s.buildListSQL("uid-1", ListParams{Sort: "bad;drop"}); ok {
		t.Fatal("expected unsafe sort field rejected")
	}
	if _, _, ok := s.buildListSQL("uid-1", ListParams{Page: 50_000, Size: 25}); ok {
		t.Fatal("expected offset past 1,000,000 rejected instead of wrapping to 0")
	}
}

func TestQueryDocumentsHugePageIsEmptyNotAPanic(t *testing.T) {
	docs := []map[string]any{{"id": "a"}, {"id": "b"}}
	got := queryDocuments(docs, ListParams{Page: 368934881474191034, Size: 25})
	if len(got.Items) != 0 || got.Total != 2 || got.HasMore {
		t.Fatalf("page past the end = %+v, want no items", got)
	}
	if got := queryDocuments(docs, ListParams{Page: 2, Size: 1}); len(got.Items) != 1 || got.Items[0]["id"] != "b" {
		t.Fatalf("second page = %+v", got)
	}
}
