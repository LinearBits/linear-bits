package prep

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The production gate must offer the checked call, or an outage silently
// falls back to "every item locked".
var _ checkedItemAccessGate = (*content.Handler)(nil)

type lockedPrepGate map[string]bool

type missingPrepGate struct{}

func (missingPrepGate) ItemsLockedForProfileIDs(
	context.Context,
	*identitykit.Profile,
	[]string,
) map[string]bool {
	return map[string]bool{}
}

func (g lockedPrepGate) ItemsLockedForProfileIDs(
	_ context.Context,
	_ *identitykit.Profile,
	ids []string,
) map[string]bool {
	locked := make(map[string]bool, len(ids))
	for _, id := range ids {
		locked[id] = g[id]
	}
	return locked
}

func TestPrepCreateRejectsForgedLockedItemIDs(t *testing.T) {
	store := &prepTestStore{}
	h := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})
	h.SetItemAccessGate(lockedPrepGate{"paid": true})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(
		`{"origin":"generated","title":"forged","itemIds":["free","paid"]}`,
	)))
	if rec.Code != http.StatusForbidden || store.createOwner != "" {
		t.Fatalf("status=%d body=%s store=%+v", rec.Code, rec.Body.String(), store)
	}
}

func TestPrepCreateKeepsPublishedTemplateItemsLocked(t *testing.T) {
	store := &prepTestStore{templates: []PlanTemplate{{
		ID: "pro-plan", Title: "Pro plan", ItemIDs: []string{"paid-a", "paid-b"},
	}}}
	h := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner"}})
	h.SetItemAccessGate(lockedPrepGate{"paid-a": true, "paid-b": true})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(
		`{"origin":"template","sourceTemplateId":"pro-plan"}`,
	)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if strings.Join(store.createItems, ",") != "paid-a,paid-b" {
		t.Fatalf("created items=%v", store.createItems)
	}
	var plan PrepPlan
	if err := json.Unmarshal(rec.Body.Bytes(), &plan); err != nil {
		t.Fatal(err)
	}
	if len(plan.Items) != 2 || !plan.Items[0].Locked || !plan.Items[1].Locked {
		t.Fatalf("projected items=%+v", plan.Items)
	}
}

func TestPrepCreateFailsClosedOnIncompleteGateAndNonCanonicalID(t *testing.T) {
	for _, tc := range []struct {
		name string
		gate ItemAccessGate
		id   string
		want int
	}{
		{name: "missing decision", gate: missingPrepGate{}, id: "free", want: http.StatusForbidden},
		{name: "surrounding whitespace", gate: lockedPrepGate{}, id: " free", want: http.StatusBadRequest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &prepTestStore{}
			h := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})
			h.SetItemAccessGate(tc.gate)
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/prep-plans", strings.NewReader(
				`{"origin":"generated","title":"forged","itemIds":["`+tc.id+`"]}`,
			)))
			if rec.Code != tc.want || store.createOwner != "" {
				t.Fatalf("status=%d want=%d body=%s store=%+v", rec.Code, tc.want, rec.Body.String(), store)
			}
		})
	}
}

// Templates advertise their whole published membership, locked rows included:
// the client renders those rows locked. Dropping them here is what left a
// signed-out visitor with a one-item "Free Practice Plan" that reported itself
// complete after a single problem — and a saved clone that stayed short after
// they signed in.
func TestPrepTemplatesKeepLockedMembership(t *testing.T) {
	store := &templateTestStore{templates: []PlanTemplate{{
		ID: "mixed", ItemIDs: []string{"free", "paid"},
		Stats: PlanTemplateStats{ItemCount: 2, ResolvedCount: 2, EstimatedMinutes: 40, Easy: 1, Hard: 1},
	}}}
	h := NewHandler(store, prepDenyAuth{})
	h.SetItemAccessGate(lockedPrepGate{"paid": true})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans/templates", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	templates := decodeTemplates(t, rec)
	if len(templates) != 1 || len(templates[0].ItemIDs) != 2 ||
		templates[0].ItemIDs[0] != "free" || templates[0].ItemIDs[1] != "paid" {
		t.Fatalf("templates=%+v", templates)
	}
	if templates[0].Stats.ItemCount != 2 || templates[0].Stats.ResolvedCount != 2 ||
		templates[0].Stats.EstimatedMinutes != 40 || templates[0].Stats.Hard != 1 {
		t.Fatalf("stats=%+v", templates[0].Stats)
	}
}

// The list stays readable when no access gate is wired at all — it no longer
// asks one anything.
func TestPrepTemplatesServeWithoutItemGate(t *testing.T) {
	store := &templateTestStore{templates: []PlanTemplate{{
		ID: "mixed", ItemIDs: []string{"free", "paid"},
	}}}
	h := NewHandler(store, prepDenyAuth{})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/prep-plans/templates", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if templates := decodeTemplates(t, rec); len(templates) != 1 || len(templates[0].ItemIDs) != 2 {
		t.Fatalf("templates=%+v", templates)
	}
}

type projectionPrepStore struct {
	*prepBoundaryStore
	plan *PrepPlan
}

func (s *projectionPrepStore) GetPrepPlan(context.Context, string, string) (*PrepPlan, error) {
	copyPlan := *s.plan
	copyPlan.Items = append([]PrepPlanItem(nil), s.plan.Items...)
	return &copyPlan, nil
}

func TestPrepReadAndUpdateKeepDowngradedItemsLockedWithoutDeletingProgress(t *testing.T) {
	base := &prepBoundaryStore{}
	store := &projectionPrepStore{prepBoundaryStore: base, plan: &PrepPlan{
		ID: "plan-1", Items: []PrepPlanItem{
			{ItemID: "free", Position: 0},
			{ItemID: "paid", Position: 1, Completed: true},
		},
	}}
	h := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner", IsAdmin: true}})
	h.SetItemAccessGate(lockedPrepGate{"paid": true})
	mux := http.NewServeMux()
	h.Register(mux)

	read := httptest.NewRecorder()
	mux.ServeHTTP(read, httptest.NewRequest(http.MethodGet, "/api/prep-plans/plan-1", nil))
	if read.Code != http.StatusOK {
		t.Fatalf("read status=%d body=%s", read.Code, read.Body.String())
	}
	var projected PrepPlan
	if err := json.Unmarshal(read.Body.Bytes(), &projected); err != nil {
		t.Fatal(err)
	}
	if len(projected.Items) != 2 || projected.Items[0].ItemID != "free" || projected.Items[0].Locked ||
		projected.Items[1].ItemID != "paid" || !projected.Items[1].Locked {
		t.Fatalf("projected items=%+v", projected.Items)
	}

	update := httptest.NewRecorder()
	mux.ServeHTTP(update, httptest.NewRequest(http.MethodPut, "/api/prep-plans/plan-1", strings.NewReader(
		`{"completedItems":["free","paid"]}`,
	)))
	if update.Code != http.StatusOK {
		t.Fatalf("update status=%d body=%s", update.Code, update.Body.String())
	}
	if !base.updateCompleted["free"] || !base.updateCompleted["paid"] {
		t.Fatalf("persisted completion=%v", base.updateCompleted)
	}
}

// outagePrepGate cannot read the catalog: the unchecked call folds that into
// "every item locked", the checked call says why.
type outagePrepGate struct{}

func (outagePrepGate) ItemsLockedForProfileIDs(
	_ context.Context,
	_ *identitykit.Profile,
	ids []string,
) map[string]bool {
	locked := make(map[string]bool, len(ids))
	for _, id := range ids {
		locked[id] = true
	}
	return locked
}

func (outagePrepGate) ItemsLockedForProfileIDsChecked(
	context.Context,
	*identitykit.Profile,
	[]string,
) (map[string]bool, error) {
	return nil, errors.New("catalog snapshot unreadable")
}

// A catalog outage is not a paywall. GET served the plan with every item
// locked, and a completion came back as a permanent 403 the client does not
// retry, so the learner's progress was dropped.
func TestPrepPlanAnswers503WhenTheItemGateCannotDecide(t *testing.T) {
	store := &prepTestStore{plan: &PrepPlan{
		ID: "11111111-1111-4111-8111-111111111111", OwnerProfileID: "owner", Origin: "template",
		Items: []PrepPlanItem{{ItemID: "two-sum", Position: 0}},
	}}
	h := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: "owner"}})
	h.SetItemAccessGate(outagePrepGate{})
	mux := http.NewServeMux()
	h.Register(mux)
	path := "/api/prep-plans/" + store.plan.ID

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("GET status=%d body=%s, want 503", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, path, strings.NewReader(`{"completedAdd":["two-sum"]}`)))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("PUT status=%d body=%s, want 503", rec.Code, rec.Body.String())
	}
}
