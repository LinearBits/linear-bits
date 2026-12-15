package feedback

import (
	"strings"
	"testing"
)

// TestAwaitingFilterIncludesNeverAnswered pins the "awaiting our reply" queue to
// the same definition the ops dashboard counts with (support_awaiting in
// internal/admin/ops_metrics.go):
//
//	last_reply_role in ('', 'reporter')
//
// Migration 158 defaults last_reply_role to the empty string and the insert
// never sets it, so a report with zero replies holds that empty value —
// filtering on 'reporter' alone hid exactly the rows nobody had answered yet,
// while the dashboard kept counting them.
//
// Keep the clause in the indented block above: in prose, gofmt's doc-comment
// formatter turns a pair of single quotes into a Unicode right quote, which
// silently corrupted the SQL this comment exists to document.
func TestAwaitingFilterIncludesNeverAnswered(t *testing.T) {
	where, args := buildWhere(ListFilter{Awaiting: true})
	if !strings.Contains(where, "f.last_reply_role in ('', 'reporter')") {
		t.Fatalf("awaiting clause = %q, want last_reply_role in ('', 'reporter')", where)
	}
	if len(args) != 0 {
		t.Fatalf("awaiting clause must not consume a bind parameter, got %v", args)
	}
	// Not a status filter: the console composes open/unresolved separately, so
	// unresolved=false must still return resolved threads.
	if strings.Contains(where, "f.status") {
		t.Fatalf("awaiting must not imply a status constraint: %q", where)
	}
}

// TestBuildWhereBindNumberingWithAwaiting guards the numbering List depends on:
// the awaiting clause is literal-only, so parameters keep counting from the
// filters that do bind, and List's offset/limit land on len(args)+1 / +2.
func TestBuildWhereBindNumberingWithAwaiting(t *testing.T) {
	where, args := buildWhere(ListFilter{Status: "new", Awaiting: true, Search: "boom"})
	if len(args) != 2 || args[0] != "new" || args[1] != "boom" {
		t.Fatalf("args = %v, want [new boom]", args)
	}
	if !strings.Contains(where, "f.status = $1") {
		t.Fatalf("status placeholder drifted: %q", where)
	}
	if !strings.Contains(where, "coalesce(f.subject, '') ilike '%' || $2 || '%'") {
		t.Fatalf("search placeholder drifted: %q", where)
	}
	if strings.Contains(where, "$3") {
		t.Fatalf("unexpected third placeholder, offset/limit would collide: %q", where)
	}
}
