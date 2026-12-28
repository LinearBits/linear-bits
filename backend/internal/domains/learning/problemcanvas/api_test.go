package problemcanvas

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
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

type memStore struct {
	rows map[string]*Canvas
	// catalog lists the known items; nil knows every item.
	catalog   map[string]bool
	clock     time.Time
	listLimit int
}

// The clock carries microseconds, as Postgres timestamps do, so the tests see
// whether a version survives the trip through JSON exactly.
func newMemStore() *memStore {
	return &memStore{rows: map[string]*Canvas{}, clock: time.Date(2026, 10, 24, 12, 0, 0, 123456000, time.UTC)}
}

func (m *memStore) ListProblemCanvases(_ context.Context, _ string, limit int) ([]Summary, error) {
	m.listLimit = limit
	out := []Summary{}
	for _, c := range m.rows {
		if len(out) == limit {
			break
		}
		out = append(out, c.Summary)
	}
	return out, nil
}

func (m *memStore) GetProblemCanvas(_ context.Context, _, itemID string) (*Canvas, error) {
	return m.rows[itemID], nil
}

// SaveProblemCanvas mirrors UpsertProblemCanvas: only catalog items, an
// existing row only when base allows it, a new one only while the store holds
// fewer than maxCanvases.
func (m *memStore) SaveProblemCanvas(_ context.Context, _, itemID string, doc []byte, reset bool, base Base, maxCanvases int) (SaveResult, error) {
	if m.catalog != nil && !m.catalog[itemID] {
		return SaveResult{Status: SaveUnknownItem}, nil
	}
	c, exists := m.rows[itemID]
	if exists && base.Checked && (base.UpdatedAt == nil || !base.UpdatedAt.Equal(c.UpdatedAt)) {
		return SaveResult{Status: SaveStale, CurrentUpdatedAt: c.UpdatedAt}, nil
	}
	if !exists && len(m.rows) >= maxCanvases {
		return SaveResult{Status: SaveOverCap}, nil
	}
	m.clock = m.clock.Add(time.Second + time.Microsecond)
	if !exists {
		c = &Canvas{Summary: Summary{ItemID: itemID}}
		m.rows[itemID] = c
	}
	c.Doc = append([]byte(nil), doc...)
	c.UpdatedAt = m.clock
	if reset {
		t := m.clock
		c.ResetAt = &t
	}
	return SaveResult{Status: Saved, Summary: c.Summary}, nil
}

const signedInID = "11111111-1111-4111-8111-111111111111"

func serve(t *testing.T, store Store, p *identitykit.Profile, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	NewHandler(store, stubAuth{p: p}).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec
}

func signedIn() *identitykit.Profile { return &identitykit.Profile{ID: signedInID} }

func putBody(doc []byte, reset bool) string {
	b, _ := json.Marshal(map[string]any{"update": base64.StdEncoding.EncodeToString(doc), "reset": reset})
	return string(b)
}

// putBodyOn sends baseUpdatedAt: a string, or nil for an explicit null.
func putBodyOn(doc []byte, base any) string {
	b, _ := json.Marshal(map[string]any{"update": base64.StdEncoding.EncodeToString(doc), "reset": false, "baseUpdatedAt": base})
	return string(b)
}

// savedAt is the updatedAt string of a 200 save, exactly as sent.
func savedAt(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	wantStatus(t, rec, http.StatusOK, "")
	var body struct {
		UpdatedAt string `json:"updatedAt"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body.UpdatedAt == "" {
		t.Fatalf("save response %s: %v", rec.Body.String(), err)
	}
	return body.UpdatedAt
}

// staleAt is the updatedAt string of a 412.
func staleAt(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	wantStatus(t, rec, http.StatusPreconditionFailed, "canvas changed")
	var body struct {
		Error     string `json:"error"`
		UpdatedAt string `json:"updatedAt"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body.Error != "canvas changed" || body.UpdatedAt == "" {
		t.Fatalf("412 body %s: %v", rec.Body.String(), err)
	}
	return body.UpdatedAt
}

func wantStatus(t *testing.T, rec *httptest.ResponseRecorder, code int, errText string) {
	t.Helper()
	if rec.Code != code {
		t.Fatalf("status = %d, want %d; body=%s", rec.Code, code, rec.Body.String())
	}
	if errText != "" && !strings.Contains(rec.Body.String(), errText) {
		t.Fatalf("body %q does not mention %q", rec.Body.String(), errText)
	}
}

func TestEveryRouteRefusesGuests(t *testing.T) {
	for _, p := range []*identitykit.Profile{nil, {ID: signedInID, IsAnonymous: true}} {
		for _, tc := range []struct{ method, path, body string }{
			{http.MethodGet, "/api/problem-canvases", ""},
			{http.MethodGet, "/api/problem-canvases/two-sum", ""},
			{http.MethodPut, "/api/problem-canvases/two-sum", putBody([]byte{1}, false)},
			{http.MethodDelete, "/api/problem-canvases/two-sum", ""},
		} {
			rec := serve(t, newMemStore(), p, tc.method, tc.path, tc.body)
			if rec.Code != http.StatusUnauthorized || !strings.Contains(rec.Body.String(), "sign in required") {
				t.Errorf("%s %s (profile %v): status=%d body=%s", tc.method, tc.path, p, rec.Code, rec.Body.String())
			}
		}
	}
}

func TestRejectsInvalidItemIDs(t *testing.T) {
	long := strings.Repeat("a", 161)
	for _, id := range []string{"-two-sum", "two%20sum", "two$sum", "_x", long} {
		wantStatus(t, serve(t, newMemStore(), signedIn(), http.MethodGet, "/api/problem-canvases/"+id, ""),
			http.StatusBadRequest, "invalid item id")
		wantStatus(t, serve(t, newMemStore(), signedIn(), http.MethodPut, "/api/problem-canvases/"+id, putBody([]byte{1}, false)),
			http.StatusBadRequest, "invalid item id")
	}
	wantStatus(t, serve(t, newMemStore(), signedIn(), http.MethodPut, "/api/problem-canvases/"+long[:160], putBody([]byte{1}, false)),
		http.StatusOK, "")
	wantStatus(t, serve(t, newMemStore(), signedIn(), http.MethodPut, "/api/problem-canvases/prep:design.lru-cache_2", putBody([]byte{1}, false)),
		http.StatusOK, "")
}

func TestPutRejectsBadUpdates(t *testing.T) {
	for _, tc := range []struct{ name, body, want string }{
		{"not json", `{`, "invalid json"},
		{"not base64", `{"update":"%%%not-base64"}`, "update must be base64"},
		{"url alphabet", `{"update":"_-8="}`, "update must be base64"},
		{"missing", `{}`, "update is empty"},
		{"empty", `{"update":""}`, "update is empty"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := newMemStore()
			wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum", tc.body),
				http.StatusBadRequest, tc.want)
			if len(store.rows) != 0 {
				t.Fatal("a rejected update was stored")
			}
		})
	}
}

func TestPutRejectsOversizedCanvases(t *testing.T) {
	store := newMemStore()
	wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum", putBody(make([]byte, MaxDocBytes+1), false)),
		http.StatusRequestEntityTooLarge, "canvas too large")
	// Past the body cap the decoder stops reading, which is also a 413.
	huge := `{"update":"` + strings.Repeat("A", maxBodyBytes) + `"}`
	wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum", huge),
		http.StatusRequestEntityTooLarge, "canvas too large")
	if len(store.rows) != 0 {
		t.Fatal("an oversized canvas was stored")
	}
	wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum", putBody(make([]byte, MaxDocBytes), false)),
		http.StatusOK, "")
}

func TestGetMissingCanvasIs404(t *testing.T) {
	wantStatus(t, serve(t, newMemStore(), signedIn(), http.MethodGet, "/api/problem-canvases/two-sum", ""),
		http.StatusNotFound, "not found")
}

func TestPutThenGetRoundTripsTheDocument(t *testing.T) {
	store := newMemStore()
	doc := []byte{0x01, 0x00, 0xff, 0x7f, 0x80, 0x02}
	put := serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum", putBody(doc, false))
	wantStatus(t, put, http.StatusOK, "")
	var saved map[string]any
	if err := json.Unmarshal(put.Body.Bytes(), &saved); err != nil {
		t.Fatal(err)
	}
	if saved["itemId"] != "two-sum" || saved["resetAt"] != nil || saved["updatedAt"] == "" {
		t.Fatalf("put response %v", saved)
	}
	if _, err := time.Parse(time.RFC3339, saved["updatedAt"].(string)); err != nil {
		t.Fatalf("updatedAt is not RFC3339: %v", err)
	}

	get := serve(t, store, signedIn(), http.MethodGet, "/api/problem-canvases/two-sum", "")
	wantStatus(t, get, http.StatusOK, "")
	var got struct {
		ItemID    string     `json:"itemId"`
		Update    string     `json:"update"`
		UpdatedAt time.Time  `json:"updatedAt"`
		ResetAt   *time.Time `json:"resetAt"`
	}
	if err := json.Unmarshal(get.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.ItemID != "two-sum" || got.Update != base64.StdEncoding.EncodeToString(doc) || got.ResetAt != nil {
		t.Fatalf("get response %+v", got)
	}

	list := serve(t, store, signedIn(), http.MethodGet, "/api/problem-canvases", "")
	wantStatus(t, list, http.StatusOK, "")
	var rows []map[string]any
	if err := json.Unmarshal(list.Body.Bytes(), &rows); err != nil {
		t.Fatal(err)
	}
	if len(rows) != 1 || rows[0]["itemId"] != "two-sum" || rows[0]["resetAt"] != nil {
		t.Fatalf("list response %v", rows)
	}
	if _, hasDoc := rows[0]["update"]; hasDoc {
		t.Fatal("the list must not carry documents")
	}
}

func TestEmptyListIsAnArray(t *testing.T) {
	rec := serve(t, newMemStore(), signedIn(), http.MethodGet, "/api/problem-canvases", "")
	wantStatus(t, rec, http.StatusOK, "")
	if strings.TrimSpace(rec.Body.String()) != "[]" {
		t.Fatalf("body = %s", rec.Body.String())
	}
}

func TestResetStampsResetAtAndPlainWritesKeepIt(t *testing.T) {
	store := newMemStore()
	wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum", putBody([]byte{1}, false)), http.StatusOK, "")

	reset := serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum", putBody([]byte{2}, true))
	wantStatus(t, reset, http.StatusOK, "")
	var afterReset summaryJSON
	if err := json.Unmarshal(reset.Body.Bytes(), &afterReset); err != nil {
		t.Fatal(err)
	}
	if afterReset.ResetAt == nil {
		t.Fatalf("reset did not stamp resetAt: %s", reset.Body.String())
	}

	plain := serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum", putBody([]byte{3}, false))
	var afterPlain summaryJSON
	if err := json.Unmarshal(plain.Body.Bytes(), &afterPlain); err != nil {
		t.Fatal(err)
	}
	if afterPlain.ResetAt == nil || !afterPlain.ResetAt.Equal(*afterReset.ResetAt) {
		t.Fatalf("a plain write moved resetAt: %s", plain.Body.String())
	}
	if !afterPlain.UpdatedAt.After(afterReset.UpdatedAt) {
		t.Fatal("updatedAt did not advance")
	}
}

func TestCapRefusesOnlyNewCanvases(t *testing.T) {
	store := newMemStore()
	for i := 0; i < MaxCanvasesPerProfile; i++ {
		id := fmt.Sprintf("item-%d", i)
		store.rows[id] = &Canvas{Summary: Summary{ItemID: id}, Doc: []byte{1}}
	}
	wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/one-too-many", putBody([]byte{1}, false)),
		http.StatusConflict, "too many study canvases")
	if _, stored := store.rows["one-too-many"]; stored {
		t.Fatal("the canvas past the cap was stored")
	}
	wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/item-7", putBody([]byte{9}, true)),
		http.StatusOK, "")
	if got := store.rows["item-7"].Doc; len(got) != 1 || got[0] != 9 {
		t.Fatalf("existing canvas not updated at the cap: %v", got)
	}
}

func TestDeleteIsRefused(t *testing.T) {
	store := newMemStore()
	wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum", putBody([]byte{1}, false)), http.StatusOK, "")
	rec := serve(t, store, signedIn(), http.MethodDelete, "/api/problem-canvases/two-sum", "")
	wantStatus(t, rec, http.StatusMethodNotAllowed, "study canvases cannot be deleted; reset instead")
	if !strings.Contains(rec.Header().Get("Content-Type"), "application/problem+json") {
		t.Fatalf("content type %q", rec.Header().Get("Content-Type"))
	}
	if _, kept := store.rows["two-sum"]; !kept {
		t.Fatal("DELETE removed the canvas")
	}
}

func TestPutWithoutBaseIsUnconditional(t *testing.T) {
	store := newMemStore()
	path := "/api/problem-canvases/two-sum"
	savedAt(t, serve(t, store, signedIn(), http.MethodPut, path, putBody([]byte{1}, false)))
	// An older client never sends baseUpdatedAt and still overwrites.
	savedAt(t, serve(t, store, signedIn(), http.MethodPut, path, putBody([]byte{2}, false)))
	if got := store.rows["two-sum"].Doc; len(got) != 1 || got[0] != 2 {
		t.Fatalf("unconditional write not stored: %v", got)
	}
}

func TestPutWithStaleBaseIs412(t *testing.T) {
	store := newMemStore()
	path := "/api/problem-canvases/two-sum"
	first := savedAt(t, serve(t, store, signedIn(), http.MethodPut, path, putBodyOn([]byte{1}, nil)))
	// Another tab saves on top of the first copy...
	second := savedAt(t, serve(t, store, signedIn(), http.MethodPut, path, putBodyOn([]byte{2}, first)))
	if second == first {
		t.Fatal("updatedAt did not change")
	}
	// ...so a save still built on the first copy is refused, and told which
	// copy to fetch.
	if got := staleAt(t, serve(t, store, signedIn(), http.MethodPut, path, putBodyOn([]byte{3}, first))); got != second {
		t.Fatalf("412 updatedAt = %s, want the stored %s", got, second)
	}
	if got := store.rows["two-sum"].Doc; len(got) != 1 || got[0] != 2 {
		t.Fatalf("a stale write replaced the canvas: %v", got)
	}
	// Echoing the version back exactly is enough to save again.
	savedAt(t, serve(t, store, signedIn(), http.MethodPut, path, putBodyOn([]byte{4}, second)))
}

func TestPutWithNullBaseOnlyCreates(t *testing.T) {
	store := newMemStore()
	path := "/api/problem-canvases/two-sum"
	created := savedAt(t, serve(t, store, signedIn(), http.MethodPut, path, putBodyOn([]byte{1}, nil)))
	if got := staleAt(t, serve(t, store, signedIn(), http.MethodPut, path, putBodyOn([]byte{2}, nil))); got != created {
		t.Fatalf("412 updatedAt = %s, want %s", got, created)
	}
	if got := store.rows["two-sum"].Doc; len(got) != 1 || got[0] != 1 {
		t.Fatalf("a create-only write replaced the canvas: %v", got)
	}
}

func TestPutWithBaseCreatesAMissingCanvas(t *testing.T) {
	store := newMemStore()
	savedAt(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum",
		putBodyOn([]byte{1}, "2026-10-01T00:00:00.000001Z")))
	if _, ok := store.rows["two-sum"]; !ok {
		t.Fatal("the canvas was not created")
	}
}

func TestPutRejectsMalformedBase(t *testing.T) {
	for _, base := range []any{"yesterday", "2026-10-24", 1729771200, true, map[string]any{}} {
		store := newMemStore()
		wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/two-sum", putBodyOn([]byte{1}, base)),
			http.StatusBadRequest, "baseUpdatedAt")
		if len(store.rows) != 0 {
			t.Fatalf("base %v: a rejected update was stored", base)
		}
	}
}

func TestTimestampsKeepMicroseconds(t *testing.T) {
	store := newMemStore()
	path := "/api/problem-canvases/two-sum"
	put := savedAt(t, serve(t, store, signedIn(), http.MethodPut, path, putBody([]byte{1}, false)))
	parsed, err := time.Parse(time.RFC3339Nano, put)
	if err != nil {
		t.Fatalf("updatedAt %q is not RFC 3339: %v", put, err)
	}
	if !parsed.Equal(store.rows["two-sum"].UpdatedAt) || parsed.Nanosecond()%int(time.Millisecond) == 0 || !strings.HasSuffix(put, "Z") {
		t.Fatalf("updatedAt %q lost precision or zone (stored %v)", put, store.rows["two-sum"].UpdatedAt)
	}
	var got struct {
		UpdatedAt string `json:"updatedAt"`
	}
	if err := json.Unmarshal(serve(t, store, signedIn(), http.MethodGet, path, "").Body.Bytes(), &got); err != nil || got.UpdatedAt != put {
		t.Fatalf("GET updatedAt = %q, want %q (%v)", got.UpdatedAt, put, err)
	}
	var rows []struct {
		UpdatedAt string `json:"updatedAt"`
	}
	if err := json.Unmarshal(serve(t, store, signedIn(), http.MethodGet, "/api/problem-canvases", "").Body.Bytes(), &rows); err != nil ||
		len(rows) != 1 || rows[0].UpdatedAt != put {
		t.Fatalf("list updatedAt = %+v, want %q (%v)", rows, put, err)
	}
}

func TestPutUnknownItemIs404(t *testing.T) {
	store := newMemStore()
	store.catalog = map[string]bool{"three-sum-core": true}
	wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/not-a-problem", putBody([]byte{1}, false)),
		http.StatusNotFound, "unknown problem")
	if len(store.rows) != 0 {
		t.Fatal("a canvas for an unknown item was stored")
	}
	wantStatus(t, serve(t, store, signedIn(), http.MethodGet, "/api/problem-canvases/not-a-problem", ""),
		http.StatusNotFound, "not found")
	savedAt(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/three-sum-core", putBody([]byte{1}, false)))
}

func TestCapConflictIsNotAStaleBase(t *testing.T) {
	store := newMemStore()
	for i := 0; i < MaxCanvasesPerProfile; i++ {
		id := fmt.Sprintf("item-%d", i)
		store.rows[id] = &Canvas{Summary: Summary{ItemID: id, UpdatedAt: store.clock}, Doc: []byte{1}}
	}
	// A new canvas past the cap is 409 whatever the base says.
	for _, base := range []any{nil, "2026-10-01T00:00:00Z"} {
		wantStatus(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/one-too-many", putBodyOn([]byte{1}, base)),
			http.StatusConflict, "too many study canvases")
	}
	// An existing canvas at the cap with a stale base is 412, not 409.
	staleAt(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/item-7", putBodyOn([]byte{2}, "2026-10-01T00:00:00Z")))
	savedAt(t, serve(t, store, signedIn(), http.MethodPut, "/api/problem-canvases/item-7",
		putBodyOn([]byte{2}, store.clock.Format(time.RFC3339Nano))))
}

func TestListLimitIsTheCap(t *testing.T) {
	if MaxCanvasesPerProfile != 1000 {
		t.Fatalf("MaxCanvasesPerProfile = %d, want 1000", MaxCanvasesPerProfile)
	}
	store := newMemStore()
	wantStatus(t, serve(t, store, signedIn(), http.MethodGet, "/api/problem-canvases", ""), http.StatusOK, "")
	if store.listLimit != MaxCanvasesPerProfile {
		t.Fatalf("list limit = %d, want the cap %d", store.listLimit, MaxCanvasesPerProfile)
	}
}

// A Yjs update is binary: NUL and bytes that are not UTF-8 are ordinary in it,
// and doc is a bytea column, so the canvas is stored and served byte for byte.
// Passing it through a jsonb/text sanitizer would corrupt it.
func TestPutKeepsBinaryDocumentBytes(t *testing.T) {
	store := newMemStore()
	path := "/api/problem-canvases/two-sum"
	doc := []byte{0x00, 0x01, 0xff, 0xfe, 0x00, 0xed, 0xa0, 0x80}
	savedAt(t, serve(t, store, signedIn(), http.MethodPut, path, putBody(doc, false)))
	if got := store.rows["two-sum"].Doc; !bytes.Equal(got, doc) {
		t.Fatalf("stored doc = %v, want %v", got, doc)
	}
	rec := serve(t, store, signedIn(), http.MethodGet, path, "")
	wantStatus(t, rec, http.StatusOK, "")
	var body struct {
		Update string `json:"update"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if got, err := base64.StdEncoding.DecodeString(body.Update); err != nil || !bytes.Equal(got, doc) {
		t.Fatalf("served doc = %v, %v; want %v", got, err, doc)
	}
}
