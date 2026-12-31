package content

import (
	"context"
	"encoding/json"
	"errors"
	"sync/atomic"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type countingPlacementsStore struct {
	*stubStore
	batchCalls  atomic.Int32
	singleCalls atomic.Int32
	aliasCalls  atomic.Int32
	batchAlias  atomic.Int32
}

func (s *countingPlacementsStore) PublicItemIDsByProblemID(ctx context.Context, problemID string) ([]string, error) {
	s.singleCalls.Add(1)
	return s.stubStore.PublicItemIDsByProblemID(ctx, problemID)
}

func (s *countingPlacementsStore) PublicItemIDsByProblemIDs(ctx context.Context, problemIDs []string) (map[string][]string, error) {
	s.batchCalls.Add(1)
	return s.stubStore.PublicItemIDsByProblemIDs(ctx, problemIDs)
}

func (s *countingPlacementsStore) ResolveProblemContentID(_ context.Context, id string) (string, error) {
	s.aliasCalls.Add(1)
	return id, nil
}

func (s *countingPlacementsStore) ResolveProblemContentIDs(_ context.Context, ids []string) (map[string]string, error) {
	s.batchAlias.Add(1)
	out := make(map[string]string, len(ids))
	for _, id := range ids {
		out[id] = id
	}
	return out, nil
}

func TestGateItemFailsClosedWithoutEngine(t *testing.T) {
	h := &Handler{}
	body := json.RawMessage(`{"kind":"html","html":"<p>secret</p>"}`)
	item := ContentItem{ID: "paid-item", LessonBody: body, Gist: "answer"}
	h.gateItem(context.Background(), &identitykit.Profile{ID: "p1", PlanID: "pro"}, &item)
	if !item.Locked {
		t.Fatal("nil engine must lock the item")
	}
	if item.LessonBody != nil || item.Gist != "" {
		t.Fatal("nil engine must strip gated fields")
	}
}

func TestApplyCoursePaywallsFailsClosedWithoutEngine(t *testing.T) {
	h := &Handler{}
	courses := []ContentCourse{{
		ID: "course-1",
		Topics: []ContentTopic{{
			ID: "topic-1",
			Items: []ContentItem{{
				ID: "item-1", LessonBody: json.RawMessage(`{"kind":"html","html":"secret"}`),
			}},
		}},
	}}
	got := h.applyCoursePaywalls(context.Background(), nil, courses)
	if !got[0].Locked || !got[0].Topics[0].Locked || !got[0].Topics[0].Items[0].Locked {
		t.Fatal("nil engine must lock the catalog")
	}
	if got[0].Topics[0].Items[0].LessonBody != nil {
		t.Fatal("nil engine must strip lesson bodies")
	}
}

func TestProblemLockedForProfileFailsClosedWithoutEngine(t *testing.T) {
	h := &Handler{repo: &stubStore{}}
	if !h.ProblemLockedForProfile(context.Background(), &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "pro", SubscriptionStatus: "active",
	}, "two-sum") {
		t.Fatal("missing entitlement engine must lock the problem")
	}
	if !h.ProblemLockedForProfile(context.Background(), &identitykit.Profile{ID: "admin", IsAdmin: true}, "") {
		t.Fatal("blank problem id must stay locked")
	}
	batch := h.ProblemsLockedForProfile(context.Background(), &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "pro", SubscriptionStatus: "active",
	}, []string{"two-sum", "three-sum"})
	if !batch["two-sum"] || !batch["three-sum"] {
		t.Fatalf("missing engine batch=%v, want every id locked", batch)
	}
}

func TestProblemsLockedForProfileUnlocksAdminBypass(t *testing.T) {
	h := &Handler{repo: &stubStore{}}
	h.engine = entitlement.NewMemoryEngine(nil, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagLearn: {Key: entitlementkit.FlagLearn, Kind: "flag"},
	})
	batch := h.ProblemsLockedForProfile(context.Background(), &identitykit.Profile{
		ID: "admin", IsAdmin: true,
	}, []string{"two-sum"})
	if batch["two-sum"] {
		t.Fatalf("admin bypass batch=%v, want unlocked", batch)
	}
}

func TestProblemsLockedForProfile_BatchesPlacementLookup(t *testing.T) {
	store := &countingPlacementsStore{stubStore: &stubStore{
		itemIDsByProb: map[string][]string{
			"p1": {"item-1"},
			"p2": {"item-2"},
			"p3": {"item-3"},
		},
	}}
	h := &Handler{repo: store}
	h.engine = entitlement.NewMemoryEngine(nil, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagLearn: {Key: entitlementkit.FlagLearn, Kind: "flag"},
	})

	locked := h.ProblemsLockedForProfile(context.Background(), &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}, []string{"p1", "p2", "p3", "p2"})
	if len(locked) != 3 {
		t.Fatalf("locked map size = %d, want 3 unique ids", len(locked))
	}
	if got := store.batchCalls.Load(); got != 1 {
		t.Fatalf("batch placement calls = %d, want 1", got)
	}
	if got := store.singleCalls.Load(); got != 0 {
		t.Fatalf("single placement calls = %d, want 0", got)
	}
	if got := store.batchAlias.Load(); got != 1 {
		t.Fatalf("batch alias resolve calls = %d, want 1", got)
	}
	if got := store.aliasCalls.Load(); got != 0 {
		t.Fatalf("single alias resolve calls = %d, want 0", got)
	}
}

func TestProblemsLockedForProfileRejectsMissingPublicPlacement(t *testing.T) {
	h := &Handler{repo: &stubStore{itemIDsByProb: map[string][]string{}}}
	h.engine = entitlement.NewMemoryEngine(nil, nil, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagLearn:          {Key: entitlementkit.FlagLearn, Kind: "flag"},
		entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag"},
	})

	locked := h.ProblemsLockedForProfile(context.Background(), &identitykit.Profile{
		ID: "pro", PlanID: "pro", SubscriptionStatus: "active",
	}, []string{"missing-problem"})
	if !locked["missing-problem"] {
		t.Fatal("problem without a public catalog placement must stay locked")
	}
}

func TestItemsLockedForProfileIDs_UsesCatalogHierarchyAndFailsClosed(t *testing.T) {
	courses := []ContentCourse{
		{ID: "paid-course", Topics: []ContentTopic{{
			ID: "open-topic", Items: []ContentItem{{ID: "course-item", Kind: "reading"}},
		}}},
		{ID: "open-course", Topics: []ContentTopic{{
			ID: "paid-topic", Items: []ContentItem{{ID: "topic-item", Kind: "reading"}},
		}}},
	}
	h := NewHandler(&stubStore{courses: courses}, stubAuth{})
	h.engine = premiumMemoryEngine([]entitlement.Paywall{
		{RefType: "course", RefID: "paid-course", RequiredEntitlement: entitlementkit.FlagPremiumContent},
		{RefType: "topic", RefID: "paid-topic", RequiredEntitlement: entitlementkit.FlagPremiumContent},
	})

	ids := []string{"course-item", "topic-item", "forged-item", " course-item"}
	free := h.ItemsLockedForProfileIDs(context.Background(), &identitykit.Profile{ID: "free", PlanID: "free"}, ids)
	for _, id := range ids {
		if !free[id] {
			t.Fatalf("free item %q must be locked", id)
		}
	}

	pro := h.ItemsLockedForProfileIDs(context.Background(), &identitykit.Profile{
		ID: "pro", PlanID: "pro", SubscriptionStatus: "active",
	}, ids)
	if pro["course-item"] || pro["topic-item"] {
		t.Fatalf("pro catalog items must be unlocked: %+v", pro)
	}
	if !pro["forged-item"] {
		t.Fatal("unknown item must stay locked for pro")
	}
	if !pro[" course-item"] {
		t.Fatal("non-canonical item id must stay locked for pro")
	}

	withoutEngine := NewHandler(&stubStore{courses: courses}, stubAuth{})
	if got := withoutEngine.ItemsLockedForProfileIDs(context.Background(), nil, []string{"course-item"}); !got["course-item"] {
		t.Fatal("prep item gate must fail closed when the entitlement engine is unavailable")
	}
}

type failingResolveEngine struct {
	*entitlement.Engine
}

func (failingResolveEngine) Resolve(context.Context, entitlementkit.ResolveOptions) (*entitlementkit.Resolved, error) {
	return nil, errors.New("billing down")
}

func TestItemsLockedForProfileIDsCheckedReturnsUnavailableOnResolveFailure(t *testing.T) {
	courses := []ContentCourse{{
		ID: "open-course",
		Topics: []ContentTopic{{
			ID: "open-topic", Items: []ContentItem{{ID: "item-1", Kind: "reading"}},
		}},
	}}
	h := NewHandler(&stubStore{courses: courses}, stubAuth{})
	h.engine = failingResolveEngine{Engine: entitlement.NewMemoryEngine(nil, nil, nil)}
	_, err := h.ItemsLockedForProfileIDsChecked(context.Background(), &identitykit.Profile{
		ID: "user-1", PlanID: "free",
	}, []string{"item-1"})
	if !errors.Is(err, ErrProblemAccessUnavailable) {
		t.Fatalf("err = %v, want ErrProblemAccessUnavailable", err)
	}
}
