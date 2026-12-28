package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"sort"
	"strings"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// setDeltaTestStore keeps bookmarks and tags per owner behind one mutex — the
// serialization the repository gets from its per-owner advisory lock — so the
// handlers can be driven the way several devices on one account drive them.
type setDeltaTestStore struct {
	Store
	mu          sync.Mutex
	bookmarks   map[string][]string
	tags        map[string]map[string][]string
	bookmarkCap int
	tagItemCap  int
	writes      int
}

func newSetDeltaTestStore() *setDeltaTestStore {
	return &setDeltaTestStore{
		bookmarks:   map[string][]string{},
		tags:        map[string]map[string][]string{},
		bookmarkCap: maxBookmarks,
		tagItemCap:  maxProblemTagItems,
	}
}

func (s *setDeltaTestStore) ListBookmarks(_ context.Context, ownerID string, _ int) ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]string{}, s.bookmarks[ownerID]...), nil
}

func (s *setDeltaTestStore) ApplyBookmarkDelta(_ context.Context, ownerID string, add, remove []string) ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.writes++
	drop := map[string]bool{}
	for _, id := range remove {
		drop[id] = true
	}
	next := []string{}
	have := map[string]bool{}
	for _, id := range s.bookmarks[ownerID] {
		if !drop[id] {
			next = append(next, id)
			have[id] = true
		}
	}
	for _, id := range add {
		if !have[id] {
			next = append(next, id)
			have[id] = true
		}
	}
	if len(next) > s.bookmarkCap && len(next) > len(s.bookmarks[ownerID]) {
		return nil, errLearnerSetFull
	}
	s.bookmarks[ownerID] = next
	return append([]string{}, next...), nil
}

func (s *setDeltaTestStore) ApplyProblemTagDelta(_ context.Context, ownerID string, add, remove []ProblemTagDTO) ([]ProblemTagDTO, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.writes++
	if s.tags[ownerID] == nil {
		s.tags[ownerID] = map[string][]string{}
	}
	upserts, deletes := planProblemTagDelta(s.tags[ownerID], add, remove)
	created := 0
	for _, row := range upserts {
		if _, existed := s.tags[ownerID][row.ItemID]; !existed {
			created++
		}
	}
	if created > 0 && len(s.tags[ownerID])-len(deletes)+created > s.tagItemCap {
		return nil, errLearnerSetFull
	}
	for _, id := range deletes {
		delete(s.tags[ownerID], id)
	}
	for _, row := range upserts {
		s.tags[ownerID][row.ItemID] = row.Tags
	}
	out := make([]ProblemTagDTO, 0, len(s.tags[ownerID]))
	for id, tags := range s.tags[ownerID] {
		out = append(out, ProblemTagDTO{ItemID: id, Tags: tags})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ItemID < out[j].ItemID })
	return out, nil
}

// setDeltaLockedGate locks the ids it names and opens every other one.
type setDeltaLockedGate map[string]bool

func (g setDeltaLockedGate) ItemsLockedForProfileIDs(
	_ context.Context, _ *identitykit.Profile, ids []string,
) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = g[id]
	}
	return out
}

func setDeltaHandler(store Store, owner string, locked ...string) *Handler {
	h := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{ID: owner, PlanID: "free"}})
	gate := setDeltaLockedGate{}
	for _, id := range locked {
		gate[id] = true
	}
	h.memoryRoomItems = gate
	return h
}

func patchBookmarks(h *Handler, body string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	h.handlePatchBookmarks(rec, httptest.NewRequest(http.MethodPatch, "/api/bookmarks", strings.NewReader(body)))
	return rec
}

func patchProblemTags(h *Handler, body string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	h.handlePatchProblemTags(rec, httptest.NewRequest(http.MethodPatch, "/api/problem-tags", strings.NewReader(body)))
	return rec
}

func sortedCopy(ids []string) []string {
	out := append([]string{}, ids...)
	sort.Strings(out)
	return out
}

func TestSetDeltaRoutesAreRegistered(t *testing.T) {
	mux := http.NewServeMux()
	NewHandler(newSetDeltaTestStore(), nil).Register(mux)
	for _, path := range []string{"/api/bookmarks", "/api/problem-tags"} {
		if _, pattern := mux.Handler(httptest.NewRequest(http.MethodGet, path, nil)); pattern != "GET "+path {
			t.Fatalf("GET %s routed to %q", path, pattern)
		}
		if _, pattern := mux.Handler(httptest.NewRequest(http.MethodPatch, path, nil)); pattern != "PATCH "+path {
			t.Fatalf("PATCH %s routed to %q", path, pattern)
		}
		if _, pattern := mux.Handler(httptest.NewRequest(http.MethodPut, path, nil)); pattern == "PUT "+path {
			t.Fatalf("retired PUT %s is still registered", path)
		}
	}
}

// The reported loss: device B saves five bookmarks, then a tab on device A
// that still shows the older list toggles one.
func TestBookmarkDeltaFromAStaleDeviceKeepsTheOtherDevicesBookmarks(t *testing.T) {
	store := newSetDeltaTestStore()
	store.bookmarks["owner"] = []string{"old"}
	h := setDeltaHandler(store, "owner")

	if rec := patchBookmarks(h, `{"add":["b1","b2","b3","b4","b5"],"remove":[]}`); rec.Code != http.StatusOK {
		t.Fatalf("device B status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec := patchBookmarks(h, `{"add":["a1"],"remove":["old"]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("device A status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		ItemIDs []string `json:"itemIds"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	want := []string{"a1", "b1", "b2", "b3", "b4", "b5"}
	if got := sortedCopy(body.ItemIDs); !reflect.DeepEqual(got, want) {
		t.Fatalf("response=%v want %v", got, want)
	}
	if got := sortedCopy(store.bookmarks["owner"]); !reflect.DeepEqual(got, want) {
		t.Fatalf("stored=%v want %v", got, want)
	}
}

func TestBookmarkDeltasFromConcurrentDevicesAllLand(t *testing.T) {
	store := newSetDeltaTestStore()
	h := setDeltaHandler(store, "owner")
	devices := []string{"phone", "laptop", "tablet", "desktop"}
	var wg sync.WaitGroup
	for _, device := range devices {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for _, n := range []string{"1", "2", "3"} {
				if rec := patchBookmarks(h, `{"add":["`+device+`-`+n+`"]}`); rec.Code != http.StatusOK {
					t.Errorf("%s status=%d", device, rec.Code)
				}
			}
		}()
	}
	wg.Wait()
	if got := len(store.bookmarks["owner"]); got != len(devices)*3 {
		t.Fatalf("stored %d bookmarks, want %d: %v", got, len(devices)*3, store.bookmarks["owner"])
	}
}

func TestBookmarkDeltaIsIdempotent(t *testing.T) {
	store := newSetDeltaTestStore()
	store.bookmarks["owner"] = []string{"kept", "saved"}
	h := setDeltaHandler(store, "owner")
	for range 2 {
		rec := patchBookmarks(h, `{"add":["saved","new"],"remove":["never-saved"]}`)
		if rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		if got := store.bookmarks["owner"]; !reflect.DeepEqual(got, []string{"kept", "saved", "new"}) {
			t.Fatalf("stored=%v", got)
		}
	}
	// Nothing to change still answers with the stored set.
	rec := patchBookmarks(h, `{}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"itemIds":["kept","saved","new"]`) {
		t.Fatalf("empty delta status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestBookmarkDeltaIsOwnerScoped(t *testing.T) {
	store := newSetDeltaTestStore()
	store.bookmarks["owner"] = []string{"two-sum"}
	rec := patchBookmarks(setDeltaHandler(store, "other"), `{"add":["lru-cache"],"remove":["two-sum"]}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"itemIds":["lru-cache"]`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := store.bookmarks["owner"]; !reflect.DeepEqual(got, []string{"two-sum"}) {
		t.Fatalf("another owner's bookmarks changed: %v", got)
	}

	anonymous := NewHandler(store, coachingTestAuth{profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}})
	if rec := patchBookmarks(anonymous, `{"add":["x"]}`); rec.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous status=%d want 401", rec.Code)
	}
}

func TestBookmarkDeltaValidationAndCaps(t *testing.T) {
	ids := make([]string, maxBookmarks+1)
	for i := range ids {
		ids[i] = "item-" + itoaSetDelta(i)
	}
	oversized, _ := json.Marshal(map[string][]string{"add": ids})
	for _, tc := range []struct{ name, body string }{
		{"blank id", `{"add":["  "]}`},
		{"overlong id", `{"remove":["` + strings.Repeat("x", maxLearningID+1) + `"]}`},
		{"duplicate add", `{"add":["a","a"]}`},
		{"id in both directions", `{"add":["a"],"remove":[" a "]}`},
		{"delta over the cap", string(oversized)},
		{"trailing json", `{"add":["a"]} {}`},
	} {
		store := newSetDeltaTestStore()
		rec := patchBookmarks(setDeltaHandler(store, "owner"), tc.body)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("%s: status=%d want 400", tc.name, rec.Code)
		}
		if store.writes != 0 {
			t.Fatalf("%s: store was written", tc.name)
		}
	}

	// A full set refuses to grow, and still lets the learner make room.
	store := newSetDeltaTestStore()
	store.bookmarkCap = 2
	store.bookmarks["owner"] = []string{"one", "two"}
	h := setDeltaHandler(store, "owner")
	if rec := patchBookmarks(h, `{"add":["three"]}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("add to a full set status=%d want 400", rec.Code)
	}
	if got := store.bookmarks["owner"]; !reflect.DeepEqual(got, []string{"one", "two"}) {
		t.Fatalf("rejected add changed the set: %v", got)
	}
	if rec := patchBookmarks(h, `{"add":["three"],"remove":["one"]}`); rec.Code != http.StatusOK {
		t.Fatalf("swap status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func itoaSetDelta(n int) string {
	raw, _ := json.Marshal(n)
	return string(raw)
}

func TestBookmarkDeltaNeitherSavesNorErasesLockedItems(t *testing.T) {
	store := newSetDeltaTestStore()
	store.bookmarks["owner"] = []string{"premium-old", "free-old"}
	h := setDeltaHandler(store, "owner", "premium-old", "premium-new")
	rec := patchBookmarks(h, `{"add":["premium-new","free-new"],"remove":["premium-old","free-old"]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := store.bookmarks["owner"]; !reflect.DeepEqual(got, []string{"premium-old", "free-new"}) {
		t.Fatalf("stored=%v want [premium-old free-new]", got)
	}
}

func TestBookmarkDeltaNeedsADeltaCapableStore(t *testing.T) {
	rec := patchBookmarks(setDeltaHandler(&legacyBoundaryStore{}, "owner"), `{"add":["a"]}`)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d want 503", rec.Code)
	}
}

func TestProblemTagDeltaMergesPerTagAcrossDevices(t *testing.T) {
	store := newSetDeltaTestStore()
	store.tags["owner"] = map[string][]string{"two-sum": {"revisit"}}
	h := setDeltaHandler(store, "owner")

	// Device B tags two problems; a stale tab on device A then retags one of them.
	if rec := patchProblemTags(h, `{"add":[{"itemId":"two-sum","tags":["#Tricky"]},{"itemId":"lru-cache","tags":["asked at x"]}]}`); rec.Code != http.StatusOK {
		t.Fatalf("device B status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec := patchProblemTags(h, `{"add":[{"itemId":"two-sum","tags":["warmup"]}],"remove":[{"itemId":"two-sum","tags":["revisit"]}]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("device A status=%d body=%s", rec.Code, rec.Body.String())
	}
	want := map[string][]string{"two-sum": {"tricky", "warmup"}, "lru-cache": {"asked at x"}}
	if !reflect.DeepEqual(store.tags["owner"], want) {
		t.Fatalf("stored=%v want %v", store.tags["owner"], want)
	}
	var body struct {
		Items []ProblemTagDTO `json:"items"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Items) != 2 {
		t.Fatalf("response should carry the whole set: %+v", body.Items)
	}

	// Idempotent: the same delta again changes nothing, and removing the last
	// tag removes the row.
	patchProblemTags(h, `{"add":[{"itemId":"two-sum","tags":["warmup"]}],"remove":[{"itemId":"two-sum","tags":["revisit"]}]}`)
	if !reflect.DeepEqual(store.tags["owner"], want) {
		t.Fatalf("repeat changed the set: %v", store.tags["owner"])
	}
	patchProblemTags(h, `{"remove":[{"itemId":"lru-cache","tags":["asked at x","never-there"]},{"itemId":"untagged","tags":["x"]}]}`)
	if _, kept := store.tags["owner"]["lru-cache"]; kept || len(store.tags["owner"]) != 1 {
		t.Fatalf("emptied row should be gone: %v", store.tags["owner"])
	}
}

func TestProblemTagDeltaIsOwnerScopedAndRespectsLocks(t *testing.T) {
	store := newSetDeltaTestStore()
	store.tags["owner"] = map[string][]string{"premium-old": {"later"}}
	patchProblemTags(setDeltaHandler(store, "other"), `{"add":[{"itemId":"two-sum","tags":["mine"]}],"remove":[{"itemId":"premium-old","tags":["later"]}]}`)
	if !reflect.DeepEqual(store.tags["owner"], map[string][]string{"premium-old": {"later"}}) {
		t.Fatalf("another owner's tags changed: %v", store.tags["owner"])
	}

	h := setDeltaHandler(store, "owner", "premium-old", "premium-new")
	rec := patchProblemTags(h, `{"add":[{"itemId":"premium-new","tags":["blocked"]},{"itemId":"free","tags":["ok"]}],"remove":[{"itemId":"premium-old","tags":["later"]}]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	want := map[string][]string{"premium-old": {"later"}, "free": {"ok"}}
	if !reflect.DeepEqual(store.tags["owner"], want) {
		t.Fatalf("stored=%v want %v", store.tags["owner"], want)
	}
}

func TestProblemTagDeltaValidationAndCaps(t *testing.T) {
	tooManyTags := make([]string, maxTagsPerItem+1)
	for i := range tooManyTags {
		tooManyTags[i] = "t" + itoaSetDelta(i)
	}
	wideRow, _ := json.Marshal(map[string]any{"add": []ProblemTagDTO{{ItemID: "a", Tags: tooManyTags}}})
	rows := make([]ProblemTagDTO, maxProblemTagItems/2+1)
	for i := range rows {
		rows[i] = ProblemTagDTO{ItemID: "item-" + itoaSetDelta(i), Tags: []string{"x"}}
	}
	longDelta, _ := json.Marshal(map[string]any{"add": rows, "remove": rows})
	for _, tc := range []struct{ name, body string }{
		{"tag over the length cap", `{"add":[{"itemId":"a","tags":["` + strings.Repeat("x", maxProblemTagLength+1) + `"]}]}`},
		{"too many tags on one row", string(wideRow)},
		{"row without tags", `{"remove":[{"itemId":"a","tags":[]}]}`},
		{"blank item id", `{"add":[{"itemId":" ","tags":["x"]}]}`},
		{"duplicate item", `{"add":[{"itemId":"a","tags":["x"]},{"itemId":"a","tags":["y"]}]}`},
		{"tag in both directions", `{"add":[{"itemId":"a","tags":["Tricky"]}],"remove":[{"itemId":"a","tags":["#tricky"]}]}`},
		{"delta over the cap", string(longDelta)},
	} {
		store := newSetDeltaTestStore()
		rec := patchProblemTags(setDeltaHandler(store, "owner"), tc.body)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("%s: status=%d want 400", tc.name, rec.Code)
		}
		if store.writes != 0 {
			t.Fatalf("%s: store was written", tc.name)
		}
	}

	store := newSetDeltaTestStore()
	store.tagItemCap = 1
	store.tags["owner"] = map[string][]string{"one": {"x"}}
	h := setDeltaHandler(store, "owner")
	if rec := patchProblemTags(h, `{"add":[{"itemId":"two","tags":["y"]}]}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("new item in a full set status=%d want 400", rec.Code)
	}
	if rec := patchProblemTags(h, `{"add":[{"itemId":"one","tags":["y"]}]}`); rec.Code != http.StatusOK {
		t.Fatalf("tagging an existing item in a full set status=%d", rec.Code)
	}
}

func TestApplyProblemTagDelta(t *testing.T) {
	full := make([]string, maxTagsPerItem)
	for i := range full {
		full[i] = "t" + itoaSetDelta(i)
	}
	for _, tc := range []struct {
		name                       string
		current, add, remove, want []string
	}{
		{"appends new tags in order", []string{"a"}, []string{"c", "b"}, nil, []string{"a", "c", "b"}},
		{"adding a present tag keeps its place", []string{"a", "b"}, []string{"a"}, nil, []string{"a", "b"}},
		{"removing a missing tag is a no-op", []string{"a"}, nil, []string{"z"}, []string{"a"}},
		{"removes before adding", []string{"a", "b"}, []string{"c"}, []string{"a"}, []string{"b", "c"}},
		{"can empty an item", []string{"a"}, nil, []string{"a"}, []string{}},
		{"drops additions past the per-item cap", full, []string{"overflow"}, nil, full},
		{"a removal makes room under the cap", full, []string{"fits"}, []string{"t0"}, append(append([]string{}, full[1:]...), "fits")},
	} {
		if got := applyProblemTagDelta(tc.current, tc.add, tc.remove); !reflect.DeepEqual(got, tc.want) {
			t.Fatalf("%s: got %v want %v", tc.name, got, tc.want)
		}
	}
}

func TestPlanProblemTagDeltaWritesOnlyWhatChanged(t *testing.T) {
	current := map[string][]string{"same": {"a"}, "grow": {"a"}, "empty": {"a"}}
	upserts, deletes := planProblemTagDelta(current,
		[]ProblemTagDTO{{ItemID: "same", Tags: []string{"a"}}, {ItemID: "grow", Tags: []string{"b"}}, {ItemID: "new", Tags: []string{"n"}}},
		[]ProblemTagDTO{{ItemID: "empty", Tags: []string{"a"}}, {ItemID: "absent", Tags: []string{"a"}}},
	)
	wantUpserts := []ProblemTagDTO{{ItemID: "grow", Tags: []string{"a", "b"}}, {ItemID: "new", Tags: []string{"n"}}}
	if !reflect.DeepEqual(upserts, wantUpserts) {
		t.Fatalf("upserts=%+v want %+v", upserts, wantUpserts)
	}
	if !reflect.DeepEqual(deletes, []string{"empty"}) {
		t.Fatalf("deletes=%v want [empty]", deletes)
	}
}
