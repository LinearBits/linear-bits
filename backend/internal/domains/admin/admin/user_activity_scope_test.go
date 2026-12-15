package admin

import (
	"net/http"
	"net/http/httptest"
	"regexp"
	"slices"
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
	const id = "11111111-1111-4111-8111-111111111111"

	ownerSQL, ownerArgs := userActivityQuery(id, true)
	if !strings.Contains(ownerSQL, "actor_profile_id = $1::uuid or record_id = $2") {
		t.Errorf("owner feed lost the actor half of the trail:\n%s", ownerSQL)
	}
	if got := maxPlaceholder(ownerSQL); got != len(ownerArgs) {
		t.Errorf("owner query binds %d args for %d placeholders", len(ownerArgs), got)
	}

	sql, args := userActivityQuery(id, false)
	if strings.Contains(sql, "actor_profile_id =") {
		t.Errorf("non-owner feed still includes the account's own console actions:\n%s", sql)
	}
	for _, clause := range []string{"record_id = $1", "resource = 'profiles'", "action <> all($2::text[])"} {
		if !strings.Contains(sql, clause) {
			t.Errorf("non-owner feed is missing %q:\n%s", clause, sql)
		}
	}
	if got := maxPlaceholder(sql); got != len(args) {
		t.Fatalf("non-owner query binds %d args for %d placeholders", len(args), got)
	}
	if args[0] != id {
		t.Errorf("record arg = %v, want %s", args[0], id)
	}
	hidden, ok := args[1].([]string)
	if !ok {
		t.Fatalf("hidden actions arg = %T, want []string", args[1])
	}
	for _, action := range []string{auditBilling, auditRole} {
		if !slices.Contains(hidden, action) {
			t.Errorf("non-owner feed shows %q rows", action)
		}
	}
	// The feed exists for these; hiding them would empty the panel.
	for _, action := range []string{"note", "account_suspend", "force_logout", auditUpdate} {
		if slices.Contains(hidden, action) {
			t.Errorf("non-owner feed hides the account operation %q", action)
		}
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
