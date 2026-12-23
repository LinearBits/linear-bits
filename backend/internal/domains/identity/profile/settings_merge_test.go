package profile

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

type settingsMergeStore struct {
	integrationStore
	settings json.RawMessage
}

func (s *settingsMergeStore) GetProfileSettings(context.Context, string) (json.RawMessage, error) {
	if len(s.settings) == 0 {
		return json.RawMessage(`{}`), nil
	}
	return s.settings, nil
}

func (s *settingsMergeStore) SaveProfileSettings(_ context.Context, _ string, settings json.RawMessage) error {
	s.settings = append(json.RawMessage(nil), settings...)
	return nil
}

func TestProfileSettingsPutMergesExistingKeys(t *testing.T) {
	store := &settingsMergeStore{
		settings: json.RawMessage(`{"theme":"dark","programmingLanguage":"go"}`),
	}
	mux := http.NewServeMux()
	NewHandler(store, integrationAuth{}).Register(mux)

	req := httptest.NewRequest(http.MethodPut, "/api/profiles/me/settings",
		strings.NewReader(`{"programmingLanguage":"python"}`))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got map[string]any
	if err := json.Unmarshal(store.settings, &got); err != nil {
		t.Fatal(err)
	}
	if got["theme"] != "dark" {
		t.Fatalf("theme wiped: %#v", got)
	}
	if got["programmingLanguage"] != "python" {
		t.Fatalf("language not updated: %#v", got)
	}
}

func putSettings(t *testing.T, mux http.Handler, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(http.MethodPut, "/api/profiles/me/settings", strings.NewReader(body))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

// brief keeps a failure message readable when the response echoes a whole document.
func brief(body string) string {
	if len(body) > 120 {
		return body[:120] + "..."
	}
	return body
}

func settingsWith(t *testing.T, entries map[string]any) json.RawMessage {
	t.Helper()
	raw, err := json.Marshal(entries)
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

// The cap on a request body only bounds the patch. Every PUT merges into what is
// already stored, so without a cap on the result an account could add a new key
// per request until the document was megabytes, and every later read, merge and
// export would load all of it.
func TestProfileSettingsPutCapsTheMergedDocument(t *testing.T) {
	store := &settingsMergeStore{}
	mux := http.NewServeMux()
	NewHandler(store, integrationAuth{}).Register(mux)

	accepted := 0
	for i := 0; i < 20; i++ {
		body := settingsWith(t, map[string]any{fmt.Sprintf("k%02d", i): strings.Repeat("x", 60_000)})
		rec := putSettings(t, mux, string(body))
		switch rec.Code {
		case http.StatusOK:
			accepted++
		case http.StatusRequestEntityTooLarge:
		default:
			t.Fatalf("PUT %d: status=%d body=%s", i, rec.Code, brief(rec.Body.String()))
		}
	}
	if accepted != 1 {
		t.Fatalf("%d of 20 PUTs of 60 KB were accepted; only the first fits under the %d byte cap", accepted, maxSettingsBytes)
	}
	if len(store.settings) > maxSettingsBytes {
		t.Fatalf("stored settings grew to %d bytes, past the %d byte cap", len(store.settings), maxSettingsBytes)
	}

	// Removing a key frees room again.
	if rec := putSettings(t, mux, `{"k00":null,"theme":"dark"}`); rec.Code != http.StatusOK {
		t.Fatalf("deleting a key to make room: status=%d body=%s", rec.Code, brief(rec.Body.String()))
	}
	if rec := putSettings(t, mux, string(settingsWith(t, map[string]any{"k99": strings.Repeat("y", 60_000)}))); rec.Code != http.StatusOK {
		t.Fatalf("a key that fits after the delete: status=%d body=%s", rec.Code, brief(rec.Body.String()))
	}
}

// A document stored before the cap existed can already be over it. Locking its
// owner out of every edit would turn a limit into an outage, so an edit that
// does not make it bigger still goes through, and growth is refused.
func TestProfileSettingsPutLetsAnOversizedDocumentOnlyShrink(t *testing.T) {
	store := &settingsMergeStore{settings: settingsWith(t, map[string]any{
		"a": strings.Repeat("a", 50_000), "b": strings.Repeat("b", 50_000), "theme": "dark",
	})}
	mux := http.NewServeMux()
	NewHandler(store, integrationAuth{}).Register(mux)

	if rec := putSettings(t, mux, `{"theme":"darker"}`); rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("growing an oversized document: status=%d body=%s", rec.Code, brief(rec.Body.String()))
	}
	if rec := putSettings(t, mux, `{"theme":"dk"}`); rec.Code != http.StatusOK {
		t.Fatalf("an edit that shrinks it: status=%d body=%s", rec.Code, brief(rec.Body.String()))
	}
	if rec := putSettings(t, mux, `{"b":null}`); rec.Code != http.StatusOK {
		t.Fatalf("removing a key: status=%d body=%s", rec.Code, brief(rec.Body.String()))
	}
	if len(store.settings) > maxSettingsBytes {
		t.Fatalf("still %d bytes after removing a 50 KB key", len(store.settings))
	}
	if rec := putSettings(t, mux, string(settingsWith(t, map[string]any{"c": strings.Repeat("c", 10_000)}))); rec.Code != http.StatusOK {
		t.Fatalf("a key that fits under the cap again: status=%d body=%s", rec.Code, brief(rec.Body.String()))
	}
}

// lockedSettingsStore stands in for the Postgres repository: the merge runs
// against the stored document inside one critical section, the way the
// select … for update transaction serializes concurrent PUTs.
type lockedSettingsStore struct {
	settingsMergeStore
	mu     sync.Mutex
	merges int
}

func (s *lockedSettingsStore) MergeProfileSettings(ctx context.Context, id string, merge func(json.RawMessage) (json.RawMessage, error)) (json.RawMessage, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.merges++
	existing, _ := s.GetProfileSettings(ctx, id)
	out, err := merge(existing)
	if err != nil {
		return nil, err
	}
	return out, s.SaveProfileSettings(ctx, id, out)
}

// Two tabs saving different keys at once must both land. Through the
// read-then-write fallback each merged into the same snapshot and the later
// write dropped the other tab's key.
func TestProfileSettingsPutMergesUnderTheStoreLock(t *testing.T) {
	store := &lockedSettingsStore{}
	mux := http.NewServeMux()
	NewHandler(store, integrationAuth{}).Register(mux)

	const writers = 16
	var wg sync.WaitGroup
	for i := 0; i < writers; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if rec := putSettings(t, mux, fmt.Sprintf(`{"k%02d":true}`, i)); rec.Code != http.StatusOK {
				t.Errorf("PUT %d: status=%d body=%s", i, rec.Code, rec.Body.String())
			}
		}(i)
	}
	wg.Wait()
	var got map[string]any
	if err := json.Unmarshal(store.settings, &got); err != nil {
		t.Fatal(err)
	}
	if len(got) != writers || store.merges != writers {
		t.Fatalf("kept %d of %d keys over %d locked merges: %v", len(got), writers, store.merges, got)
	}

	if rec := putSettings(t, mux, string(settingsWith(t, map[string]any{"a": strings.Repeat("a", 40_000)}))); rec.Code != http.StatusOK {
		t.Fatalf("a key under the cap: status=%d", rec.Code)
	}
	if rec := putSettings(t, mux, string(settingsWith(t, map[string]any{"b": strings.Repeat("b", 40_000)}))); rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("a merge past the cap through the lock: status=%d", rec.Code)
	}
}

// Two tabs loaded the memory room at revision 0. Tab A saves; tab B's save of
// its older room must be refused rather than replace A's edit, while a save of
// a different document (the stories) from the same stale read still lands.
func TestProfileSettingsPutRefusesAStaleDocumentRevision(t *testing.T) {
	store := &lockedSettingsStore{}
	mux := http.NewServeMux()
	NewHandler(store, integrationAuth{}).Register(mux)

	if rec := putSettings(t, mux, `{"memoryAlphabetRoom":{"title":"A"},"expectedRevisions":{"memoryAlphabetRoom":0}}`); rec.Code != http.StatusOK {
		t.Fatalf("tab A: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := putSettings(t, mux, `{"memoryAlphabetRoom":{"title":"B"},"expectedRevisions":{"memoryAlphabetRoom":0}}`); rec.Code != http.StatusConflict {
		t.Fatalf("tab B over a newer room: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := putSettings(t, mux, `{"memoryAlphabetStories":{"stories":[]},"expectedRevisions":{"memoryAlphabetStories":0},"settingsRevisions":{"memoryAlphabetRoom":0}}`); rec.Code != http.StatusOK {
		t.Fatalf("tab B stories: status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got struct {
		Room      map[string]any   `json:"memoryAlphabetRoom"`
		Revisions map[string]int64 `json:"settingsRevisions"`
		Expected  any              `json:"expectedRevisions"`
	}
	if err := json.Unmarshal(store.settings, &got); err != nil {
		t.Fatal(err)
	}
	if got.Room["title"] != "A" {
		t.Fatalf("room = %v, want tab A's", got.Room)
	}
	if got.Revisions["memoryAlphabetRoom"] != 1 || got.Revisions["memoryAlphabetStories"] != 1 {
		t.Fatalf("revisions = %v; a client-sent settingsRevisions must not reset them", got.Revisions)
	}
	if got.Expected != nil {
		t.Fatalf("expectedRevisions was stored: %v", got.Expected)
	}
	// An unchanged document does not move its revision.
	if rec := putSettings(t, mux, `{"memoryAlphabetRoom":{"title":"A"},"expectedRevisions":{"memoryAlphabetRoom":1}}`); rec.Code != http.StatusOK {
		t.Fatalf("unchanged room: status=%d", rec.Code)
	}
	if rec := putSettings(t, mux, `{"memoryAlphabetRoom":{"title":"C"},"expectedRevisions":{"memoryAlphabetRoom":1}}`); rec.Code != http.StatusOK {
		t.Fatalf("revision 1 after an unchanged save: status=%d", rec.Code)
	}
	if rec := putSettings(t, mux, `{"theme":"dark","expectedRevisions":{"theme":0}}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("revision for a non-document key: status=%d", rec.Code)
	}
}

// Jobs saves its whole namespace (saved searches, presets) from any tab, so a
// stale write is refused like the other document settings.
func TestProfileSettingsPutRevisionsTheJobsNamespace(t *testing.T) {
	store := &lockedSettingsStore{}
	mux := http.NewServeMux()
	NewHandler(store, integrationAuth{}).Register(mux)

	if rec := putSettings(t, mux, `{"jobs":{"savedSearches":[{"id":"a"}]},"expectedRevisions":{"jobs":0}}`); rec.Code != http.StatusOK {
		t.Fatalf("first write: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := putSettings(t, mux, `{"jobs":{"savedSearches":[]},"expectedRevisions":{"jobs":0}}`); rec.Code != http.StatusConflict {
		t.Fatalf("stale write: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := putSettings(t, mux, `{"jobs":{"savedSearches":[]},"expectedRevisions":{"jobs":1}}`); rec.Code != http.StatusOK {
		t.Fatalf("fresh write: status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// jsonb refuses a NUL, so a patch carrying one in a key or value failed the
// save with a 500 on every retry; it is dropped before the merge.
func TestProfileSettingsPutDropsNUL(t *testing.T) {
	store := &settingsMergeStore{}
	mux := http.NewServeMux()
	NewHandler(store, integrationAuth{}).Register(mux)
	rec := putSettings(t, mux, `{"note\u0000":"a\u0000b"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, brief(rec.Body.String()))
	}
	if strings.Contains(string(store.settings), `\u0000`) {
		t.Fatalf("stored settings still carry NUL: %s", store.settings)
	}
	var got map[string]any
	if err := json.Unmarshal(store.settings, &got); err != nil {
		t.Fatal(err)
	}
	if got["note"] != "ab" {
		t.Fatalf("settings = %#v, want note=ab", got)
	}
}
