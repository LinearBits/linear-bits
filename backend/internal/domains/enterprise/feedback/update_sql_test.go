package feedback

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
)

// capturingQueryer records the statement updateFeedback builds. The scan always
// fails: these tests are about the SQL and its arguments, and a real row would
// need a Postgres to produce.
type capturingQueryer struct {
	sql  string
	args []any
}

type failingRow struct{}

func (failingRow) Scan(...any) error { return errors.New("no row in a unit test") }

func (c *capturingQueryer) QueryRow(_ context.Context, sql string, args ...any) pgx.Row {
	c.sql, c.args = sql, args
	return failingRow{}
}

func buildUpdate(t *testing.T, patch Patch) *capturingQueryer {
	t.Helper()
	q := &capturingQueryer{}
	_, _ = updateFeedback(context.Background(), q,
		"55555555-5555-4555-8555-555555555555", patch, "actor")
	if q.sql == "" {
		t.Fatal("no statement was built")
	}
	return q
}

func ptr(s string) *string { return &s }

// Severity only means something for a defect. The capture path enforces that in
// normalize; before this the update path did not, so an operator could set a
// severity on a report nobody had re-classified and produce a row the capture
// path could never have written.
func TestUpdateKeepsSeverityMeaningfulOnlyForBugs(t *testing.T) {
	t.Run("clears severity when re-classifying away from bug", func(t *testing.T) {
		q := buildUpdate(t, Patch{Kind: ptr("idea")})
		if !strings.Contains(q.sql, "severity = ''") {
			t.Fatalf("severity survived a re-classification: %s", q.sql)
		}
	})

	t.Run("drops a severity sent alongside a non-bug kind", func(t *testing.T) {
		q := buildUpdate(t, Patch{Kind: ptr("question"), Severity: ptr("critical")})
		for _, arg := range q.args {
			if arg == "critical" {
				t.Fatalf("stored a critical question: %s %v", q.sql, q.args)
			}
		}
	})

	t.Run("keeps a severity sent alongside a bug kind", func(t *testing.T) {
		q := buildUpdate(t, Patch{Kind: ptr("bug"), Severity: ptr("critical")})
		found := false
		for _, arg := range q.args {
			if arg == "critical" {
				found = true
			}
		}
		if !found {
			t.Fatalf("severity was dropped from a bug: %s %v", q.sql, q.args)
		}
	})

	t.Run("defers to the stored kind when the kind is not changing", func(t *testing.T) {
		q := buildUpdate(t, Patch{Severity: ptr("high")})
		// A SET expression reads the pre-update row, so the row's own kind is
		// what decides — the one case Go cannot settle without another query.
		if !strings.Contains(q.sql, "case when kind = 'bug'") {
			t.Fatalf("severity was set without consulting the stored kind: %s", q.sql)
		}
	})
}

// resolved_at is derived from the target status so no caller can violate
// product_feedback_resolved_check (migration 103).
func TestUpdateDerivesResolvedAtFromTheStatus(t *testing.T) {
	closed := buildUpdate(t, Patch{Status: ptr("resolved")})
	if !strings.Contains(closed.sql, "resolved_at = coalesce(resolved_at, now())") {
		t.Fatalf("closing a report did not stamp resolved_at: %s", closed.sql)
	}

	reopened := buildUpdate(t, Patch{Status: ptr("in_progress")})
	if !strings.Contains(reopened.sql, "resolved_at = null") {
		t.Fatalf("reopening a report did not clear resolved_at: %s", reopened.sql)
	}
}

func TestUpdateMovesAReportBetweenQueues(t *testing.T) {
	internal := true
	q := buildUpdate(t, Patch{Internal: &internal})
	if !strings.Contains(q.sql, "is_internal = $") {
		t.Fatalf("queue patch was dropped: %s", q.sql)
	}
	if q.args[len(q.args)-1] != true {
		t.Fatalf("args=%v want the queue flag last", q.args)
	}
}

// An empty assignee clears the column rather than trying to cast "" to a uuid.
func TestUpdateClearsAnAssignmentWithoutABindParameter(t *testing.T) {
	q := buildUpdate(t, Patch{AssigneeID: ptr("   ")})
	if !strings.Contains(q.sql, "assignee_profile_id = null") {
		t.Fatalf("blank assignee did not clear the column: %s", q.sql)
	}
}

// Reopening a closed ticket inside AddReply must clear resolved_at, resolved_by,
// and duplicate_of alongside status = 'in_progress' so product_feedback_resolved_check
// and product_feedback_duplicate_check do not reject the transaction.
func TestAddReplyRefreshTicketSQLClearsResolutionColumnsOnReopen(t *testing.T) {
	for _, want := range []string{
		"status = case",
		"resolved_at = case",
		"resolved_by_profile_id = case",
		"duplicate_of = case",
	} {
		if !strings.Contains(addReplyRefreshTicketSQL, want) {
			t.Fatalf("addReplyRefreshTicketSQL missing %q:\n%s", want, addReplyRefreshTicketSQL)
		}
	}
}

// crm_ops.tickets.duplicate_of is text; casting ids to uuid[] caused HTTP 500
// (SQLSTATE 42883: operator does not exist: text = uuid) on GET /api/admin/feedback.
func TestAttachDuplicateCountsSQLUsesTextArray(t *testing.T) {
	if strings.Contains(attachDuplicateCountsSQL, "::uuid[]") {
		t.Fatalf("attachDuplicateCountsSQL casts to uuid[] against text column:\n%s", attachDuplicateCountsSQL)
	}
	if !strings.Contains(attachDuplicateCountsSQL, "duplicate_of = any($1::text[])") {
		t.Fatalf("attachDuplicateCountsSQL missing text[] cast:\n%s", attachDuplicateCountsSQL)
	}
}
