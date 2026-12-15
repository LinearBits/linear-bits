package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type draftTestStore struct {
	Store
	owner  string
	drafts map[string]CodeDraftDTO
}

func draftKey(itemID, language string) string { return itemID + "\x00" + language }

func (s *draftTestStore) ListDrafts(_ context.Context, ownerID string, _ int) ([]CodeDraftDTO, error) {
	s.owner = ownerID
	out := make([]CodeDraftDTO, 0, len(s.drafts))
	for _, d := range s.drafts {
		out = append(out, d)
	}
	return out, nil
}

func (s *draftTestStore) ListDraftsPage(
	_ context.Context,
	ownerID string,
	cursor *collectionCursor,
	limit int,
) ([]CodeDraftDTO, error) {
	list, _ := s.ListDrafts(context.Background(), ownerID, limit)
	sort.Slice(list, func(i, j int) bool {
		if !list[i].UpdatedAt.Equal(list[j].UpdatedAt) {
			return list[i].UpdatedAt.After(list[j].UpdatedAt)
		}
		if list[i].ItemID != list[j].ItemID {
			return list[i].ItemID > list[j].ItemID
		}
		return list[i].Language > list[j].Language
	})
	if cursor != nil {
		filtered := list[:0]
		for _, draft := range list {
			before := draft.UpdatedAt.Before(cursor.UpdatedAt) ||
				(draft.UpdatedAt.Equal(cursor.UpdatedAt) && (draft.ItemID < cursor.ItemID ||
					(draft.ItemID == cursor.ItemID && draft.Language < cursor.Variant)))
			if before {
				filtered = append(filtered, draft)
			}
		}
		list = filtered
	}
	if len(list) > limit {
		list = list[:limit]
	}
	return list, nil
}

func (s *draftTestStore) UpsertDrafts(
	_ context.Context,
	ownerID string,
	drafts []CodeDraftDTO,
) ([]CodeDraftDTO, error) {
	s.owner = ownerID
	if s.drafts == nil {
		s.drafts = make(map[string]CodeDraftDTO)
	}
	out := make([]CodeDraftDTO, 0, len(drafts))
	for _, incoming := range drafts {
		key := draftKey(incoming.ItemID, incoming.Language)
		current, exists := s.drafts[key]
		// Mirrors the SQL upsert: last-write-wins by the client's updatedAt.
		if !exists || !incoming.UpdatedAt.Before(current.UpdatedAt) {
			current = incoming
		}
		s.drafts[key] = current
		out = append(out, current)
	}
	return out, nil
}

func (s *draftTestStore) DeleteDraft(
	_ context.Context,
	ownerID, itemID, language string,
	_ time.Time,
) (bool, error) {
	s.owner = ownerID
	key := draftKey(itemID, language)
	if _, ok := s.drafts[key]; !ok {
		return false, nil
	}
	delete(s.drafts, key)
	return true, nil
}

func newDraftsMux(store Store) *http.ServeMux {
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-authenticated", IsAnonymous: false,
	}})
	handler.SetMemoryRoomItemGate(openLearningItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func serveDrafts(t *testing.T, handler http.Handler, method, body string) *httptest.ResponseRecorder {
	t.Helper()
	var req *http.Request
	if body == "" {
		req = httptest.NewRequest(method, "/api/drafts", nil)
	} else {
		req = httptest.NewRequest(method, "/api/drafts", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

func decodeDrafts(t *testing.T, rec *httptest.ResponseRecorder) []CodeDraftDTO {
	t.Helper()
	var body struct {
		Drafts []CodeDraftDTO `json:"drafts"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode drafts: %v (%s)", err, rec.Body.String())
	}
	return body.Drafts
}

func TestDraftsRoundTripUsesOwnerAndLWW(t *testing.T) {
	store := &draftTestStore{}
	mux := newDraftsMux(store)

	first := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"two-sum","language":"go","code":"func twoSum() {}","updatedAt":"2026-02-01T00:00:00Z"}]}`)
	if first.Code != http.StatusOK {
		t.Fatalf("first put status=%d body=%s", first.Code, first.Body.String())
	}

	// A stale device pushes an older draft for the same (item, language): ignored.
	second := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"two-sum","language":"go","code":"stale","updatedAt":"2026-01-01T00:00:00Z"},`+
			`{"itemId":"two-sum","language":"python","code":"def two_sum(): pass","updatedAt":"2026-01-15T00:00:00Z"}]}`)
	if second.Code != http.StatusOK {
		t.Fatalf("second put status=%d body=%s", second.Code, second.Body.String())
	}
	merged := decodeDrafts(t, second)
	for _, d := range merged {
		if d.ItemID == "two-sum" && d.Language == "go" && d.Code != "func twoSum() {}" {
			t.Fatalf("older push must not clobber newer draft, got %q", d.Code)
		}
	}

	got := serveDrafts(t, mux, http.MethodGet, "")
	if got.Code != http.StatusOK {
		t.Fatalf("get status=%d body=%s", got.Code, got.Body.String())
	}
	list := decodeDrafts(t, got)
	if len(list) != 2 {
		t.Fatalf("expected 2 drafts (go + python), got %d: %v", len(list), list)
	}
	if store.owner != "learner-authenticated" {
		t.Fatalf("store must be owner-scoped, got %q", store.owner)
	}
}

func TestDraftsPagedGetUsesStableCursor(t *testing.T) {
	stamp := time.Date(2026, 2, 1, 0, 0, 0, 0, time.UTC)
	store := &draftTestStore{drafts: map[string]CodeDraftDTO{
		draftKey("a", "go"): {ItemID: "a", Language: "go", Code: "a", UpdatedAt: stamp},
		draftKey("b", "go"): {ItemID: "b", Language: "go", Code: "b", UpdatedAt: stamp},
		draftKey("c", "go"): {ItemID: "c", Language: "go", Code: "c", UpdatedAt: stamp},
	}}
	mux := newDraftsMux(store)
	firstReq := httptest.NewRequest(http.MethodGet, "/api/drafts?paged=1&limit=2", nil)
	first := httptest.NewRecorder()
	mux.ServeHTTP(first, firstReq)
	if first.Code != http.StatusOK {
		t.Fatalf("first page status=%d body=%s", first.Code, first.Body.String())
	}
	var page struct {
		Drafts     []CodeDraftDTO `json:"drafts"`
		NextCursor string         `json:"nextCursor"`
	}
	if err := json.Unmarshal(first.Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	if len(page.Drafts) != 2 || page.NextCursor == "" {
		t.Fatalf("first page=%v cursor=%q", page.Drafts, page.NextCursor)
	}
	secondReq := httptest.NewRequest(http.MethodGet, "/api/drafts?paged=1&limit=2&cursor="+page.NextCursor, nil)
	second := httptest.NewRecorder()
	mux.ServeHTTP(second, secondReq)
	if second.Code != http.StatusOK {
		t.Fatalf("second page status=%d body=%s", second.Code, second.Body.String())
	}
	var last struct {
		Drafts     []CodeDraftDTO `json:"drafts"`
		NextCursor string         `json:"nextCursor"`
	}
	if err := json.Unmarshal(second.Body.Bytes(), &last); err != nil {
		t.Fatal(err)
	}
	if len(last.Drafts) != 1 || last.NextCursor != "" || last.Drafts[0].ItemID != "a" {
		t.Fatalf("last page=%v cursor=%q", last.Drafts, last.NextCursor)
	}
}

func TestDraftsPutValidation(t *testing.T) {
	store := &draftTestStore{}
	mux := newDraftsMux(store)

	oversized := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"two-sum","language":"go","code":"`+strings.Repeat("x", maxDraftCode+1)+`","updatedAt":"2026-02-01T00:00:00Z"}]}`)
	if oversized.Code != http.StatusBadRequest {
		t.Fatalf("oversized draft status=%d, want 400", oversized.Code)
	}

	missing := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"","language":"go","code":"x"}]}`)
	if missing.Code != http.StatusBadRequest {
		t.Fatalf("missing itemId status=%d, want 400", missing.Code)
	}

	empty := serveDrafts(t, mux, http.MethodPut, `{"drafts":[]}`)
	if empty.Code != http.StatusOK {
		t.Fatalf("empty push status=%d, want 200", empty.Code)
	}
	if len(store.drafts) != 0 {
		t.Fatalf("rejected pushes must not persist, got %v", store.drafts)
	}
}

func TestDraftsDeleteRemovesByItemAndLanguage(t *testing.T) {
	store := &draftTestStore{}
	mux := newDraftsMux(store)

	put := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"two-sum","language":"go","code":"a","updatedAt":"2026-02-01T00:00:00Z"},`+
			`{"itemId":"two-sum","language":"python","code":"b","updatedAt":"2026-02-01T00:00:00Z"}]}`)
	if put.Code != http.StatusOK {
		t.Fatalf("put status=%d body=%s", put.Code, put.Body.String())
	}

	req := httptest.NewRequest(http.MethodDelete, "/api/drafts/two-sum?language=go", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("delete status=%d body=%s", rec.Code, rec.Body.String())
	}
	if _, ok := store.drafts[draftKey("two-sum", "go")]; ok {
		t.Fatal("go draft must be deleted")
	}
	if _, ok := store.drafts[draftKey("two-sum", "python")]; !ok {
		t.Fatal("python draft for the same item must survive")
	}
	if store.owner != "learner-authenticated" {
		t.Fatalf("delete must be owner-scoped, got %q", store.owner)
	}
}

func TestDraftsDeleteValidation(t *testing.T) {
	store := &draftTestStore{}
	mux := newDraftsMux(store)

	missingLanguage := httptest.NewRequest(http.MethodDelete, "/api/drafts/two-sum", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, missingLanguage)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("missing language status=%d, want 400", rec.Code)
	}

	absent := httptest.NewRequest(http.MethodDelete, "/api/drafts/never-saved?language=go", nil)
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, absent)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("absent draft status=%d, want 404", rec.Code)
	}
}

func TestDraftsDeleteRequiresSignIn(t *testing.T) {
	store := &draftTestStore{}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "guest", IsAnonymous: true,
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	req := httptest.NewRequest(http.MethodDelete, "/api/drafts/two-sum?language=go", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous delete status=%d, want 401", rec.Code)
	}
}

func TestDraftsRequireSignIn(t *testing.T) {
	store := &draftTestStore{}
	handler := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "guest", IsAnonymous: true,
	}})
	mux := http.NewServeMux()
	handler.Register(mux)

	got := serveDrafts(t, mux, http.MethodGet, "")
	if got.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous get status=%d, want 401", got.Code)
	}
	put := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"two-sum","language":"go","code":"x","updatedAt":"2026-02-01T00:00:00Z"}]}`)
	if put.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous put status=%d, want 401", put.Code)
	}
}

// The learn client clears a draft by pushing a normal row with code "" through
// the ordinary PUT channel (no DELETE) — validation must accept it and LWW must
// round-trip the emptiness so a clear is durable across devices and sessions.
func TestDraftsEmptyCodeUpsertRoundTrips(t *testing.T) {
	store := &draftTestStore{}
	mux := newDraftsMux(store)

	put := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"two-sum","language":"go","code":"func twoSum() {}","updatedAt":"2026-02-01T00:00:00Z"}]}`)
	if put.Code != http.StatusOK {
		t.Fatalf("seed put status=%d body=%s", put.Code, put.Body.String())
	}

	clear := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"two-sum","language":"go","code":"","updatedAt":"2026-02-02T00:00:00Z"}]}`)
	if clear.Code != http.StatusOK {
		t.Fatalf("empty-code put status=%d body=%s", clear.Code, clear.Body.String())
	}

	got := serveDrafts(t, mux, http.MethodGet, "")
	list := decodeDrafts(t, got)
	if len(list) != 1 || list[0].Code != "" {
		t.Fatalf("empty code must round-trip as a stored row, got %v", list)
	}

	// A stale device pushing the pre-clear code must not resurrect the draft.
	stale := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"two-sum","language":"go","code":"func twoSum() {}","updatedAt":"2026-01-31T00:00:00Z"}]}`)
	if stale.Code != http.StatusOK {
		t.Fatalf("stale put status=%d body=%s", stale.Code, stale.Body.String())
	}
	if d := store.drafts[draftKey("two-sum", "go")]; d.Code != "" {
		t.Fatalf("older push must not clobber a newer clear, got %q", d.Code)
	}
}

func TestDraftsZeroUpdatedAtStillAccepted(t *testing.T) {
	store := &draftTestStore{}
	mux := newDraftsMux(store)

	put := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"binary-search","language":"go","code":"x"}]}`)
	if put.Code != http.StatusOK {
		t.Fatalf("put without updatedAt status=%d body=%s", put.Code, put.Body.String())
	}
	key := draftKey("binary-search", "go")
	if _, ok := store.drafts[key]; !ok {
		t.Fatalf("draft not stored: %v", store.drafts)
	}
	// Repository fills a zero updatedAt with now(); the fake keeps the zero value,
	// so a later real edit must still win.
	later := serveDrafts(t, mux, http.MethodPut,
		`{"drafts":[{"itemId":"binary-search","language":"go","code":"y","updatedAt":"`+
			time.Now().UTC().Format(time.RFC3339)+`"}]}`)
	if later.Code != http.StatusOK {
		t.Fatalf("later put status=%d", later.Code)
	}
	if store.drafts[key].Code != "y" {
		t.Fatalf("later edit must win, got %q", store.drafts[key].Code)
	}
}
