package feedback

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The "Assigned to me" view narrows every page server-side, so the handler has
// to turn the client's "me" into the signed-in operator's own id.
func TestAssigneeFilterResolvesMe(t *testing.T) {
	actor := adminWithFeedbackGrant(identitykit.GrantView)
	store := &stubStore{item: Item{ID: grantTicketID, Reference: "FB-ABC234"}}
	h := NewHandler(store, stubAuth{p: actor}, &capturingNotifier{})

	cases := map[string]string{
		"me":                                   actor.ID,
		"ME":                                   actor.ID,
		"33333333-3333-4333-8333-333333333333": "33333333-3333-4333-8333-333333333333",
		"":                                     "",
	}
	for raw, want := range cases {
		rr := serve(t, h, httptest.NewRequest(http.MethodGet, "/api/admin/feedback?assignee="+raw, nil))
		if rr.Code != http.StatusOK {
			t.Fatalf("assignee=%q: status %d, body=%s", raw, rr.Code, rr.Body.String())
		}
		if store.listed.Assignee != want {
			t.Errorf("assignee=%q: filter %q, want %q", raw, store.listed.Assignee, want)
		}
	}
}

func TestAssigneeClauseComparesAsText(t *testing.T) {
	where, args := buildWhere(ListFilter{Status: "new", Assignee: "abc"})
	if !strings.Contains(where, "f.assignee_profile_id::text = $2") {
		t.Fatalf("assignee clause missing or miscounted: %q", where)
	}
	if len(args) != 2 || args[1] != "abc" {
		t.Fatalf("args = %v, want [new abc]", args)
	}
	none, _ := buildWhere(ListFilter{})
	if strings.Contains(none, "assignee_profile_id") {
		t.Fatalf("an unset assignee narrowed the inbox: %q", none)
	}
}
