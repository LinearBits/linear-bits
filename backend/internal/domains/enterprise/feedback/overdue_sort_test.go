//go:build integration

package feedback

import (
	"context"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestOverdueFilterIsLiteralOnly(t *testing.T) {
	where, args := buildWhere(ListFilter{Status: "new", Overdue: true, Search: "boom"})
	if !strings.Contains(where, "interval '48 hours'") || !strings.Contains(where, "f.last_reply_role in ('', 'reporter')") {
		t.Fatalf("overdue clause = %q", where)
	}
	if len(args) != 2 || strings.Contains(where, "$3") {
		t.Fatalf("overdue must not consume a bind parameter: args=%v where=%q", args, where)
	}
	if plain, _ := buildWhere(ListFilter{}); strings.Contains(plain, "48 hours") {
		t.Fatalf("the default predicate must not carry the overdue clause: %q", plain)
	}
}

// The SQL interval and the Go constant are one SLA; if they drift the badge and
// the quick filter disagree about the same row.
func TestOverdueSQLMatchesOverdueAfter(t *testing.T) {
	if OverdueAfter != 48*time.Hour || !strings.Contains(overdueSQL, "interval '48 hours'") {
		t.Fatalf("OverdueAfter=%v, overdueSQL=%q", OverdueAfter, overdueSQL)
	}
}

func TestIsOverdue(t *testing.T) {
	now := time.Date(2026, 10, 21, 12, 0, 0, 0, time.UTC)
	old := now.Add(-49 * time.Hour)
	recent := now.Add(-2 * time.Hour)
	cases := []struct {
		name string
		it   Item
		want bool
	}{
		{"never answered, old", Item{Status: "new", CreatedAt: old}, true},
		{"never answered, fresh", Item{Status: "new", CreatedAt: recent}, false},
		{"reporter wrote recently", Item{Status: "triaged", CreatedAt: old, LastReplyRole: "reporter", LastReplyAt: &recent}, false},
		{"reporter waiting 49h", Item{Status: "in_progress", CreatedAt: old, LastReplyRole: "reporter", LastReplyAt: &old}, true},
		// Staff spoke last: waiting on the customer, however long ago.
		{"staff replied long ago", Item{Status: "triaged", CreatedAt: old, LastReplyRole: "operator", LastReplyAt: &old}, false},
		{"closed is never overdue", Item{Status: "resolved", CreatedAt: old}, false},
		{"duplicate is never overdue", Item{Status: "duplicate", CreatedAt: old}, false},
	}
	for _, tc := range cases {
		if got := isOverdue(tc.it, now); got != tc.want {
			t.Errorf("%s: overdue=%v, want %v", tc.name, got, tc.want)
		}
	}
}

func TestListOrderIsAllowListed(t *testing.T) {
	if listOrder("") != listOrders["newest"] || listOrder("f.id; drop table x") != listOrders["newest"] {
		t.Fatal("an unknown sort must fall back to newest, never interpolate")
	}
	if !strings.HasPrefix(listOrder("oldest"), "f.created_at asc") {
		t.Fatalf("oldest = %q", listOrder("oldest"))
	}
	if !strings.Contains(listOrder("priority"), "'urgent' then 0") {
		t.Fatalf("priority = %q", listOrder("priority"))
	}
	if !strings.HasPrefix(listOrder("activity"), "f.updated_at desc") {
		t.Fatalf("activity = %q", listOrder("activity"))
	}
}

func TestListFilterReadsOverdueAndSort(t *testing.T) {
	r := httptest.NewRequest("GET", "/api/admin/feedback?overdue=true&sort=priority", nil)
	f := listFilterFromRequest(r, &identitykit.Profile{ID: "a"})
	if !f.Overdue || f.Sort != "priority" {
		t.Fatalf("filter = %+v", f)
	}
}

func TestOverdueAndSortAgainstPostgres(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.feedback_tickets where description like 'sla48 %'`)
	}
	cleanup()
	t.Cleanup(cleanup)
	repo := NewRepository(database.NewDB(pool))
	create := func(msg, priority string, age time.Duration) Item {
		t.Helper()
		n, err := normalize(SubmitInput{Kind: "bug", Message: "sla48 " + msg, App: "pad"})
		if err != nil {
			t.Fatal(err)
		}
		it, err := repo.Create(ctx, n, nil, "ua", "127.0.0.1")
		if err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `update platform.feedback_tickets
set created_at = now() - $2::interval, updated_at = now() - $2::interval, priority = $3 where id = $1`,
			it.ID, age.String(), priority); err != nil {
			t.Fatal(err)
		}
		return it
	}
	stale := create("stale", "low", 72*time.Hour)
	answered := create("answered", "urgent", 72*time.Hour)
	fresh := create("fresh", "high", time.Hour)
	if _, err := repo.AddReply(ctx, answered.ID, Reply{AuthorRole: "operator", AuthorName: "Ops", Body: "on it"}); err != nil {
		t.Fatal(err)
	}

	rows, total, err := repo.List(ctx, ListFilter{Search: "sla48", Overdue: true})
	if err != nil || total != 1 || rows[0].ID != stale.ID || !rows[0].Overdue {
		t.Fatalf("overdue list total=%d rows=%+v err=%v", total, rows, err)
	}

	ids := func(sort string) []string {
		rows, _, err := repo.List(ctx, ListFilter{Search: "sla48", Sort: sort})
		if err != nil {
			t.Fatal(err)
		}
		out := make([]string, len(rows))
		for i, row := range rows {
			out[i] = row.ID
			if row.ID == answered.ID && (row.LastReplyRole != "operator" || row.Overdue) {
				t.Fatalf("answered row = %+v, want staff last and not overdue", row)
			}
		}
		return out
	}
	if got := ids("priority"); len(got) != 3 || got[0] != answered.ID || got[1] != fresh.ID || got[2] != stale.ID {
		t.Fatalf("priority order = %v", got)
	}
	if got := ids("oldest"); len(got) != 3 || got[2] != fresh.ID {
		t.Fatalf("oldest order = %v", got)
	}
	// The reply bumped updated_at, so the answered report is the latest activity.
	if got := ids("activity"); len(got) != 3 || got[0] != answered.ID {
		t.Fatalf("activity order = %v", got)
	}

	// Staff replied 3 days ago and the customer never answered: waiting on the
	// customer, so not overdue. A reporter who chased 60h ago after a staff
	// reply is waiting on us, clocked from that message.
	quiet := create("chase quiet", "normal", 96*time.Hour)
	chased := create("chase chased", "normal", 96*time.Hour)
	for _, rp := range []struct {
		id   string
		role string
	}{{quiet.ID, "operator"}, {chased.ID, "operator"}, {chased.ID, "reporter"}} {
		if _, err := repo.AddReply(ctx, rp.id, Reply{AuthorRole: rp.role, AuthorName: "x", Body: "msg"}); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := pool.Exec(ctx, `update platform.feedback_tickets set last_reply_at = now() - interval '72 hours'
where id = $1`, quiet.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `update platform.feedback_tickets set last_reply_at = now() - interval '60 hours'
where id = $1`, chased.ID); err != nil {
		t.Fatal(err)
	}
	rows, total, err = repo.List(ctx, ListFilter{Search: "sla48 chase", Overdue: true})
	if err != nil || total != 1 || rows[0].ID != chased.ID || !rows[0].Overdue {
		t.Fatalf("chase overdue total=%d rows=%+v err=%v", total, rows, err)
	}
	all, _, err := repo.List(ctx, ListFilter{Search: "sla48 chase"})
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range all {
		if row.ID == quiet.ID && row.Overdue {
			t.Fatal("a ticket waiting on the customer was badged overdue")
		}
	}
}
