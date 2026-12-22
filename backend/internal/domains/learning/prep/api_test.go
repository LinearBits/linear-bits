package prep

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestRegister(t *testing.T) {
	mux := http.NewServeMux()
	// This ensures the Handler struct implements the Register method and doesn't panic
	h := &Handler{}
	h.Register(mux)
}

type prepTestAuth struct {
	profile *identitykit.Profile
}

type prepOpenItemGate struct{}

func (prepOpenItemGate) ItemsLockedForProfileIDs(
	_ context.Context,
	_ *identitykit.Profile,
	ids []string,
) map[string]bool {
	locked := make(map[string]bool, len(ids))
	for _, id := range ids {
		locked[id] = false
	}
	return locked
}

func (a prepTestAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return a.profile, 0, ""
}

type prepTestStore struct {
	Store
	createOwner    string
	createTitle    string
	createOrigin   string
	createTemplate *string
	createParams   json.RawMessage
	createItems    []string
	templates      []PlanTemplate
	plan           *PrepPlan
	appendCalls    int
}

func (s *prepTestStore) ListPlanTemplates(context.Context) ([]PlanTemplate, error) {
	if s.templates != nil {
		return s.templates, nil
	}
	return []PlanTemplate{{
		ID: "graphs-deep-dive", Title: "Graphs Deep Dive", SortOrder: 1,
		ItemIDs: []string{"number-of-islands", "course-schedule"},
	}}, nil
}

func (s *prepTestStore) CreatePrepPlan(
	_ context.Context,
	ownerID, title, origin string,
	sourceTemplateID *string,
	generationParams json.RawMessage,
	itemIDs []string,
) (*PrepPlan, error) {
	s.createOwner = ownerID
	s.createTitle = title
	s.createOrigin = origin
	s.createTemplate = sourceTemplateID
	s.createParams = generationParams
	s.createItems = append([]string(nil), itemIDs...)
	var templateID string
	if sourceTemplateID != nil {
		templateID = *sourceTemplateID
	}
	plan := &PrepPlan{
		ID: "plan-1", OwnerProfileID: ownerID, Title: title, Origin: origin,
		SourceTemplateID: templateID, GenerationParams: generationParams,
		Items: make([]PrepPlanItem, len(itemIDs)),
	}
	for i, itemID := range itemIDs {
		plan.Items[i] = PrepPlanItem{ItemID: itemID, Position: i}
	}
	return plan, nil
}

func (s *prepTestStore) GetPrepPlan(_ context.Context, _, ownerID string) (*PrepPlan, error) {
	if s.plan == nil || s.plan.OwnerProfileID != ownerID {
		return nil, nil
	}
	return s.plan, nil
}

func (s *prepTestStore) AppendPrepPlanItems(
	_ context.Context, _, ownerID string, itemIDs []string,
) (*PrepPlan, bool, error) {
	if s.plan == nil || s.plan.OwnerProfileID != ownerID {
		return nil, false, nil
	}
	s.appendCalls++
	items, err := appendPrepPlanItems(s.plan.Items, itemIDs)
	if err != nil {
		return nil, false, err
	}
	s.plan.Items = items
	return s.plan, true, nil
}

func newPrepTestMux(store *prepTestStore) *http.ServeMux {
	handler := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{
		ID: "owner-authenticated", IsAnonymous: false, IsAdmin: true,
	}})
	handler.SetItemAccessGate(prepOpenItemGate{})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func TestCreatePrepPlanRejectsManual(t *testing.T) {
	for _, origin := range []string{"", "manual"} {
		store := &prepTestStore{}
		mux := newPrepTestMux(store)
		body := `{"title":"Arrays week"}`
		if origin != "" {
			body = `{"title":"Arrays week","origin":"` + origin + `"}`
		}
		req := httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(body))
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("origin=%q status=%d body=%s", origin, rec.Code, rec.Body.String())
		}
		if store.createOwner != "" {
			t.Fatalf("origin=%q store was called: %+v", origin, store)
		}
	}
}

func TestCreatePrepPlanAcceptsGenerated(t *testing.T) {
	store := &prepTestStore{}
	mux := newPrepTestMux(store)
	req := httptest.NewRequest(
		http.MethodPost,
		"/api/prep-plans",
		strings.NewReader(`{
			"title":"60-min session · Jul 24",
			"itemIds":["two-sum","lru-cache"],
			"origin":"generated",
			"generationParams":{"seed":"u1:2026-07-24:0","budgetMinutes":60}
		}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.createOrigin != "generated" {
		t.Fatalf("origin=%q", store.createOrigin)
	}
	if store.createTitle != "60-min session · Jul 24" {
		t.Fatalf("title=%q", store.createTitle)
	}
	if store.createTemplate != nil {
		t.Fatalf("template=%v", store.createTemplate)
	}
	if strings.Join(store.createItems, ",") != "two-sum,lru-cache" {
		t.Fatalf("items=%v", store.createItems)
	}
	if store.createParams == nil || !strings.Contains(string(store.createParams), "budgetMinutes") {
		t.Fatalf("generation params=%s", store.createParams)
	}
}

func TestCreatePrepPlanStoresFullMultiWeekSchedule(t *testing.T) {
	ids := make([]string, maxPrepPlanItems)
	for i := range ids {
		ids[i] = fmt.Sprintf("prep-dynamic-programming-problem-%03d", i)
	}
	post := func(params any) (*prepTestStore, *httptest.ResponseRecorder) {
		body, err := json.Marshal(map[string]any{
			"title": "16-Week Interview Schedule", "itemIds": ids, "origin": "generated", "generationParams": params,
		})
		if err != nil {
			t.Fatal(err)
		}
		store := &prepTestStore{}
		rec := httptest.NewRecorder()
		newPrepTestMux(store).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", bytes.NewReader(body)))
		return store, rec
	}

	store, rec := post(map[string]any{
		"seed": "multi-week:16w:10h", "budgetMinutes": 9600, "scheduleKind": "multi-week",
		"weekBuckets": []map[string]any{{"week": 1, "itemIds": ids}},
	})
	if rec.Code != http.StatusOK || !strings.Contains(string(store.createParams), ids[len(ids)-1]) {
		t.Fatalf("full schedule: status=%d body=%s", rec.Code, rec.Body.String())
	}

	store, rec = post(map[string]any{"note": strings.Repeat("a", maxGenerationParamsBytes)})
	if rec.Code != http.StatusBadRequest || store.createOwner != "" {
		t.Fatalf("oversized params: status=%d stored=%v", rec.Code, store.createOwner != "")
	}
}

func TestCreatePrepPlanSnapsTitleAndItemsFromTemplate(t *testing.T) {
	store := &prepTestStore{}
	mux := newPrepTestMux(store)

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/prep-plans",
		strings.NewReader(`{
			"title":"Client forged title",
			"itemIds":["forged-a","forged-b"],
			"origin":"template",
			"sourceTemplateId":"graphs-deep-dive",
			"generationParams":{"seed":"abc","budgetMinutes":60}
		}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.createOrigin != "template" {
		t.Fatalf("origin=%q", store.createOrigin)
	}
	if store.createTitle != "Graphs Deep Dive" {
		t.Fatalf("title=%q (want template title)", store.createTitle)
	}
	if store.createTemplate == nil || *store.createTemplate != "graphs-deep-dive" {
		t.Fatalf("template=%v", store.createTemplate)
	}
	if store.createParams != nil {
		t.Fatalf("generation params should be ignored: %s", store.createParams)
	}
	if strings.Join(store.createItems, ",") != "number-of-islands,course-schedule" {
		t.Fatalf("items=%v (want template items)", store.createItems)
	}
}

func TestCreateFreePracticePlanNarrowsToPublishedRequestedItems(t *testing.T) {
	store := &prepTestStore{templates: []PlanTemplate{{
		ID: "free-practice", Title: "Free Practice Plan", IsFreeSet: true,
		ItemIDs: []string{"first-free", "second-free", "third-free"},
	}}}
	mux := newPrepTestMux(store)

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/prep-plans",
		strings.NewReader(`{
			"origin":"template",
			"sourceTemplateId":"free-practice",
			"itemIds":["third-free","forged","first-free"]
		}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := strings.Join(store.createItems, ","); got != "first-free,third-free" {
		t.Fatalf("items=%q (want published requested subset in template order)", got)
	}
}

func TestCreateFreePracticePlanRequiresNonEmptyPublishedSubset(t *testing.T) {
	for _, body := range []string{
		`{"origin":"template","sourceTemplateId":"free-practice"}`,
		`{"origin":"template","sourceTemplateId":"free-practice","itemIds":[]}`,
		`{"origin":"template","sourceTemplateId":"free-practice","itemIds":["forged"]}`,
	} {
		store := &prepTestStore{templates: []PlanTemplate{{
			ID: "free-practice", Title: "Free Practice Plan", IsFreeSet: true,
			ItemIDs: []string{"first-free"},
		}}}
		mux := newPrepTestMux(store)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(body)))
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("body=%s status=%d response=%s", body, rec.Code, rec.Body.String())
		}
		if store.createOwner != "" {
			t.Fatalf("body=%s store was called", body)
		}
	}
}

func TestRefreshFreePracticePlanPreservesProgressAndRejectsForgedItems(t *testing.T) {
	store := &prepTestStore{
		templates: []PlanTemplate{{
			ID: "free-practice", IsFreeSet: true,
			ItemIDs: []string{"first", "second", "third"},
		}},
		plan: &PrepPlan{
			ID: "plan-1", OwnerProfileID: "owner-authenticated",
			Origin: "template", SourceTemplateID: "free-practice",
			Items: []PrepPlanItem{{ItemID: "first", Position: 0, Completed: true}},
		},
	}
	mux := newPrepTestMux(store)
	path := "/api/prep-plans/plan-1/refresh-free-set"
	for attempt := 0; attempt < 2; attempt++ {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path,
			strings.NewReader(`{"itemIds":["third","first","second"]}`)))
		if rec.Code != http.StatusOK {
			t.Fatalf("attempt=%d status=%d body=%s", attempt, rec.Code, rec.Body.String())
		}
		if got := store.plan.Items; len(got) != 3 || !got[0].Completed ||
			got[0].ItemID != "first" || got[1].ItemID != "second" || got[2].ItemID != "third" {
			t.Fatalf("attempt=%d items=%+v", attempt, got)
		}
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path,
		strings.NewReader(`{"itemIds":["forged"]}`)))
	if rec.Code != http.StatusBadRequest || store.appendCalls != 2 {
		t.Fatalf("forged status=%d calls=%d", rec.Code, store.appendCalls)
	}
	store.plan.SourceTemplateID = "other-template"
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, path,
		strings.NewReader(`{"itemIds":["first"]}`)))
	if rec.Code != http.StatusForbidden || store.appendCalls != 2 {
		t.Fatalf("other template status=%d calls=%d", rec.Code, store.appendCalls)
	}
}

func TestRefreshFreePracticePlanRejectsNewLockedItems(t *testing.T) {
	store := &prepTestStore{
		templates: []PlanTemplate{{
			ID: "free-practice", IsFreeSet: true, ItemIDs: []string{"first", "locked"},
		}},
		plan: &PrepPlan{
			ID: "plan-1", OwnerProfileID: "owner-authenticated",
			Origin: "template", SourceTemplateID: "free-practice",
			Items: []PrepPlanItem{{ItemID: "first", Position: 0, Completed: true}},
		},
	}
	handler := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{
		ID: "owner-authenticated", IsAnonymous: false, IsAdmin: true,
	}})
	handler.SetItemAccessGate(lockedPrepGate{"locked": true})
	mux := http.NewServeMux()
	handler.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost,
		"/api/prep-plans/plan-1/refresh-free-set",
		strings.NewReader(`{"itemIds":["first","locked"]}`)))
	if rec.Code != http.StatusForbidden || store.appendCalls != 0 || len(store.plan.Items) != 1 {
		t.Fatalf("status=%d calls=%d items=%+v", rec.Code, store.appendCalls, store.plan.Items)
	}
}

func TestCreatePrepPlanRejectsUnknownOrigin(t *testing.T) {
	store := &prepTestStore{}
	mux := newPrepTestMux(store)

	req := httptest.NewRequest(
		http.MethodPost,
		"/api/prep-plans",
		strings.NewReader(`{"title":"Bad","origin":"imported"}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.createOwner != "" {
		t.Fatalf("store was called despite invalid origin: %+v", store)
	}
}

func TestCreatePrepPlanRejectsUnknownOrMissingTemplateSource(t *testing.T) {
	store := &prepTestStore{}
	mux := newPrepTestMux(store)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost, "/api/prep-plans",
		strings.NewReader(`{"title":"X","origin":"template","sourceTemplateId":"not-real"}`),
	))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("unknown template: status=%d body=%s", rec.Code, rec.Body.String())
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans",
		strings.NewReader(`{"title":"Y","origin":"template"}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("template without source: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.createOwner != "" {
		t.Fatalf("plan should not be created: %+v", store)
	}
}

func TestCreatePrepPlanRejectsTemplateWithTooManyItems(t *testing.T) {
	ids := make([]string, maxPrepPlanItems+1)
	for i := range ids {
		ids[i] = "item-" + itoa(i)
	}
	store := &prepTestStore{templates: []PlanTemplate{{
		ID: "huge", Title: "Huge", ItemIDs: ids,
	}}}
	mux := newPrepTestMux(store)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans",
		strings.NewReader(`{"origin":"template","sourceTemplateId":"huge"}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.createOwner != "" {
		t.Fatalf("store was called despite too many items: %+v", store)
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var b [16]byte
	i := len(b)
	for n > 0 {
		i--
		b[i] = byte('0' + n%10)
		n /= 10
	}
	return string(b[i:])
}

func TestUpdatePrepPlanRejectsContentMutations(t *testing.T) {
	store := &prepBoundaryStore{}
	mux := prepBoundaryMux(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})

	for _, body := range []string{
		`{"title":"renamed"}`,
		`{"notes":"secret"}`,
		`{"itemIds":["one"]}`,
		`{"title":"x","completedItems":["one"]}`,
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/prep-plans/plan-1", strings.NewReader(body)))
		if rec.Code != http.StatusForbidden {
			t.Fatalf("body=%s status=%d want 403", body, rec.Code)
		}
		if store.calls != 0 {
			t.Fatalf("body=%s store called", body)
		}
	}
}

func TestUpdatePrepPlanAllowsCompletionOnly(t *testing.T) {
	store := &prepBoundaryStore{}
	mux := prepBoundaryMux(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/prep-plans/plan-1", strings.NewReader(
		`{"completedItems":["one"]}`,
	)))
	if rec.Code != http.StatusOK || store.updateItemIDs != nil || !store.updateCompleted["one"] {
		t.Fatalf("completion-only status=%d itemIDs=%v completed=%v", rec.Code, store.updateItemIDs, store.updateCompleted)
	}
}

func TestCreatePrepPlanRefusesGenerationParamsJSONBCannotStore(t *testing.T) {
	for _, params := range []string{
		`{"seed":"a\u0000b","budgetMinutes":60}`,
		`{"focus":["arrays","\u0000"]}`,
		`{"a\u0000":1}`,
	} {
		store := &prepTestStore{}
		mux := newPrepTestMux(store)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(
			`{"title":"Session","itemIds":["two-sum"],"origin":"generated","generationParams":`+params+`}`)))
		// jsonb rejects the \u0000 escape (22P05): reaching the store is a 500.
		if rec.Code != http.StatusBadRequest || store.createOwner != "" {
			t.Fatalf("%s: status=%d stored=%v body=%s", params, rec.Code, store.createOwner != "", rec.Body.String())
		}
	}
	// An escaped backslash before "u0000" is ordinary text and still saves.
	store := &prepTestStore{}
	rec := httptest.NewRecorder()
	newPrepTestMux(store).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(
		`{"title":"Session","itemIds":["two-sum"],"origin":"generated","generationParams":{"note":"\\u0000"}}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("literal backslash-u text refused: status=%d body=%s", rec.Code, rec.Body.String())
	}
	// Half an emoji: jsonb refuses the unpaired surrogate escape (22P02), so
	// the stored copy must carry the decoded replacement character instead.
	store = &prepTestStore{}
	rec = httptest.NewRecorder()
	newPrepTestMux(store).ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(
		`{"title":"Session","itemIds":["two-sum"],"origin":"generated","generationParams":{"seed":"a\ud83db"}}`)))
	if rec.Code != http.StatusOK || strings.Contains(string(store.createParams), `\ud83d`) {
		t.Fatalf("lone surrogate: status=%d stored=%s body=%s", rec.Code, store.createParams, rec.Body.String())
	}
}
