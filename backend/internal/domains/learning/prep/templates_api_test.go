package prep

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// prepDenyAuth fails every authentication — a request that reaches it proves
// the handler under test consulted auth.
type prepDenyAuth struct{}

func (prepDenyAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return nil, http.StatusUnauthorized, "sign in required"
}

type templateTestStore struct {
	Store
	templates []PlanTemplate
}

func (s *templateTestStore) ListPlanTemplates(context.Context) ([]PlanTemplate, error) {
	return s.templates, nil
}

func decodeTemplates(t *testing.T, rec *httptest.ResponseRecorder) []PlanTemplate {
	t.Helper()
	var body struct {
		Templates []PlanTemplate `json:"templates"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v body=%s", err, rec.Body.String())
	}
	return body.Templates
}

func TestListPlanTemplatesNeedsNoAuthAndSorts(t *testing.T) {
	store := &templateTestStore{templates: []PlanTemplate{
		{ID: "z-first", SortOrder: 10, ItemIDs: []string{"a"}},
		{ID: "b-tied", SortOrder: 0, ItemIDs: []string{}},
		{ID: "a-tied", SortOrder: 0, ItemIDs: []string{}},
	}}
	handler := NewHandler(store, prepDenyAuth{})
	handler.SetItemAccessGate(prepOpenItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans/templates", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	templates := decodeTemplates(t, rec)
	if len(templates) != 3 {
		t.Fatalf("templates=%d", len(templates))
	}
	if templates[0].ID != "a-tied" || templates[1].ID != "b-tied" || templates[2].ID != "z-first" {
		t.Fatalf("order=%s,%s,%s", templates[0].ID, templates[1].ID, templates[2].ID)
	}
}

type barePrepStore struct{ Store }

func TestListPlanTemplatesDegradesWithoutTemplateStore(t *testing.T) {
	handler := NewHandler(&barePrepStore{}, prepDenyAuth{})
	handler.SetItemAccessGate(prepOpenItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans/templates", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if templates := decodeTemplates(t, rec); len(templates) != 0 {
		t.Fatalf("templates=%v", templates)
	}
}

func TestTemplatesRoutePrecedesGetByID(t *testing.T) {
	handler := NewHandler(&templateTestStore{}, prepDenyAuth{})
	handler.SetItemAccessGate(prepOpenItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)

	// The literal /templates segment must win over /{id}: the {id} handler
	// authenticates (and prepDenyAuth would turn that into a 401).
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans/templates", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("templates status=%d body=%s", rec.Code, rec.Body.String())
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans/some-plan-id", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("get-by-id status=%d body=%s", rec.Code, rec.Body.String())
	}
}

type countingTemplateStore struct {
	templateTestStore
	calls int
}

func (s *countingTemplateStore) ListPlanTemplates(ctx context.Context) ([]PlanTemplate, error) {
	s.calls++
	return s.templateTestStore.ListPlanTemplates(ctx)
}

func TestPlanTemplatesAreReadOncePerTTL(t *testing.T) {
	store := &countingTemplateStore{templateTestStore: templateTestStore{templates: []PlanTemplate{
		{ID: "starter", ItemIDs: []string{"a"}},
	}}}
	handler := NewHandler(store, prepDenyAuth{})
	if _, err := handler.cachedPlanTemplates(context.Background(), store); err != nil {
		t.Fatal(err)
	}
	tpl, err := handler.publishedTemplate(context.Background(), "starter")
	if err != nil || tpl == nil {
		t.Fatalf("publishedTemplate = %v, %v", tpl, err)
	}
	if store.calls != 1 {
		t.Fatalf("store calls = %d, want 1 within the TTL", store.calls)
	}
	handler.templates.at = time.Now().Add(-planTemplateCacheTTL)
	if _, err := handler.cachedPlanTemplates(context.Background(), store); err != nil {
		t.Fatal(err)
	}
	if store.calls != 2 {
		t.Fatalf("store calls = %d, want a reload after the TTL", store.calls)
	}
}

// publishedTemplate reads from the cache every replica request shares, so a
// caller editing the item list it got back must not rewrite the cache.
func TestPublishedTemplateDoesNotAliasCache(t *testing.T) {
	store := &templateTestStore{templates: []PlanTemplate{
		{ID: "free", ItemIDs: []string{"a", "b", "c"}},
	}}
	handler := NewHandler(store, prepDenyAuth{})
	first, err := handler.publishedTemplate(context.Background(), "free")
	if err != nil || first == nil {
		t.Fatalf("template=%v err=%v", first, err)
	}
	// The Free Practice create path narrows the list in place like this.
	first.ItemIDs[0] = "c"
	again, err := handler.publishedTemplate(context.Background(), "free")
	if err != nil || again == nil {
		t.Fatalf("template=%v err=%v", again, err)
	}
	if got := again.ItemIDs; len(got) != 3 || got[0] != "a" {
		t.Fatalf("cached items mutated: %v", got)
	}
}

type blockingTemplateStore struct {
	templateTestStore
	calls   atomic.Int32
	release chan struct{}
}

func (s *blockingTemplateStore) ListPlanTemplates(ctx context.Context) ([]PlanTemplate, error) {
	s.calls.Add(1)
	<-s.release
	return s.templateTestStore.ListPlanTemplates(ctx)
}

// Requests that arrive together as the cache lapses share one read; each used
// to run the three catalog-wide template queries itself.
func TestPlanTemplateMissesShareOneRead(t *testing.T) {
	store := &blockingTemplateStore{
		templateTestStore: templateTestStore{templates: []PlanTemplate{{ID: "starter", ItemIDs: []string{"a"}}}},
		release:           make(chan struct{}),
	}
	handler := NewHandler(store, prepDenyAuth{})
	var wg sync.WaitGroup
	errs := make(chan error, 8)
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			list, err := handler.cachedPlanTemplates(context.Background(), store)
			if err == nil && len(list) != 1 {
				err = fmt.Errorf("list = %v", list)
			}
			errs <- err
		}()
	}
	deadline := time.Now().Add(2 * time.Second)
	for store.calls.Load() == 0 && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	time.Sleep(20 * time.Millisecond)
	close(store.release)
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	if got := store.calls.Load(); got != 1 {
		t.Fatalf("store reads = %d, want 1 shared read", got)
	}
}
