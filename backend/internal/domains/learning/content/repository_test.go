package content

import (
	"reflect"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content/sqlcgen"
)

func TestNewRepository(t *testing.T) {
	repo := NewRepository(nil)
	if repo == nil {
		t.Errorf("expected non-nil repository")
	}
}

func TestUniqueProblemQuizPrompts(t *testing.T) {
	questions := []ContentQuestion{
		{ID: "two-sum::easy-pattern", Prompt: "Which approach fits Two sum?", Difficulty: "Easy"},
		{ID: "two-sum::pattern", Prompt: " which   approach fits two SUM? "},
		{ID: "two-sum::invariant", Prompt: "What makes the lookup safe?"},
	}
	got := uniqueProblemQuizPrompts(questions)
	if len(got) != 2 {
		t.Fatalf("got %d questions, want 2", len(got))
	}
	if got[0].ID != questions[0].ID || got[1].ID != questions[2].ID {
		t.Fatalf("kept question IDs %q and %q", got[0].ID, got[1].ID)
	}
}

// An import leaves every sibling at sort_order 0; moving one must swap it with
// its neighbour, not give the pair fresh values that sort after everyone else.
func TestReorderSortOrdersRenumbersCollidingSiblings(t *testing.T) {
	tied := []sqlcgen.ListTopicItemSortOrdersRow{
		{ID: "a", SortOrder: 0}, {ID: "b", SortOrder: 0}, {ID: "c", SortOrder: 0}, {ID: "d", SortOrder: 0},
	}
	got := reorderSortOrders(tied, 2, 3)
	want := map[string]int32{"b": 1, "c": 3, "d": 2}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("tied writes = %v, want %v", got, want)
	}

	distinct := []sqlcgen.ListTopicItemSortOrdersRow{{ID: "a", SortOrder: 10}, {ID: "b", SortOrder: 20}, {ID: "c", SortOrder: 30}}
	got = reorderSortOrders(distinct, 1, 0)
	want = map[string]int32{"a": 20, "b": 10}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("distinct writes = %v, want %v", got, want)
	}
}
