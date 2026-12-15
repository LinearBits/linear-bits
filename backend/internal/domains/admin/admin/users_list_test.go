package admin

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func mustQuery(t *testing.T, raw string) url.Values {
	t.Helper()
	q, err := url.ParseQuery(raw)
	if err != nil {
		t.Fatal(err)
	}
	return q
}

func TestParseListUsersQueryDefaultsToNewestFirst(t *testing.T) {
	f, err := parseListUsersQuery(url.Values{})
	if err != nil {
		t.Fatal(err)
	}
	if f.Sort != "created_at" || f.Dir != "desc" {
		t.Fatalf("default sort = %s %s, want created_at desc", f.Sort, f.Dir)
	}
	if got := listUsersOrderBy(f); got != "created_at desc nulls last, id desc" {
		t.Fatalf("order by = %q", got)
	}
}

func TestParseListUsersQueryTextSortDefaultsAscending(t *testing.T) {
	f, err := parseListUsersQuery(mustQuery(t, "sort=email"))
	if err != nil {
		t.Fatal(err)
	}
	if got := listUsersOrderBy(f); got != "lower(email) asc nulls last, id asc" {
		t.Fatalf("order by = %q", got)
	}
	f, err = parseListUsersQuery(mustQuery(t, "sort=display_name&dir=desc"))
	if err != nil {
		t.Fatal(err)
	}
	if got := listUsersOrderBy(f); got != "lower(display_name) desc nulls last, id desc" {
		t.Fatalf("order by = %q", got)
	}
}

func TestParseListUsersQueryRefusesInvalidInput(t *testing.T) {
	for _, raw := range []string{
		"sort=password_hash",
		"sort=created_at%3Bdrop+table+profiles",
		"sort=last_active",
		"dir=sideways",
		"account_status=deleted",
		"is_admin=maybe",
		"joined_after=yesterday",
		"joined_before=2026-13-01",
		"joined_after=2026-10-02&joined_before=2026-10-01",
		"q=" + strings.Repeat("a", maxUserSearchLen+1),
	} {
		if _, err := parseListUsersQuery(mustQuery(t, raw)); err == nil {
			t.Errorf("%s: want an error", raw)
		}
	}
}

func TestParseListUsersQueryDateBoundsAreWholeDays(t *testing.T) {
	f, err := parseListUsersQuery(mustQuery(t, "joined_after=2026-10-01&joined_before=2026-10-01"))
	if err != nil {
		t.Fatal(err)
	}
	if want := time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC); !f.JoinedAfter.Equal(want) {
		t.Errorf("joined_after = %v, want %v", f.JoinedAfter, want)
	}
	if want := time.Date(2026, 10, 2, 0, 0, 0, 0, time.UTC); !f.JoinedBefore.Equal(want) {
		t.Errorf("joined_before = %v, want the next midnight %v", f.JoinedBefore, want)
	}
	f, err = parseListUsersQuery(mustQuery(t, "joined_after=2026-10-01T12:00:00%2B02:00"))
	if err != nil {
		t.Fatal(err)
	}
	if want := time.Date(2026, 10, 1, 10, 0, 0, 0, time.UTC); !f.JoinedAfter.Equal(want) {
		t.Errorf("RFC 3339 joined_after = %v, want %v", f.JoinedAfter, want)
	}
}

func TestBuildListUsersWhereSearchesEmailAndName(t *testing.T) {
	f, err := parseListUsersQuery(mustQuery(t, "q=Ada_100%25"))
	if err != nil {
		t.Fatal(err)
	}
	where, args := buildListUsersWhere(f)
	want := `is_anonymous = false AND (lower(email) like $1 escape '\' or lower(display_name) like $1 escape '\')`
	if where != want {
		t.Fatalf("where = %q\nwant  %q", where, want)
	}
	if len(args) != 1 || args[0] != `%ada\_100\%%` {
		t.Fatalf("args = %#v, want the escaped lower-case pattern", args)
	}
}

func TestBuildListUsersWhereTreatsAProfileIDAsExact(t *testing.T) {
	f, err := parseListUsersQuery(mustQuery(t, "q=11111111-1111-4111-8111-111111111111"))
	if err != nil {
		t.Fatal(err)
	}
	where, args := buildListUsersWhere(f)
	if where != "is_anonymous = false AND id = $1" || len(args) != 1 {
		t.Fatalf("where = %q args = %#v, want an exact id match", where, args)
	}
}

func TestBuildListUsersWhereNumbersEveryFilterInOrder(t *testing.T) {
	f, err := parseListUsersQuery(mustQuery(t,
		"q=ada&email=lb.com&plan_id=pro&subscription_status=active&account_status=suspended"+
			"&is_admin=true&joined_after=2026-01-01&joined_before=2026-02-01"))
	if err != nil {
		t.Fatal(err)
	}
	where, args := buildListUsersWhere(f)
	if len(args) != 8 {
		t.Fatalf("args = %d, want 8", len(args))
	}
	for i, frag := range []string{
		"display_name) like $1", "lower(email) like $2", "plan_id = $3", "subscription_status = $4",
		"account_status = $5", ") = $6", "created_at >= $7", "created_at < $8",
	} {
		if !strings.Contains(where, frag) {
			t.Errorf("clause %d: %q missing from %q", i+1, frag, where)
		}
	}
}

// The list is a read: view clears it, and a bad filter is a 400 the gate sees
// first. With no grant on users the gate refuses before any parsing.
func TestListUsersFilterValidationRunsBehindTheGate(t *testing.T) {
	outsider := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleFlags: identitykit.GrantManage})
	rec := httptest.NewRecorder()
	outsider.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/users?sort=nope", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("no users grant = %d, want 403", rec.Code)
	}
}
