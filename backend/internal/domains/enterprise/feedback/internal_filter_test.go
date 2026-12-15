package feedback

import (
	"strings"
	"testing"
)

// The queue split is tri-state. A boolean with a default would have made one of
// the three answers — "show me both" — unreachable, which is the view the inbox
// opens on.
func TestInternalFilterIsTriState(t *testing.T) {
	both, args := buildWhere(ListFilter{})
	if strings.Contains(both, "is_internal") {
		t.Fatalf("an unset queue filter narrowed the inbox: %q", both)
	}
	if len(args) != 0 {
		t.Fatalf("args = %v, want none", args)
	}

	tasks, args := buildWhere(ListFilter{Internal: "true"})
	if !strings.Contains(tasks, "f.is_internal") || strings.Contains(tasks, "not f.is_internal") {
		t.Fatalf("team-task clause = %q", tasks)
	}
	if len(args) != 0 {
		t.Fatalf("the queue clause must not consume a bind parameter, got %v", args)
	}

	customer, _ := buildWhere(ListFilter{Internal: "false"})
	if !strings.Contains(customer, "not f.is_internal") {
		t.Fatalf("customer clause = %q", customer)
	}
}

// An unparseable value degrades to "no filter", matching filterValue's rule
// that a malformed narrowing must not silently empty the page.
func TestUnknownInternalValueDoesNotNarrow(t *testing.T) {
	where, _ := buildWhere(ListFilter{Internal: "perhaps"})
	if strings.Contains(where, "is_internal") {
		t.Fatalf("an unknown queue value narrowed the inbox: %q", where)
	}
}

// Same guard as the awaiting clause: literal-only, so List's offset/limit still
// land on len(args)+1 / +2.
func TestInternalFilterKeepsBindNumbering(t *testing.T) {
	where, args := buildWhere(ListFilter{Status: "new", Internal: "true", Search: "boom"})
	if len(args) != 2 || args[0] != "new" || args[1] != "boom" {
		t.Fatalf("args = %v, want [new boom]", args)
	}
	if strings.Contains(where, "$3") {
		t.Fatalf("unexpected third placeholder, offset/limit would collide: %q", where)
	}
}
