package admin

import (
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"strconv"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var sqlPlaceholder = regexp.MustCompile(`\$(\d+)`)

func maxPlaceholder(sql string) int {
	n := 0
	for _, m := range sqlPlaceholder.FindAllStringSubmatch(sql, -1) {
		if k, err := strconv.Atoi(m[1]); err == nil && k > n {
			n = k
		}
	}
	return n
}

// The account activity feed opens with the Users view grant. It used to list
// every audit row the account appears in, so a non-owner read what the
// account record itself hides from them: billing overrides and credit balances
// (Revenue, owner-only), console role and grant changes (handleGetUser blanks
// admin_modules for a non-owner), and — opening a colleague's or the owner's
// account — that operator's own console actions, which is the owner-only audit
// log.
func TestUserActivityQueryScopesANonOwner(t *testing.T) {
	t.Parallel()
	auditSrcBytes, err := os.ReadFile("../../../platform/audit/admin_queries.go")
	if err != nil {
		t.Fatal(err)
	}
	auditSrc := string(auditSrcBytes)
	for _, want := range []string{
		"where actor_profile_id = $1::uuid or record_id = $2",
		"where record_id = $1 and resource = 'profiles' and action <> all($2::text[])",
	} {
		if !strings.Contains(auditSrc, want) {
			t.Errorf("platform/audit/admin_queries.go missing %q", want)
		}
	}
	repoSrcBytes, err := os.ReadFile("users_ops_repository.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(repoSrcBytes), "[]string{auditBilling, auditRole}") {
		t.Errorf("non-owner activity feed must exclude billing and role actions")
	}
}

// The scoping must not move the gate: the Users view grant still opens the
// feed, and no Users grant still does not.
func TestUserActivityGateIsTheUsersViewGrant(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		grants map[string]string
		pass   bool
	}{
		{map[string]string{identitykit.ModuleUsers: identitykit.GrantView}, true},
		{map[string]string{identitykit.ModuleFeedback: identitykit.GrantManage}, false},
	} {
		mux := http.NewServeMux()
		NewHandler(database.NewDB(closedMetricsPool(t)), nil, nil, nil,
			roleAuth{role: identitykit.RoleAdmin, email: "ops@linearbits.com", grants: tc.grants}).Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet,
			"/api/admin/users/11111111-1111-4111-8111-111111111111/activity", nil))
		if passed := rec.Code != http.StatusForbidden; passed != tc.pass {
			t.Errorf("grants %v: status %d, want past the gate %v", tc.grants, rec.Code, tc.pass)
		}
	}
}
