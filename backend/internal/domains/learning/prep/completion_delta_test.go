package prep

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

// prepCompletionStore keeps one plan per owner so the handler's full-set and
// delta paths can be driven against the same stored rows, the way two devices
// sharing an account would.
type prepCompletionStore struct {
	Store
	mu     sync.Mutex
	owner  string
	items  []PrepPlanItem
	deltas int
}

func (s *prepCompletionStore) snapshot() *PrepPlan {
	return &PrepPlan{ID: "plan-1", OwnerProfileID: s.owner, Items: append([]PrepPlanItem(nil), s.items...)}
}

func (s *prepCompletionStore) GetPrepPlan(_ context.Context, _, ownerID string) (*PrepPlan, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if ownerID != s.owner {
		return nil, nil
	}
	return s.snapshot(), nil
}

func (s *prepCompletionStore) UpdatePrepPlan(
	_ context.Context, _, ownerID string, _, _ *string, itemIDs []string, completed map[string]bool,
) (*PrepPlan, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if ownerID != s.owner {
		return nil, false, nil
	}
	merged, err := mergePrepPlanItems(s.items, itemIDs, completed)
	if err != nil {
		return nil, false, err
	}
	s.items = merged
	return s.snapshot(), true, nil
}

func (s *prepCompletionStore) ApplyPrepPlanCompletion(
	_ context.Context, _, ownerID string, add, remove []string,
) (*PrepPlan, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if ownerID != s.owner {
		return nil, false, nil
	}
	s.deltas++
	for i := range s.items {
		for _, id := range add {
			if s.items[i].ItemID == id {
				s.items[i].Completed = true
			}
		}
		for _, id := range remove {
			if s.items[i].ItemID == id {
				s.items[i].Completed = false
			}
		}
	}
	return s.snapshot(), true, nil
}

func (s *prepCompletionStore) completed() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := []string{}
	for _, item := range s.items {
		if item.Completed {
			out = append(out, item.ItemID)
		}
	}
	sort.Strings(out)
	return out
}

type prepLockedItemGate map[string]bool

func (g prepLockedItemGate) ItemsLockedForProfileIDs(
	_ context.Context, _ *identitykit.Profile, ids []string,
) map[string]bool {
	locked := make(map[string]bool, len(ids))
	for _, id := range ids {
		locked[id] = g[id]
	}
	return locked
}

func prepCompletionMux(store Store, owner string, gate ItemAccessGate) *http.ServeMux {
	h := NewHandler(store, prepTestAuth{profile: &identitykit.Profile{ID: owner, IsAdmin: true}})
	h.SetItemAccessGate(gate)
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func putPrepPlan(t *testing.T, mux *http.ServeMux, body string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/prep-plans/plan-1", strings.NewReader(body)))
	return rec
}

func fiveItemPlan(owner string, completed ...string) *prepCompletionStore {
	done := map[string]bool{}
	for _, id := range completed {
		done[id] = true
	}
	store := &prepCompletionStore{owner: owner}
	for i, id := range []string{"one", "two", "three", "four", "five"} {
		store.items = append(store.items, PrepPlanItem{ItemID: id, Position: i, Completed: done[id]})
	}
	return store
}

// The reported loss: a phone finishes item three, then a desktop tab that
// loaded the plan earlier finishes item five. Both must survive.
func TestCompletionDeltaFromAStaleDeviceKeepsTheOtherDevicesProgress(t *testing.T) {
	store := fiveItemPlan("owner")
	mux := prepCompletionMux(store, "owner", prepOpenItemGate{})

	if rec := putPrepPlan(t, mux, `{"completedAdd":["three"],"completedRemove":[]}`); rec.Code != http.StatusOK {
		t.Fatalf("phone status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec := putPrepPlan(t, mux, `{"completedAdd":["five"],"completedRemove":[]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("desktop status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := store.completed(); !reflect.DeepEqual(got, []string{"five", "three"}) {
		t.Fatalf("completed=%v want [five three]", got)
	}

	// The response is the whole plan, so the stale tab adopts item three.
	var plan PrepPlan
	if err := json.Unmarshal(rec.Body.Bytes(), &plan); err != nil {
		t.Fatal(err)
	}
	if len(plan.Items) != 5 || !plan.Items[2].Completed || !plan.Items[4].Completed {
		t.Fatalf("response items=%+v", plan.Items)
	}

	// The full-set shape an older client still sends is the lossy one.
	putPrepPlan(t, mux, `{"completedItems":["one"]}`)
	if got := store.completed(); !reflect.DeepEqual(got, []string{"one"}) {
		t.Fatalf("legacy replace completed=%v want [one]", got)
	}
}

func TestCompletionDeltaIsIdempotentAndRemovesExplicitly(t *testing.T) {
	store := fiveItemPlan("owner", "one", "two")
	mux := prepCompletionMux(store, "owner", prepOpenItemGate{})

	for range 2 {
		if rec := putPrepPlan(t, mux, `{"completedAdd":["one","three"],"completedRemove":["two","four"]}`); rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		if got := store.completed(); !reflect.DeepEqual(got, []string{"one", "three"}) {
			t.Fatalf("completed=%v want [one three]", got)
		}
	}

	// A toggle undone inside the debounce window still gets the plan back.
	rec := putPrepPlan(t, mux, `{"completedAdd":[],"completedRemove":[]}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"items"`) {
		t.Fatalf("empty delta status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := store.completed(); !reflect.DeepEqual(got, []string{"one", "three"}) {
		t.Fatalf("empty delta changed completion: %v", got)
	}
}

func TestCompletionDeltaValidation(t *testing.T) {
	tooMany := make([]string, maxPrepPlanItems+1)
	for i := range tooMany {
		tooMany[i] = "item-" + itoa(i)
	}
	oversized, _ := json.Marshal(map[string][]string{"completedAdd": tooMany})
	for _, tc := range []struct {
		name, body string
		want       int
	}{
		{"both shapes", `{"completedItems":["one"],"completedAdd":["two"]}`, http.StatusBadRequest},
		{"id in both directions", `{"completedAdd":["one"],"completedRemove":["one"]}`, http.StatusBadRequest},
		{"duplicate add", `{"completedAdd":["one","one"]}`, http.StatusBadRequest},
		{"blank id", `{"completedRemove":[" "]}`, http.StatusBadRequest},
		{"add outside the plan", `{"completedAdd":["missing"]}`, http.StatusBadRequest},
		{"remove outside the plan", `{"completedRemove":["missing"]}`, http.StatusBadRequest},
		{"too many", string(oversized), http.StatusBadRequest},
		{"content with a delta", `{"title":"x","completedAdd":["one"]}`, http.StatusForbidden},
	} {
		store := fiveItemPlan("owner", "two")
		rec := putPrepPlan(t, prepCompletionMux(store, "owner", prepOpenItemGate{}), tc.body)
		if rec.Code != tc.want {
			t.Fatalf("%s: status=%d want %d body=%s", tc.name, rec.Code, tc.want, rec.Body.String())
		}
		if store.deltas != 0 || !reflect.DeepEqual(store.completed(), []string{"two"}) {
			t.Fatalf("%s: store was written (deltas=%d completed=%v)", tc.name, store.deltas, store.completed())
		}
	}
}

func TestCompletionDeltaKeepsTheLockedItemRule(t *testing.T) {
	gate := prepLockedItemGate{"two": true, "four": true}

	// Finishing a locked item is refused, and nothing else in the delta lands.
	store := fiveItemPlan("owner", "two")
	if rec := putPrepPlan(t, prepCompletionMux(store, "owner", gate), `{"completedAdd":["one","four"]}`); rec.Code != http.StatusForbidden {
		t.Fatalf("locked add status=%d want 403", rec.Code)
	}
	if got := store.completed(); !reflect.DeepEqual(got, []string{"two"}) {
		t.Fatalf("completed=%v want [two]", got)
	}

	// Progress already recorded on a locked item cannot be withdrawn, and
	// re-sending it as done is a no-op rather than a refusal.
	rec := putPrepPlan(t, prepCompletionMux(store, "owner", gate), `{"completedAdd":["two","one"],"completedRemove":["three"]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	rec = putPrepPlan(t, prepCompletionMux(store, "owner", gate), `{"completedRemove":["two","one"]}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := store.completed(); !reflect.DeepEqual(got, []string{"two"}) {
		t.Fatalf("completed=%v want [two]", got)
	}
}

func TestCompletionDeltaIsOwnerScoped(t *testing.T) {
	store := fiveItemPlan("owner")
	rec := putPrepPlan(t, prepCompletionMux(store, "someone-else", prepOpenItemGate{}), `{"completedAdd":["one"]}`)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status=%d want 404", rec.Code)
	}
	if store.deltas != 0 || len(store.completed()) != 0 {
		t.Fatalf("another owner's plan was written: %v", store.completed())
	}
}

func TestApplyPrepPlanCompletionMalformedIDIsAbsence(t *testing.T) {
	plan, ok, err := NewRepository(nil).ApplyPrepPlanCompletion(
		context.Background(),
		"local-03355958-e0b1-4202-9d0d-3d1894d88a71",
		"00000000-0000-0000-0000-000000000001",
		[]string{"one"}, nil,
	)
	if err != nil || ok || plan != nil {
		t.Fatalf("want (nil, false, nil), got (%v, %v, %v)", plan, ok, err)
	}
}
