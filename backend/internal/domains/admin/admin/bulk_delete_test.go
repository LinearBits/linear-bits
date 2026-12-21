package admin

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

// fakeRowExec fails the delete whose SQL args contain failOn, so tests can put a
// failure in the middle of a bulk operation.
type fakeRowExec struct {
	failOn string
	calls  int
}

func (f *fakeRowExec) Exec(_ context.Context, _ string, args ...any) (pgconn.CommandTag, error) {
	f.calls++
	for _, a := range args {
		if s, ok := a.(string); ok && s == f.failOn {
			return pgconn.CommandTag{}, errors.New("violates foreign key constraint")
		}
	}
	return pgconn.NewCommandTag("DELETE 1"), nil
}

// TestBulkDeleteStopsOnFirstFailure guards the silent partial delete: swallowing
// a per-row error deleted some rows, left others, and still answered 200, so the
// operator had no way to know which half of the selection survived.
func TestBulkDeleteStopsOnFirstFailure(t *testing.T) {
	def := adminResourceByName["pages"]
	exec := &fakeRowExec{failOn: "2"}

	deleted, err := def.deleteRows(context.Background(), exec, []string{"1", "2", "3"})
	if err == nil {
		t.Fatal("bulk delete must surface the row failure, not skip the row")
	}
	if !strings.Contains(err.Error(), "2") {
		t.Errorf("error should name the failing id: %v", err)
	}
	if deleted != 1 {
		t.Errorf("deleted = %d, want the count before the failure (1)", deleted)
	}
	if exec.calls != 2 {
		t.Errorf("calls = %d, want the loop to stop at the failure (2)", exec.calls)
	}
}

func TestBulkDeleteCountsEveryRow(t *testing.T) {
	def := adminResourceByName["pages"]
	exec := &fakeRowExec{}

	deleted, err := def.deleteRows(context.Background(), exec, []string{"1", "2", "3"})
	if err != nil {
		t.Fatalf("deleteRows: %v", err)
	}
	if deleted != 3 {
		t.Errorf("deleted = %d, want 3", deleted)
	}
}

func TestBulkDeleteBatchUsesAnyAndRowScope(t *testing.T) {
	def := adminResourceByName["site_config"]
	exec := &recordingRowExec{}

	if _, err := def.deleteRowsBatch(context.Background(), exec, []string{"siteLayout", "flags"}); err != nil {
		t.Fatalf("deleteRowsBatch: %v", err)
	}
	if len(exec.sql) != 1 {
		t.Fatalf("expected 1 batched query, got %d: %v", len(exec.sql), exec.sql)
	}
	q := exec.sql[0]
	if !strings.Contains(q, "= any(") || !strings.Contains(q, def.rowScope()) {
		t.Fatalf("batched delete must use = any(...) and row scope %q, got %q", def.rowScope(), q)
	}
}
