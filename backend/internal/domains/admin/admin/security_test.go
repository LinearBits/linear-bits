package admin

import (
	"net/http/httptest"
	"strings"
	"testing"
)

// TestParsePaginationClampsNegativeLimit guards bug #4: ?_start past the default
// _end must not produce a negative SQL LIMIT.
func TestPaidBillingOverrideRequiresOwner(t *testing.T) {
	if !paidBillingOverride("pro", "none") {
		t.Fatal("granting Pro must require the owner")
	}
	if !paidBillingOverride("free", "active") {
		t.Fatal("granting an active status must require the owner")
	}
	if paidBillingOverride("free", "none") {
		t.Fatal("clearing to free/none is a support task, not an owner grant")
	}
}

func TestParsePaginationClampsNegativeLimit(t *testing.T) {
	r := httptest.NewRequest("GET", "/x?_start=100", nil)
	start, end := parsePagination(r)
	if start != 100 {
		t.Fatalf("start = %d, want 100", start)
	}
	if end <= start {
		t.Errorf("end %d must exceed start %d (would be a negative LIMIT)", end, start)
	}
}

// TestSortExprStableSecondaryKey guards bug #20: a non-unique sort column must
// carry the PK as a tiebreaker, but sorting by the PK itself must not duplicate.
func TestSortExprStableSecondaryKey(t *testing.T) {
	def := adminResourceByName["pages"] // default sort typically non-PK
	expr := def.sortExpr(httptest.NewRequest("GET", "/x", nil))
	if !strings.Contains(expr, quoteIdent(def.PK)) {
		t.Errorf("expected PK tiebreaker in sort expr, got %q", expr)
	}
	byPK := def.sortExpr(httptest.NewRequest("GET", "/x?_sort="+def.PK+"&_order=asc", nil))
	if strings.Count(byPK, quoteIdent(def.PK)) != 1 {
		t.Errorf("sorting by PK must not duplicate the tiebreaker: %q", byPK)
	}
}

// TestProfilesSensitiveColumnsReadOnly guards bug #1: the generic profiles
// resource must never expose role/billing columns as editable, or the support
// role could self-escalate via the raw PATCH.
func TestProfilesSensitiveColumnsReadOnly(t *testing.T) {
	def := adminResourceByName["profiles"]
	// "email" belongs on this list even though it is not a role or billing
	// column: it is the account-recovery identifier, so an editable email lets
	// the support role repoint a full admin's address and take the account over
	// via forgot-password — the same self-escalation, one indirection away.
	sensitive := []string{
		"email", "username", "is_test", "is_anonymous", "account_status", "suspended_at", "suspension_reason", "suspended_by_user_id",
	}
	for _, name := range sensitive {
		f, ok := def.field(name)
		if !ok {
			t.Errorf("profiles.%s missing", name)
			continue
		}
		if f.Editable {
			t.Errorf("profiles.%s must be read-only (self-escalation risk)", name)
		}
	}
	for _, removed := range []string{"is_admin", "admin_role", "plan_id", "subscription_status", "current_period_end"} {
		if _, ok := def.field(removed); ok {
			t.Errorf("profiles.%s should not exist on identity.users", removed)
		}
	}
}

// TestNoCreateResourcesCoverUserOwned guards bug #3: profiles and other
// user-owned tables must reject raw inserts through the generic form.
func TestNoCreateResourcesCoverUserOwned(t *testing.T) {
	for _, name := range []string{"profiles", "interview_sessions", "canvases"} {
		if !noCreateResources[name] {
			t.Errorf("%s should be in noCreateResources", name)
		}
	}
}

// TestSanitizeSVG guards bug #7: authored SVG must be stripped of script/event/
// navigation vectors before storage, while benign markup is preserved.
func TestSanitizeSVG(t *testing.T) {
	vectors := []string{
		`<svg><script>alert(1)</script><circle/></svg>`,
		`<svg><image href="x" onerror="alert(1)"/></svg>`,
		`<svg><a href="javascript:alert(1)">x</a></svg>`,
		`<svg><foreignObject><body onload="x"></body></foreignObject></svg>`,
	}
	for _, in := range vectors {
		out := strings.ToLower(sanitizeSVG(in))
		for _, bad := range []string{"<script", "onerror", "onload", "javascript:", "foreignobject"} {
			if strings.Contains(out, bad) {
				t.Errorf("sanitizeSVG left %q in %q -> %q", bad, in, out)
			}
		}
	}
	if got := sanitizeSVG(`<svg viewBox="0 0 1 1"><circle cx="1"/></svg>`); !strings.Contains(got, "circle") {
		t.Errorf("benign svg was mangled: %q", got)
	}
}

func TestStripeWebhookPayloadIsSensitive(t *testing.T) {
	def, ok := adminResourceByName["stripe_webhook_events"]
	if !ok {
		t.Fatal("stripe_webhook_events missing")
	}
	field, ok := def.field("payload")
	if !ok || !field.Sensitive {
		t.Fatal("stripe_webhook_events.payload must be masked")
	}
}

// TestSortExprRejectsHeavyColumn guards review finding #1: a heavy column is
// pruned from the list projection, so it must never become the outer sort key.
func TestSortExprRejectsHeavyColumn(t *testing.T) {
	def := adminResourceByName["problems"] // narrative is heavy
	e := def.sortExpr(httptest.NewRequest("GET", "/x?_sort=narrative", nil))
	if strings.Contains(e, "narrative") {
		t.Errorf("heavy column must not be an outer sort key: %q", e)
	}
}

// TestBuildWhereSkipsSensitiveAndCastsLike guards review findings #2 and #3.
func TestBuildWhereSkipsSensitiveAndCastsLike(t *testing.T) {
	def := adminResourceByName["calendly_event_types"]
	if f, ok := def.field("public_token"); ok && f.Sensitive {
		args := []any{}
		w := def.buildWhere(httptest.NewRequest("GET", "/x?public_token_like=x&public_token=y", nil), &args)
		if strings.Contains(w, "public_token") {
			t.Errorf("sensitive column must not be filterable/searchable: %q", w)
		}
	}
	games := adminResourceByName["games"] // sort_order is int, not sensitive
	args2 := []any{}
	w2 := games.buildWhere(httptest.NewRequest("GET", "/x?sort_order_like=5", nil), &args2)
	if !strings.Contains(w2, "cast(") || !strings.Contains(w2, "ilike") {
		t.Errorf("ilike on a non-text column must cast to text: %q", w2)
	}
}

// TestAnnotateFlags guards Wave 2 metadata inference: FK refs, heavy jsonb
// omission, and sensitive masking must be derived across the registry.
func TestAnnotateFlags(t *testing.T) {
	topics := adminResourceByName["topics"]
	if f, _ := topics.field("course_id"); f.Ref != "courses" {
		t.Errorf("course_id ref = %q, want courses", f.Ref)
	}
	profiles := adminResourceByName["profiles"]
	if f, _ := profiles.field("settings"); !f.Heavy {
		t.Error("profiles.settings should be heavy (jsonb)")
	}
	calendly := adminResourceByName["calendly_event_types"]
	if f, ok := calendly.field("public_token"); !ok || !f.Sensitive {
		t.Error("public_token should be sensitive")
	}
}

// TestAppendOnlyTablesStayOutOfGlobalSearch guards the command palette's cost.
// handleGlobalSearch runs one `ilike '%q%'` per searchable resource per
// keystroke; the leading wildcard and the cast() wrapper mean no index can
// serve it, so every included table is a sequential scan. Bounded catalog
// tables are fine; append-only tables that grow per attempt/event are not, and
// their searchable columns are ids or low-cardinality enums that nobody would
// substring-match anyway. They remain searchable via the paginated list view.
func TestAppendOnlyTablesStayOutOfGlobalSearch(t *testing.T) {
	for _, name := range []string{
		"problem_attempts", "study_events", "stripe_webhook_events",
		"matches", "interview_participants",
	} {
		def, ok := adminResourceByName[name]
		if !ok {
			t.Errorf("%s missing from the registry", name)
			continue
		}
		if !def.NoGlobalSearch {
			t.Errorf("%s must set NoGlobalSearch (append-only table, unindexable scan)", name)
		}
	}
	// The palette is worthless if the tables people actually search drop out.
	for _, name := range []string{"profiles", "problems", "courses", "topics"} {
		if adminResourceByName[name].NoGlobalSearch {
			t.Errorf("%s must stay in global search", name)
		}
	}
}
