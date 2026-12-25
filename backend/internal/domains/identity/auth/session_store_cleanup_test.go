package auth

import (
	"context"
	"database/sql"
	"errors"
	"strconv"
	"strings"
	"testing"
	"time"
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

func TestParseSessionConnConfigDefaultsAndOverrides(t *testing.T) {
	cfg, err := parseSessionConnConfig("postgres://user:pass@localhost:5432/linear_pad?sslmode=disable")
	if err != nil {
		t.Fatalf("parseSessionConnConfig: %v", err)
	}
	if cfg.ConnectTimeout != 5*time.Second {
		t.Fatalf("ConnectTimeout = %s, want 5s", cfg.ConnectTimeout)
	}
	for k, want := range map[string]string{
		"max_parallel_workers_per_gather":     "0",
		"idle_in_transaction_session_timeout": "300000",
		"idle_session_timeout":                "300000",
		"statement_timeout":                   "5000",
		"timezone":                            "UTC",
	} {
		if got := cfg.RuntimeParams[k]; got != want {
			t.Errorf("RuntimeParams[%q] = %q, want %q", k, got, want)
		}
	}

	override, err := parseSessionConnConfig("postgres://user:pass@localhost:5432/linear_pad?statement_timeout=9000&max_parallel_workers_per_gather=2&TimeZone=America/Chicago")
	if err != nil {
		t.Fatalf("parseSessionConnConfig override: %v", err)
	}
	if override.RuntimeParams["statement_timeout"] != "9000" {
		t.Errorf("statement_timeout override = %q", override.RuntimeParams["statement_timeout"])
	}
	if override.RuntimeParams["max_parallel_workers_per_gather"] != "2" {
		t.Errorf("max_parallel_workers_per_gather override = %q", override.RuntimeParams["max_parallel_workers_per_gather"])
	}
	if _, addedLower := override.RuntimeParams["timezone"]; addedLower {
		t.Errorf("unexpected lowercase timezone added alongside TimeZone")
	}
}
