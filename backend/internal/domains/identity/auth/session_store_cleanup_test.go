package auth

import (
	"context"
	"database/sql"
	"errors"
	"strconv"
	"strings"
	"testing"
)

type fakeCleanupExec struct {
	batches []int64
	calls   int
	cancel  func()
}

func (f *fakeCleanupExec) ExecContext(context.Context, string, ...any) (sql.Result, error) {
	n := int64(sessionCleanupBatchSize)
	if f.calls < len(f.batches) {
		n = f.batches[f.calls]
	}
	f.calls++
	if f.cancel != nil && f.calls == 2 {
		f.cancel()
	}
	return driverResult(n), nil
}

type driverResult int64

func (r driverResult) LastInsertId() (int64, error) { return 0, errors.New("unsupported") }
func (r driverResult) RowsAffected() (int64, error) { return int64(r), nil }

func TestCleanupExpiredSessionsLoopsUntilShortBatch(t *testing.T) {
	f := &fakeCleanupExec{batches: []int64{sessionCleanupBatchSize, sessionCleanupBatchSize, 7}}
	total, err := cleanupExpiredSessions(context.Background(), f)
	if err != nil || f.calls != 3 || total != 2*sessionCleanupBatchSize+7 {
		t.Fatalf("calls=%d total=%d err=%v", f.calls, total, err)
	}
}

func TestCleanupExpiredSessionsStopsAtMaxBatches(t *testing.T) {
	f := &fakeCleanupExec{}
	if _, err := cleanupExpiredSessions(context.Background(), f); err != nil {
		t.Fatal(err)
	}
	if f.calls != sessionCleanupMaxBatches {
		t.Fatalf("calls=%d want %d", f.calls, sessionCleanupMaxBatches)
	}
}

func TestCleanupExpiredSessionsStopsOnCancel(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	f := &fakeCleanupExec{cancel: cancel}
	if _, err := cleanupExpiredSessions(ctx, f); !errors.Is(err, context.Canceled) {
		t.Fatalf("err=%v want context.Canceled", err)
	}
	if f.calls != 2 {
		t.Fatalf("calls=%d want 2", f.calls)
	}
}

func TestSessionCleanupSQLMatchesBatchSize(t *testing.T) {
	if !strings.Contains(sessionCleanupBatchSQL, "LIMIT "+strconv.Itoa(sessionCleanupBatchSize)) {
		t.Fatalf("batch SQL limit does not match sessionCleanupBatchSize:\n%s", sessionCleanupBatchSQL)
	}
}
