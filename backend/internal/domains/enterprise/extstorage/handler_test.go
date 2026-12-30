package extstorage

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"sort"
	"strconv"
	"strings"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/extkit"
)

type memoryStore struct {
	mu     sync.Mutex
	rows   map[string]json.RawMessage
	putErr error
}

func newMemoryStore() *memoryStore { return &memoryStore{rows: map[string]json.RawMessage{}} }

func rowKey(p, e, k string) string { return p + "\x00" + e + "\x00" + k }

func (m *memoryStore) Keys(_ context.Context, p, e string) ([]string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []string
	prefix := p + "\x00" + e + "\x00"
	for k := range m.rows {
		if strings.HasPrefix(k, prefix) {
			out = append(out, strings.TrimPrefix(k, prefix))
		}
	}
	sort.Strings(out)
	return out, nil
}

func (m *memoryStore) Get(_ context.Context, p, e, k string) (json.RawMessage, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	v, ok := m.rows[rowKey(p, e, k)]
	if !ok {
		return nil, ErrNotFound
	}
	return v, nil
}

func (m *memoryStore) Put(ctx context.Context, p, e, k string, v json.RawMessage, limits Limits) error {
	if m.putErr != nil {
		return m.putErr
	}
	keys, _ := m.Keys(ctx, p, e)
	m.mu.Lock()
	defer m.mu.Unlock()
	if expected := limits.expectedVersion; expected != "" {
		stored, exists := m.rows[rowKey(p, e, k)]
		if (!exists && expected != "*") || (exists && expected != extkit.AccountKVVersion(stored)) {
			return ErrVersionChanged
		}
	}
	if _, exists := m.rows[rowKey(p, e, k)]; !exists && len(keys) >= limits.MaxKeysPerExtension {
		return ErrKeyLimit
	}
	m.rows[rowKey(p, e, k)] = v
	return nil
}

func (m *memoryStore) Delete(_ context.Context, p, e, k string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.rows, rowKey(p, e, k))
	return nil
}

type fakeAuth struct {
	viewer *identitykit.Profile
	code   int
}

func (f fakeAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if f.code != 0 {
		return nil, f.code, "denied"
	}
	if f.viewer == nil {
		return nil, http.StatusUnauthorized, "missing session"
	}
	return f.viewer, 0, ""
}

func serve(h *Handler, method, path, body string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec
}

func member(id string) fakeAuth { return fakeAuth{viewer: &identitykit.Profile{ID: id}} }

func TestRoundTripIsScopedToAccountAndExtension(t *testing.T) {
	store := newMemoryStore()
	ada := NewHandler(store, member("ada"))
	bob := NewHandler(store, member("bob"))

	if rec := serve(ada, http.MethodPut, "/api/extension-storage/study-buddy/goal", `{"value":{"daily":3}}`); rec.Code != http.StatusNoContent {
		t.Fatalf("put status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec := serve(ada, http.MethodGet, "/api/extension-storage/study-buddy/goal", "")
	if rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != `{"value":{"daily":3}}` {
		t.Fatalf("get status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control = %q", got)
	}
	if rec := serve(bob, http.MethodGet, "/api/extension-storage/study-buddy/goal", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("another account read the value: status=%d", rec.Code)
	}
	const optionalGoal = "/api/extension-storage/study-buddy/goal?optional=true"
	if rec := serve(bob, http.MethodGet, optionalGoal, ""); rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != `{"value":null}` || rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("optional get status=%d body=%s cache=%q", rec.Code, rec.Body.String(), rec.Header().Get("Cache-Control"))
	}
	if rec := serve(ada, http.MethodGet, optionalGoal, ""); rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != `{"value":{"daily":3}}` {
		t.Fatalf("optional get of stored value status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := serve(ada, http.MethodGet, "/api/extension-storage/other-pack/goal", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("another extension read the value: status=%d", rec.Code)
	}
	if rec := serve(ada, http.MethodGet, "/api/extension-storage/study-buddy", ""); rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != `{"keys":["goal"]}` {
		t.Fatalf("keys status=%d body=%s", rec.Code, rec.Body.String())
	}
	if rec := serve(ada, http.MethodDelete, "/api/extension-storage/study-buddy/goal", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("delete status=%d", rec.Code)
	}
	if rec := serve(ada, http.MethodGet, "/api/extension-storage/study-buddy", ""); strings.TrimSpace(rec.Body.String()) != `{"keys":[]}` {
		t.Fatalf("keys after delete = %s", rec.Body.String())
	}
}

func TestConditionalWrites(t *testing.T) {
	h := NewHandler(newMemoryStore(), member("ada"))
	const path = "/api/extension-storage/erp-price-tags/project.a"
	mux := http.NewServeMux()
	h.Register(mux)
	put := func(header, version, value string) int {
		r := httptest.NewRequest(http.MethodPut, path, strings.NewReader(value))
		r.Header.Set(header, version)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, r)
		return rec.Code
	}
	if got := serve(h, http.MethodGet, path+"?optional=true", "").Header().Get("ETag"); got != `"absent"` {
		t.Fatalf("missing version = %q", got)
	}
	if got := put("If-None-Match", "*", `{"value":1}`); got != http.StatusNoContent {
		t.Fatal(got)
	}
	tag := serve(h, http.MethodGet, path, "").Header().Get("ETag")
	if tag == "" {
		t.Fatal("missing ETag")
	}
	if got := put("If-Match", tag, `{"value":2}`); got != http.StatusNoContent {
		t.Fatal(got)
	}
	for _, got := range []int{put("If-Match", tag, `{"value":3}`), put("If-None-Match", "*", `{"value":4}`)} {
		if got != http.StatusPreconditionFailed {
			t.Fatal(got)
		}
	}
	if got := serve(h, http.MethodGet, path, "").Header().Get("ETag"); got == tag {
		t.Fatal("the version did not change")
	}
}

func TestRejectsGuestsAndPassesAuthErrorsThrough(t *testing.T) {
	store := newMemoryStore()
	cases := map[string]struct {
		auth fakeAuth
		want int
	}{
		"signed out": {fakeAuth{}, http.StatusUnauthorized},
		"guest":      {fakeAuth{viewer: &identitykit.Profile{ID: "g", IsAnonymous: true}}, http.StatusUnauthorized},
		"suspended":  {fakeAuth{code: http.StatusForbidden}, http.StatusForbidden},
	}
	for name, tc := range cases {
		if rec := serve(NewHandler(store, tc.auth), http.MethodPut, "/api/extension-storage/acme/k", `{"value":1}`); rec.Code != tc.want {
			t.Fatalf("%s: status=%d want %d", name, rec.Code, tc.want)
		}
	}
	if len(store.rows) != 0 {
		t.Fatal("a refused request wrote a value")
	}
}

func TestValidatesIdentifiersAndBodies(t *testing.T) {
	h := NewHandler(newMemoryStore(), member("ada"))
	for path, want := range map[string]int{
		"/api/extension-storage/Acme/k":                              http.StatusBadRequest,
		"/api/extension-storage/acme--x/k":                           http.StatusBadRequest,
		"/api/extension-storage/acme/" + strings.Repeat("k", 129):    http.StatusBadRequest,
		"/api/extension-storage/acme/bad%20key":                      http.StatusBadRequest,
		"/api/extension-storage/acme/%2E%2E":                         http.StatusBadRequest,
		"/api/extension-storage/acme/%2E":                            http.StatusBadRequest,
		"/api/extension-storage/a" + strings.Repeat("b", 200) + "/k": http.StatusBadRequest,
		"/api/extension-storage/a" + strings.Repeat("b", 199) + "/k": http.StatusNoContent,
		"/api/extension-storage/acme/ok.key:v1-2_3":                  http.StatusNoContent,
	} {
		if rec := serve(h, http.MethodPut, path, `{"value":true}`); rec.Code != want {
			t.Fatalf("%s: status=%d want %d", path, rec.Code, want)
		}
	}
	for body, want := range map[string]int{
		`{}`:             http.StatusBadRequest,
		`not json`:       http.StatusBadRequest,
		`{"value":null}`: http.StatusNoContent,
		`{"value":"` + strings.Repeat("x", MaxValueBytes) + `"}`: http.StatusRequestEntityTooLarge,
	} {
		if rec := serve(h, http.MethodPut, "/api/extension-storage/acme/k", body); rec.Code != want {
			t.Fatalf("body %.20q: status=%d want %d", body, rec.Code, want)
		}
	}
}

func TestKeyLimitAllowsOverwritesButNotNewKeys(t *testing.T) {
	store := newMemoryStore()
	h := NewHandler(store, member("ada"))
	for i := range DefaultLimits.MaxKeysPerExtension {
		path := "/api/extension-storage/acme/k-" + strconv.Itoa(i)
		if rec := serve(h, http.MethodPut, path, `{"value":1}`); rec.Code != http.StatusNoContent {
			t.Fatalf("put %d status=%d", i, rec.Code)
		}
	}
	if rec := serve(h, http.MethodPut, "/api/extension-storage/acme/one-more", `{"value":1}`); rec.Code != http.StatusConflict {
		t.Fatalf("new key past the cap: status=%d", rec.Code)
	}
	keys, _ := store.Keys(context.Background(), "ada", "acme")
	if rec := serve(h, http.MethodPut, "/api/extension-storage/acme/"+keys[0], `{"value":2}`); rec.Code != http.StatusNoContent {
		t.Fatalf("overwrite at the cap: status=%d", rec.Code)
	}
	if rec := serve(h, http.MethodPut, "/api/extension-storage/other/k", `{"value":1}`); rec.Code != http.StatusNoContent {
		t.Fatalf("the cap is per extension: status=%d", rec.Code)
	}
}

func TestUnconfiguredHandlerAnswers503(t *testing.T) {
	if rec := serve(NewHandler(nil, member("ada")), http.MethodGet, "/api/extension-storage/acme", ""); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d", rec.Code)
	}
}

func TestStoreRejectionsMapToClientErrors(t *testing.T) {
	for err, want := range map[error]int{
		ErrKeyLimit:      http.StatusConflict,
		ErrAccountQuota:  http.StatusConflict,
		ErrValueTooLarge: http.StatusRequestEntityTooLarge,
		ErrInvalidValue:  http.StatusBadRequest,
	} {
		store := newMemoryStore()
		store.putErr = err
		if rec := serve(NewHandler(store, member("ada")), http.MethodPut, "/api/extension-storage/acme/k", `{"value":1}`); rec.Code != want {
			t.Fatalf("%v: status=%d want %d", err, rec.Code, want)
		}
	}
}

type failingBody struct{}

func (failingBody) Read([]byte) (int, error) { return 0, errors.New("connection reset") }

func TestTruncatedBodyIsABadRequestNotTooLarge(t *testing.T) {
	h := NewHandler(newMemoryStore(), member("ada"))
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/extension-storage/acme/k", failingBody{}))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400 for a body that failed mid-read", rec.Code)
	}
}
