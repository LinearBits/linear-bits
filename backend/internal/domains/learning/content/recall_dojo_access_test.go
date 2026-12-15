package content

import (
	"context"
	"errors"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type recallDojoAccessStore struct {
	*stubStore
	canonical    string
	resolveErr   error
	placementErr error
	loadedID     string
	fullLoads    int
}

func (s *recallDojoAccessStore) ResolveProblemContentID(context.Context, string) (string, error) {
	return s.canonical, s.resolveErr
}
func (s *recallDojoAccessStore) ContentProblemByID(ctx context.Context, id string) (*ContentProblem, error) {
	s.fullLoads++
	return s.ContentProblemBriefByCanonicalID(ctx, id)
}
func (s *recallDojoAccessStore) ContentProblemBriefByCanonicalID(_ context.Context, id string) (*ContentProblem, error) {
	s.loadedID = id
	if s.problem != nil && s.problem.ID == id {
		return s.problem, nil
	}
	return nil, nil
}
func (s *recallDojoAccessStore) PublicItemIDsByProblemID(ctx context.Context, id string) ([]string, error) {
	if s.placementErr != nil {
		return nil, s.placementErr
	}
	return s.stubStore.PublicItemIDsByProblemID(ctx, id)
}

func TestRecallDojoAccessResolvesPublishedCanonicalProblem(t *testing.T) {
	store := &recallDojoAccessStore{stubStore: &stubStore{problem: &ContentProblem{ID: "canonical", PluginID: "authored-plugin"}, itemIDsByProb: map[string][]string{"canonical": {"placement"}}}, canonical: "canonical"}
	h := NewHandler(store, nil)
	h.engine = entitlement.NewMemoryEngine(nil, nil, nil)
	p := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", PlanID: "free"}
	id, plugin, unlock, err := h.LoadPublishedRecallDojoProblem(context.Background(), p, "placement")
	if err != nil || id != "canonical" || plugin != "authored-plugin" || unlock != nil || store.loadedID != "canonical" || store.fullLoads != 0 {
		t.Fatalf("id=%q plugin=%q unlock=%+v err=%v full loads=%d", id, plugin, unlock, err, store.fullLoads)
	}
	for _, scenario := range []struct {
		name    string
		setup   func()
		wantErr bool
	}{
		{"resolver failure", func() { store.resolveErr = errors.New("resolver down") }, true},
		{"placement failure", func() { store.resolveErr = nil; store.placementErr = errors.New("catalog down") }, true},
		{"unpublished", func() { store.placementErr = nil; store.itemIDsByProb = nil }, false},
		{"archived", func() {
			store.itemIDsByProb = map[string][]string{"canonical": {"placement"}}
			store.problem.Archived = true
		}, false},
		{"missing engine", func() { store.problem.Archived = false; h.engine = nil }, true},
	} {
		t.Run(scenario.name, func(t *testing.T) {
			scenario.setup()
			id, _, _, err := h.LoadPublishedRecallDojoProblem(context.Background(), p, "placement")
			if id != "" || (err != nil) != scenario.wantErr {
				t.Fatalf("id=%q err=%v", id, err)
			}
		})
	}
}

func TestRecallDojoPublishedProblemOpensForGuestAfterMigration(t *testing.T) {
	store := &recallDojoAccessStore{
		stubStore: &stubStore{problem: &ContentProblem{ID: "canonical", PluginID: "authored-plugin"},
			itemIDsByProb: map[string][]string{"canonical": {"placement"}}},
		canonical: "canonical",
	}
	h := NewHandler(store, nil)
	h.SetEntitlementEngine(freeLearningContentEngine())
	id, plugin, unlock, err := h.LoadPublishedRecallDojoProblem(context.Background(), nil, "placement")
	if err != nil || id != "canonical" || plugin != "authored-plugin" || unlock != nil {
		t.Fatalf("guest dojo id=%q plugin=%q unlock=%+v err=%v", id, plugin, unlock, err)
	}
}

func TestRecallDojoAccessPreservesReadTierDenial(t *testing.T) {
	store := &recallDojoAccessStore{stubStore: &stubStore{problem: &ContentProblem{ID: "canonical", PluginID: "authored-plugin"}, itemIDsByProb: map[string][]string{"canonical": {"placement"}}}, canonical: "canonical"}
	h := meteredHandler()
	h.repo = store
	p := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", PlanID: "free"}
	id, plugin, unlock, err := h.LoadPublishedRecallDojoProblem(context.Background(), p, "placement")
	if err != nil || id != "canonical" || plugin != "authored-plugin" || unlock == nil || !unlock.Locked || unlock.Access != entitlementkit.AccessRead {
		t.Fatalf("id=%q plugin=%q unlock=%+v err=%v", id, plugin, unlock, err)
	}
	if store.problem.Locked || store.problem.PluginID != "authored-plugin" {
		t.Fatal("access probe mutated repository content")
	}
}
