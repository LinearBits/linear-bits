package canvas

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type stubAuth struct{ p *identitykit.Profile }

func (s stubAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return s.p, 0, ""
}

type createStore struct {
	Store
	createErr error
	roomCode  string
	title     string
	renamed   *string
	doc       json.RawMessage
	expected  *time.Time
	current   time.Time
}

func (s *createStore) CreateCanvas(_ context.Context, _, title string, doc json.RawMessage, roomCode *string) (string, time.Time, error) {
	if s.createErr != nil {
		return "", time.Time{}, s.createErr
	}
	s.roomCode = *roomCode
	s.title = title
	s.doc = doc
	return "c1", time.Now(), nil
}

// An account at its canvas cap is told so (409), not handed a generic 500.
func TestCreateCanvasAtTheLimitIsAConflict(t *testing.T) {
	store := &createStore{createErr: ErrCanvasLimit}
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "user-1"}}).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/canvases", strings.NewReader(`{"title":"t"}`)))
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "canvas limit") {
		t.Fatalf("status = %d body=%s, want 409 canvas limit", rec.Code, rec.Body.String())
	}
}

func (s *createStore) UpdateCanvas(_ context.Context, _, _ string, doc json.RawMessage, title, _ *string, expected *time.Time) (time.Time, bool, error) {
	s.renamed = title
	s.doc = doc
	s.expected = expected
	if expected != nil && !s.current.IsZero() && !expected.Equal(s.current) {
		return time.Time{}, true, &StaleCanvasError{UpdatedAt: s.current}
	}
	return time.Now(), true, nil
}

// The client's roomCode is ignored: the server mints a code the realtime hub
// accepts unchanged (12 chars, no I/O/0/1).
func TestCreateCanvasMintsServerRoomCode(t *testing.T) {
	store := &createStore{}
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "user-1"}}).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/canvases",
		strings.NewReader(`{"title":"t","roomCode":"ABCD"}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.roomCode) != 12 || strings.ContainsAny(store.roomCode, "IO01") || store.roomCode == "ABCD" {
		t.Fatalf("minted room code %q", store.roomCode)
	}
}

func TestRegister(t *testing.T) {
	mux := http.NewServeMux()
	// This ensures the Handler struct implements the Register method and doesn't panic
	h := &Handler{}
	h.Register(mux)
}

func TestCanvasReadableBy_OwnerOnly(t *testing.T) {
	owner := "11111111-1111-4111-8111-111111111111"
	other := "22222222-2222-4222-8222-222222222222"
	room := "ABCD"
	c := &Canvas{OwnerProfileID: &owner, RoomCode: &room}

	if !canvasReadableBy(c, owner) {
		t.Fatal("owner should read their canvas even with a roomCode")
	}
	if canvasReadableBy(c, other) {
		t.Fatal("non-owner must not read via roomCode (REST IDOR)")
	}
	if canvasReadableBy(c, "") {
		t.Fatal("empty profile must not read")
	}
	if canvasReadableBy(nil, owner) {
		t.Fatal("nil canvas must not be readable")
	}

	noOwner := &Canvas{RoomCode: &room}
	if canvasReadableBy(noOwner, other) {
		t.Fatal("roomCode without owner must not grant REST read")
	}
}

type listStore struct {
	Store
	before *CanvasCursor
}

func (s *listStore) ListCanvases(_ context.Context, _ string, before *CanvasCursor) ([]map[string]any, error) {
	s.before = before
	return nil, nil
}

func TestListCanvasesReadsThePageCursor(t *testing.T) {
	store := &listStore{}
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "user-1"}}).Register(mux)
	get := func(path string) int {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		return rec.Code
	}
	if code := get("/api/canvases"); code != http.StatusOK || store.before != nil {
		t.Fatalf("first page: status %d cursor %+v", code, store.before)
	}
	const id = "11111111-1111-4111-8111-111111111111"
	if code := get("/api/canvases?before=2026-01-01T00:00:00.123456Z&beforeId=" + id); code != http.StatusOK ||
		store.before == nil || store.before.ID != id || store.before.UpdatedAt.Nanosecond() != 123456000 {
		t.Fatalf("next page: status %d cursor %+v", code, store.before)
	}
	for _, bad := range []string{"?before=2026-01-01T00:00:00Z", "?beforeId=" + id, "?before=yesterday&beforeId=" + id, "?before=2026-01-01T00:00:00Z&beforeId=x"} {
		if code := get("/api/canvases" + bad); code != http.StatusBadRequest {
			t.Fatalf("%s: status %d, want 400", bad, code)
		}
	}
}

func TestAnonymousRejectedOnAllCanvasEndpoints(t *testing.T) {
	store := &listStore{}
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "anon-1", IsAnonymous: true}}).Register(mux)
	for _, tc := range []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodGet, "/api/canvases", ""},
		{http.MethodPost, "/api/canvases", `{"title":"t"}`},
		{http.MethodGet, "/api/canvases/c1", ""},
		{http.MethodPut, "/api/canvases/c1", `{"title":"t"}`},
		{http.MethodDelete, "/api/canvases/c1", ""},
		{http.MethodPost, "/api/canvases/c1/archive", ""},
		{http.MethodPost, "/api/canvases/c1/restore", ""},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body)))
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("%s %s: status=%d, want 401", tc.method, tc.path, rec.Code)
		}
	}
}

// Titles are trimmed and capped on create and rename. A blank rename used to
// store "" and a pasted essay was stored whole, so the saved-canvas list showed
// an empty row or an unbounded one.
func TestCanvasTitlesAreTrimmedAndCapped(t *testing.T) {
	store := &createStore{}
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "user-1"}}).Register(mux)
	send := func(method, path, body string) {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s %s status = %d body=%s", method, path, rec.Code, rec.Body.String())
		}
	}
	long := strings.Repeat("é", maxCanvasTitleRunes+50)

	send(http.MethodPost, "/api/canvases", `{"title":"  Graph sketch \n"}`)
	if store.title != "Graph sketch" {
		t.Fatalf("created title = %q", store.title)
	}
	send(http.MethodPost, "/api/canvases", `{"title":"`+long+`"}`)
	if store.title != strings.Repeat("é", maxCanvasTitleRunes) {
		t.Fatalf("created title has %d runes, want %d", len([]rune(store.title)), maxCanvasTitleRunes)
	}

	for body, want := range map[string]string{
		`{"title":"   "}`:          "Untitled",
		`{"title":" Renamed "}`:    "Renamed",
		`{"title":"` + long + `"}`: strings.Repeat("é", maxCanvasTitleRunes),
	} {
		store.renamed = nil
		send(http.MethodPut, "/api/canvases/c1", body)
		if store.renamed == nil || *store.renamed != want {
			t.Fatalf("rename %s stored %v, want %q", body, store.renamed, want)
		}
	}
	store.renamed = nil
	send(http.MethodPut, "/api/canvases/c1", `{"doc":{}}`)
	if store.renamed != nil {
		t.Fatalf("a doc-only save renamed the canvas to %q", *store.renamed)
	}
}

type archiveStore struct {
	Store
	calls    []bool
	owner    string
	archived map[string]bool
}

func (s *archiveStore) UpdateCanvasArchived(_ context.Context, id, owner string, archived bool) (*time.Time, bool, error) {
	s.calls = append(s.calls, archived)
	s.owner = owner
	if _, ok := s.archived[id]; !ok {
		return nil, false, nil
	}
	s.archived[id] = archived
	if !archived {
		return nil, true, nil
	}
	at := time.Date(2026, 11, 2, 9, 0, 0, 0, time.UTC)
	return &at, true, nil
}

// Archive and restore are owner-scoped flag flips; neither deletes, and a
// canvas the caller does not own answers 404 like every other canvas route.
func TestArchiveAndRestoreCanvas(t *testing.T) {
	store := &archiveStore{archived: map[string]bool{"c1": false}}
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "user-1"}}).Register(mux)
	post := func(path string) (int, map[string]any) {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path, nil))
		var body map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &body)
		return rec.Code, body
	}

	code, body := post("/api/canvases/c1/archive")
	if code != http.StatusOK || body["archivedAt"] != "2026-11-02T09:00:00Z" || body["id"] != "c1" {
		t.Fatalf("archive: status %d body %v", code, body)
	}
	if store.owner != "user-1" || !store.archived["c1"] {
		t.Fatalf("archive did not reach the owner's row: %+v", store)
	}
	code, body = post("/api/canvases/c1/restore")
	if v, ok := body["archivedAt"]; code != http.StatusOK || !ok || v != nil {
		t.Fatalf("restore: status %d body %v", code, body)
	}
	if store.archived["c1"] {
		t.Fatal("restore left the canvas archived")
	}
	if code, _ := post("/api/canvases/missing/archive"); code != http.StatusNotFound {
		t.Fatalf("missing canvas archive status %d, want 404", code)
	}
	if want := []bool{true, false, true}; len(store.calls) != len(want) {
		t.Fatalf("store calls %v, want %v", store.calls, want)
	}
}

// A save from a tab that loaded an older version is refused with the current
// updatedAt instead of replacing the newer board; a save without the field
// (older clients) still overwrites.
func TestUpdateCanvasRefusesStaleVersion(t *testing.T) {
	current := time.Date(2026, 11, 3, 10, 0, 0, 123456000, time.UTC)
	store := &createStore{current: current}
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "user-1"}}).Register(mux)
	put := func(body string) (int, map[string]any) {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/canvases/c1", strings.NewReader(body)))
		var out map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return rec.Code, out
	}

	code, body := put(`{"doc":{},"expectedUpdatedAt":"2026-11-03T09:00:00Z"}`)
	if code != http.StatusConflict || body["updatedAt"] != "2026-11-03T10:00:00.123456Z" {
		t.Fatalf("stale save: status %d body %v, want 409 with the current updatedAt", code, body)
	}
	if code, _ := put(`{"doc":{},"expectedUpdatedAt":"2026-11-03T10:00:00.123456Z"}`); code != http.StatusOK {
		t.Fatalf("current-version save: status %d, want 200", code)
	}
	if store.expected == nil || !store.expected.Equal(current) {
		t.Fatalf("expected version not passed to the store: %v", store.expected)
	}
	if code, _ := put(`{"doc":{}}`); code != http.StatusOK || store.expected != nil {
		t.Fatalf("unversioned save: status %d expected %v, want 200 and no guard", code, store.expected)
	}
	if code, _ := put(`{"doc":{},"expectedUpdatedAt":"yesterday"}`); code != http.StatusBadRequest {
		t.Fatalf("malformed expectedUpdatedAt: status %d, want 400", code)
	}
}

// A doc of JSON null is "no doc", not a board to store; a non-object is refused.
func TestCanvasDocMustBeAnObject(t *testing.T) {
	store := &createStore{}
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "user-1"}}).Register(mux)
	send := func(method, path, body string) int {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
		return rec.Code
	}
	for _, tc := range []struct{ method, path string }{
		{http.MethodPost, "/api/canvases"},
		{http.MethodPut, "/api/canvases/c1"},
	} {
		store.doc = json.RawMessage("sentinel")
		if code := send(tc.method, tc.path, `{"title":"t","doc":null}`); code != http.StatusOK || store.doc != nil {
			t.Fatalf("%s null doc: status %d stored %q, want 200 and no doc", tc.method, code, store.doc)
		}
		for _, bad := range []string{`[]`, `"x"`, `42`, `true`} {
			if code := send(tc.method, tc.path, `{"title":"t","doc":`+bad+`}`); code != http.StatusBadRequest {
				t.Fatalf("%s doc %s: status %d, want 400", tc.method, bad, code)
			}
		}
		if code := send(tc.method, tc.path, `{"title":"t","doc":{"nodes":[]}}`); code != http.StatusOK || string(store.doc) != `{"nodes":[]}` {
			t.Fatalf("%s object doc: status %d stored %q", tc.method, code, store.doc)
		}
	}
}

// jsonb refuses a \u0000 escape and half a surrogate pair, which JSON.stringify
// writes for a NUL or a cut emoji in a note: such a board used to fail every
// save with a 500. It is stored with the NUL dropped and the half emoji
// replaced; the title loses its NUL too.
func TestCanvasDocAndTitleAreMadeStorable(t *testing.T) {
	store := &createStore{}
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: &identitykit.Profile{ID: "user-1"}}).Register(mux)
	for _, tc := range []struct{ method, path string }{
		{http.MethodPost, "/api/canvases"},
		{http.MethodPut, "/api/canvases/c1"},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path,
			strings.NewReader(`{"title":"a\u0000b","doc":{"nodes":[{"text":"x\u0000y \ud83d"}]}}`)))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: status %d body=%s", tc.method, rec.Code, rec.Body.String())
		}
		if strings.Contains(string(store.doc), `\u0000`) || strings.Contains(string(store.doc), `\ud83d`) {
			t.Fatalf("%s: stored doc %s still carries an escape jsonb refuses", tc.method, store.doc)
		}
		if want := `{"nodes":[{"text":"xy ` + "�" + `"}]}`; string(store.doc) != want {
			t.Fatalf("%s: stored doc %s, want %s", tc.method, store.doc, want)
		}
		title := store.title
		if tc.method == http.MethodPut {
			title = *store.renamed
		}
		if title != "ab" {
			t.Fatalf("%s: title %q, want %q", tc.method, title, "ab")
		}
	}
}
