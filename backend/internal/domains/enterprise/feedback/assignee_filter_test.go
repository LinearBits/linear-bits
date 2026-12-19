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

func TestAssigneeClauseUsesUUIDAndRejectsMalformed(t *testing.T) {
	whereBad, argsBad := buildWhere(ListFilter{Status: "new", Assignee: "abc"})
	if !strings.Contains(whereBad, " and false") {
		t.Fatalf("malformed assignee should match no rows, got: %q", whereBad)
	}
	if len(argsBad) != 1 || argsBad[0] != "new" {
		t.Fatalf("argsBad = %v, want [new]", argsBad)
	}
	const validUUID = "33333333-3333-4333-8333-333333333333"
	whereGood, argsGood := buildWhere(ListFilter{Status: "new", Assignee: validUUID})
	if !strings.Contains(whereGood, "f.assignee_profile_id = $2::uuid") {
		t.Fatalf("valid assignee clause should use uuid equality: %q", whereGood)
	}
	if len(argsGood) != 2 || argsGood[1] != validUUID {
		t.Fatalf("argsGood = %v, want [new %s]", argsGood, validUUID)
	}
	none, _ := buildWhere(ListFilter{})
	if strings.Contains(none, "assignee_profile_id") {
		t.Fatalf("an unset assignee narrowed the inbox: %q", none)
	}
}
