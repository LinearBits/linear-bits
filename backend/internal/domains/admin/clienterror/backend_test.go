//go:build integration

package clienterror

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
)

type restartingStore struct {
	stubStore
	failures int
}

type pausedStore struct {
	stubStore
	entered chan struct{}
	release chan struct{}
}

func (s *pausedStore) Create(ctx context.Context, report Report, profileID *string, ua, ip string) error {
	if s.calls == 0 {
		close(s.entered)
		select {
		case <-s.release:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
	return s.stubStore.Create(ctx, report, profileID, ua, ip)
}

func TestBackendReporterPreservesCaptureTimeAcrossQueueDelay(t *testing.T) {
	store := &pausedStore{entered: make(chan struct{}), release: make(chan struct{})}
	reporter := NewBackendReporter(store)
	reporter.Capture(observability.ErrorEvent{Name: "error", Message: "first"})
	<-store.entered
	start := time.Now().Truncate(time.Millisecond)
	reporter.Capture(observability.ErrorEvent{Name: "error", Message: "queued"})
	end := time.Now()
	time.Sleep(3 * time.Millisecond)
	close(store.release)
	reporter.Close()
	at := store.report.OccurredAt
	if store.calls != 2 || at == nil || at.Before(start) || at.After(end) {
		t.Fatalf("capture timestamp=%v want [%v,%v], calls=%d", at, start, end, store.calls)
	}
}

func (s *restartingStore) Create(ctx context.Context, report Report, profileID *string, ua, ip string) error {
	if s.failures > 0 {
		s.failures--
		return &pgconn.PgError{Code: "57P03", Message: "database system is shutting down"}
	}
	return s.stubStore.Create(ctx, report, profileID, ua, ip)
}

func TestBackendReporterRetainsReportsDuringDatabaseRestart(t *testing.T) {
	store := &restartingStore{failures: 2}
	reporter := NewBackendReporter(store)
	for _, message := range []string{"first", "second"} {
		reporter.Capture(observability.ErrorEvent{Name: "error", Message: message})
	}
	reporter.Close()
	if store.calls != 2 || reporter.Dropped() != 0 {
		t.Fatalf("stored=%d dropped=%d", store.calls, reporter.Dropped())
	}
}

func TestBackendReporterDoesNotRetryAmbiguousOrPermanentFailure(t *testing.T) {
	for _, err := range []error{errors.New("connection lost after write"), &pgconn.PgError{Code: "23514"}} {
		store := &stubStore{err: err}
		reporter := NewBackendReporter(store)
		reporter.Capture(observability.ErrorEvent{Name: "error", Message: "failed"})
		reporter.Close()
		if store.calls != 1 || reporter.Dropped() != 1 {
			t.Fatalf("stored=%d dropped=%d", store.calls, reporter.Dropped())
		}
	}
}

func TestBackendReporterShutdownInterruptsRetry(t *testing.T) {
	store := &restartingStore{failures: 1000}
	reporter := NewBackendReporter(store)
	reporter.Capture(observability.ErrorEvent{Name: "error", Message: "failed"})
	start := time.Now()
	reporter.Close()
	if reporter.Dropped() != 1 || time.Since(start) > 4*time.Second {
		t.Fatalf("shutdown took %s, dropped=%d", time.Since(start), reporter.Dropped())
	}
}

func TestBackendReporterRetriesPoolAcquisitionIntegration(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = 1
	ctx := context.Background()
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	conn, err := pool.Acquire(ctx)
	if err != nil {
		t.Fatal(err)
	}
	reporter := NewBackendReporter(NewRepository(database.NewDB(pool)))
	message := "pool-acquire-review-" + time.Now().Format(time.RFC3339Nano)
	reporter.Capture(observability.ErrorEvent{Name: "go.error", Message: message})
	time.Sleep(1500 * time.Millisecond)
	conn.Release()
	reporter.Close()
	defer func() {
		_, _ = pool.Exec(ctx, `delete from platform.client_error_reports where message=$1`, message)
	}()
	var count int
	if err := pool.QueryRow(ctx, `select count(*) from platform.client_error_reports where message=$1`, message).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 1 || reporter.Dropped() != 0 {
		t.Fatalf("reports=%d dropped=%d", count, reporter.Dropped())
	}
}

func TestBackendReporterScrubsAndDrains(t *testing.T) {
	store := &stubStore{}
	reporter := NewBackendReporter(store)
	reporter.Capture(observability.ErrorEvent{Name: "go.error", Message: "failed user@example.com https://x.test/api?token=secret", Stack: "at worker (worker.go:42)", Tags: map[string]string{"source": "worker"}})
	reporter.Close()
	if store.calls != 1 || store.report.App != "backend" {
		t.Fatalf("missing backend report: %#v", store.report)
	}
	if strings.Contains(store.report.Message, "user@example.com") || strings.Contains(store.report.Message, "secret") {
		t.Fatalf("unscrubbed report: %#v", store.report)
	}
	reporter.Capture(observability.ErrorEvent{Name: "after close"})
	if store.calls != 1 {
		t.Fatal("capture after close was stored")
	}
}

func TestRecurringReportsReopenResolvedButKeepMuted(t *testing.T) {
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
	repo := NewRepository(database.NewDB(pool))
	report, err := normalize(ReportInput{Name: "recurrence-test", Message: "boom", App: "backend"}, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(ctx, `delete from platform.client_error_reports where fingerprint=$1`, report.Fingerprint)
	}()
	defer func() {
		_, _ = pool.Exec(ctx, `delete from platform.client_error_triage where fingerprint=$1`, report.Fingerprint)
	}()
	if err := repo.Create(ctx, report, nil, "", ""); err != nil {
		t.Fatal(err)
	}
	for _, state := range []string{"resolved", "muted"} {
		_, err := pool.Exec(ctx, `insert into platform.client_error_triage(fingerprint,status,note) values($1,$2,'fixed in release') on conflict(fingerprint) do update set status=excluded.status`, report.Fingerprint, state)
		if err != nil {
			t.Fatal(err)
		}
		if err := repo.Create(ctx, report, nil, "", ""); err != nil {
			t.Fatal(err)
		}
		var status, note string
		if err := pool.QueryRow(ctx, `select status,note from platform.client_error_triage where fingerprint=$1`, report.Fingerprint).Scan(&status, &note); err != nil {
			t.Fatal(err)
		}
		want := "open"
		if state == "muted" {
			want = "muted"
		}
		if status != want || note != "fixed in release" {
			t.Fatalf("%s recurred as %s with note %q", state, status, note)
		}
	}
}
