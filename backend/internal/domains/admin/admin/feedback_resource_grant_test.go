package admin

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Feedback submissions carry reporter contact details and have their own
// grant: the Feedback inbox (internal/domains/enterprise/feedback) answers only to it. The
// explorer resource and the ⌘K search used to follow the Users grant instead,
// so an Accounts-only operator could page every submission and contact email
// through /api/admin/resources/product_feedback.
func TestFeedbackResourceFollowsTheFeedbackGrant(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name   string
		grants map[string]string
		want   bool
	}{
		{"users manage only", map[string]string{identitykit.ModuleUsers: identitykit.GrantManage}, false},
		{"feedback view", map[string]string{identitykit.ModuleFeedback: identitykit.GrantView}, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			mux := http.NewServeMux()
			auth := roleAuth{role: identitykit.RoleAdmin, email: "ops@linearbits.com", grants: tc.grants}
			// A closed pool: clearing the gate fails at the query, never at 403.
			NewHandler(database.NewDB(closedMetricsPool(t)), nil, nil, nil, auth).Register(mux)

			for _, path := range []string{
				"/api/admin/resources/product_feedback",
				"/api/admin/resources/product_feedback/11111111-1111-4111-8111-111111111111",
			} {
				rec := httptest.NewRecorder()
				mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
				if got := rec.Code != http.StatusForbidden; got != tc.want {
					t.Errorf("GET %s = %d, want past the gate: %v", path, rec.Code, tc.want)
				}
			}

			p, _, _ := auth.ProfileFromRequest(t.Context(), nil)
			if got := adminResourceByName["product_feedback"].Perm(p); got != tc.want {
				t.Errorf("product_feedback Perm = %v, want %v (also gates global search hits)", got, tc.want)
			}
		})
	}
}
