package content

import (
	"errors"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// A placements query that fails must reach a learner-state read as an error,
// not as "every problem is locked": the read answered that with an empty 200
// and the client replaced the learner's local progress with it. The unchecked
// call keeps failing closed for the write paths.
func TestProblemsLockedForProfileCheckedReportsAPlacementOutage(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	viewer := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active"}
	engines := map[string]*entitlement.Engine{
		"free learning": freeLibraryEngine(),
		"legacy plans":  premiumMemoryEngine(nil),
	}
	for name, engine := range engines {
		t.Run(name, func(t *testing.T) {
			store := &failingPlacementsStore{stubStore: &stubStore{courses: freeLibraryCourses()}}
			h := NewHandler(store, stubAuth{})
			h.SetEntitlementEngine(engine)

			locked, err := h.ProblemsLockedForProfileChecked(t.Context(), viewer, []string{"pa", "pb"})
			if !errors.Is(err, ErrProblemAccessUnavailable) {
				t.Fatalf("err = %v, want ErrProblemAccessUnavailable", err)
			}
			if !locked["pa"] || !locked["pb"] {
				t.Fatalf("the verdicts beside the error must still fail closed: %v", locked)
			}
			unchecked := h.ProblemsLockedForProfile(t.Context(), viewer, []string{"pa"})
			if !unchecked["pa"] {
				t.Fatal("the unchecked gate must keep failing closed on an outage")
			}
		})
	}
}

func TestProblemsLockedForProfileCheckedReportsAMissingRegistry(t *testing.T) {
	h := NewHandler(&stubStore{}, stubAuth{})
	if _, err := h.ProblemsLockedForProfileChecked(t.Context(), &identitykit.Profile{ID: "p"}, []string{"pa"}); !errors.Is(err, ErrProblemAccessUnavailable) {
		t.Fatalf("err = %v, want ErrProblemAccessUnavailable", err)
	}
	if locked, err := h.ProblemsLockedForProfileChecked(t.Context(), &identitykit.Profile{ID: "p"}, nil); err != nil || len(locked) != 0 {
		t.Fatalf("an empty batch is no outage: locked=%v err=%v", locked, err)
	}
}

// Non-vacuity: with readable sources the checked gate decides exactly as the
// unchecked one does.
func TestProblemsLockedForProfileCheckedMatchesTheGateWhenReadable(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	store := &stubStore{courses: freeLibraryCourses(), itemIDsByProb: map[string][]string{
		"pa": {"free-a"}, "pp": {"plan-walled"},
	}}
	h := NewHandler(store, stubAuth{})
	h.SetEntitlementEngine(freeLibraryEngine())
	viewer := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	ids := []string{"pa", "pp", "missing"}
	checked, err := h.ProblemsLockedForProfileChecked(t.Context(), viewer, ids)
	if err != nil {
		t.Fatalf("readable sources reported an outage: %v", err)
	}
	unchecked := h.ProblemsLockedForProfile(t.Context(), viewer, ids)
	for _, id := range ids {
		if checked[id] != unchecked[id] {
			t.Fatalf("%s: checked=%v unchecked=%v", id, checked[id], unchecked[id])
		}
	}
	if checked["pa"] || !checked["pp"] || !checked["missing"] {
		t.Fatalf("verdicts = %v, want pa open, pp plan-walled, missing locked", checked)
	}
}
