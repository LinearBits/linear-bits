package admin

import (
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var revenueLedgerPaths = []string{
	"/api/admin/billing/refunds",
	"/api/admin/billing/events",
	"/api/admin/billing/past-due",
	"/api/admin/billing/mrr-series",
	"/api/admin/billing/unified-ledger",
}

func TestHasDatabasePoolReturnsFalseWithoutDB(t *testing.T) {
	t.Parallel()
	var nilHandler *Handler
	if nilHandler.hasDatabasePool() {
		t.Fatal("nil Handler reported database pool available")
	}
	if (&Handler{}).hasDatabasePool() {
		t.Fatal("Handler without db reported database pool available")
	}
}

func TestRevenueLedgersRequirePlatformOwner(t *testing.T) {
	t.Parallel()
	viewer := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleBilling: identitykit.GrantView})
	owner := accessMux(identitykit.RoleOwner, "admin@linearbits.com")
	for _, path := range revenueLedgerPaths {
		rec := httptest.NewRecorder()
		viewer.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusForbidden {
			t.Errorf("%s with billing:view = %d, want 403", path, rec.Code)
		}
		rec = httptest.NewRecorder()
		owner.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusInternalServerError {
			t.Errorf("%s for owner = %d, want 500 past the gate", path, rec.Code)
		}
	}
}

func TestRefundLedgerFilterTakesTheSearchLiterally(t *testing.T) {
	t.Parallel()
	since := time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)
	f, err := buildRefundLedgerFilter(since, "  john_doe@ ")
	if err != nil {
		t.Fatal(err)
	}
	sql := f.sql()
	if !strings.HasPrefix(sql, "r.created_at >= $1 and (") {
		t.Fatalf("where = %q", sql)
	}
	for _, col := range []string{"r.actor_email", "r.stripe_refund_id", "r.stripe_charge_id"} {
		if !strings.Contains(sql, col) {
			t.Errorf("search does not cover %s: %q", col, sql)
		}
	}
	profileSrc, err := os.ReadFile("../../identity/profile/admin_queries_ops.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(profileSrc), "func SearchProfileIDs") {
		t.Error("expected profile.SearchProfileIDs to preserve email/display_name search")
	}
	if len(f.args) != 2 || f.args[0] != since || f.args[1] != `%john\_doe@%` {
		t.Fatalf("args = %#v", f.args)
	}

	empty, err := buildRefundLedgerFilter(time.Time{}, "")
	if err != nil || empty.sql() != "true" || len(empty.args) != 0 {
		t.Fatalf("unfiltered = %q %#v %v", empty.sql(), empty.args, err)
	}
	if _, err := buildRefundLedgerFilter(time.Time{}, strings.Repeat("a", 201)); err == nil {
		t.Fatal("a 201-character search was accepted")
	}
}

func TestEventFeedFilterValidatesTheType(t *testing.T) {
	t.Parallel()
	f, err := buildEventFeedFilter("Past_Due", "")
	if err != nil {
		t.Fatal(err)
	}
	if f.sql() != "e.status = $1" || f.args[0] != "past_due" {
		t.Fatalf("type filter = %q %#v", f.sql(), f.args)
	}
	for _, typ := range []string{"", "all", "ALL"} {
		if f, err := buildEventFeedFilter(typ, ""); err != nil || f.sql() != "true" {
			t.Errorf("type %q = %q %v, want no filter", typ, f.sql(), err)
		}
	}
	for _, bad := range []string{"active' or 1=1", "past-due", strings.Repeat("a", 41)} {
		if _, err := buildEventFeedFilter(bad, ""); err == nil {
			t.Errorf("type %q was accepted", bad)
		}
	}
	f, err = buildEventFeedFilter("canceled", "ada")
	if err != nil || !strings.HasPrefix(f.sql(), "e.status = $1 and (") || f.args[1] != "%ada%" {
		t.Fatalf("combined = %q %#v %v", f.sql(), f.args, err)
	}
}

func TestLedgerQueriesRejectBadParameters(t *testing.T) {
	t.Parallel()
	if _, err := parseLedgerSince("yesterday"); err == nil {
		t.Error("since=yesterday was accepted")
	}
	if got, err := parseLedgerSince("2026-10-01"); err != nil || !got.Equal(time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("since=2026-10-01 = %v %v", got, err)
	}
	if got, err := parseSeriesDays(""); err != nil || got != 90 {
		t.Errorf("default days = %d %v", got, err)
	}
	for _, bad := range []string{"0", "1", "366", "x"} {
		if _, err := parseSeriesDays(bad); err == nil {
			t.Errorf("days=%s was accepted", bad)
		}
	}
}

// Walking back from today's count: a conversion yesterday means one fewer
// paying account the day before it, and a churn means one more.
func TestPayingSeriesWalksBackFromTodaysCount(t *testing.T) {
	t.Parallel()
	today := time.Date(2026, 10, 21, 0, 0, 0, 0, time.UTC)
	got := payingSeries(today, 4, 10, map[string]int{
		"2026-10-21": 2,  // two converted today
		"2026-10-20": -1, // one churned yesterday
		"2026-10-17": 99, // outside the window: ignored
	})
	want := []payingPoint{
		{"2026-10-18", 9},
		{"2026-10-19", 9},
		{"2026-10-20", 8},
		{"2026-10-21", 10},
	}
	if len(got) != len(want) {
		t.Fatalf("len = %d", len(got))
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("point %d = %+v, want %+v", i, got[i], want[i])
		}
	}
	// A gap in the best-effort log must not plot a negative count.
	clamped := payingSeries(today, 2, 1, map[string]int{"2026-10-21": 5})
	if clamped[0].Paying != 0 || clamped[1].Paying != 1 {
		t.Errorf("clamped = %+v", clamped)
	}
}

// The pool sets no time zone, so every day boundary in the series SQL must be
// spelled in UTC; a bare current_date or ::date follows the server's zone.
func TestPayingSeriesSQLUsesUTCDays(t *testing.T) {
	t.Parallel()
	srcBytes, err := os.ReadFile("../../commerce/billing/admin_ledgers.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(srcBytes)
	if strings.Contains(src, "current_date") {
		t.Errorf("billing/admin_ledgers.go uses current_date")
	}
	if strings.Contains(src, "created_at::date") {
		t.Errorf("billing/admin_ledgers.go buckets created_at in the session zone")
	}
	for _, want := range []string{
		"(now() at time zone 'utc')::date",
		"(e.created_at at time zone 'utc')::date",
		"::timestamp at time zone 'utc'",
		"e.status <> 'cancel_intent'",
		"interval '365 days'",
	} {
		if !strings.Contains(src, want) {
			t.Errorf("billing/admin_ledgers.go lacks %q", want)
		}
	}
}
