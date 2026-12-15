package feedback

import (
	"net/http/httptest"
	"strings"
	"testing"
)

// The inbox's Closed view is the terminal statuses only, the mirror of the
// default Unresolved view, and like it adds no bind parameter.
func TestClosedFilterNarrowsToTerminalStatuses(t *testing.T) {
	where, args := buildWhere(ListFilter{Closed: true})
	for status := range closedStatuses {
		if !strings.Contains(where, "'"+status+"'") {
			t.Fatalf("closed clause %q is missing %q", where, status)
		}
	}
	for _, open := range captureStatuses {
		if strings.Contains(where, "'"+open+"'") {
			t.Fatalf("closed clause %q includes open status %q", where, open)
		}
	}
	if len(args) != 0 {
		t.Fatalf("the closed clause must not consume a bind parameter, got %v", args)
	}

	none, _ := buildWhere(ListFilter{})
	if strings.Contains(none, "'resolved'") {
		t.Fatalf("an unset closed view narrowed the inbox: %q", none)
	}
}

func TestClosedFilterReadsQueryParam(t *testing.T) {
	r := httptest.NewRequest("GET", "/api/admin/feedback?closed=true", nil)
	if f := listFilterFromRequest(r, nil); !f.Closed || f.Unresolved {
		t.Fatalf("closed=true parsed as %+v", f)
	}
	r = httptest.NewRequest("GET", "/api/admin/feedback?closed=1", nil)
	if f := listFilterFromRequest(r, nil); f.Closed {
		t.Fatal("closed only accepts true, like unresolved")
	}
}
