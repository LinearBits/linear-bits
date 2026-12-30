//go:build integration

package database

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/db"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/migrate"
)

type migrationQueryTracer struct {
	ledgerReads atomic.Int64
	pointReads  atomic.Int64
}

func (t *migrationQueryTracer) TraceQueryStart(
	ctx context.Context,
	_ *pgx.Conn,
	data pgx.TraceQueryStartData,
) context.Context {
	if strings.Contains(data.SQL, "from public.schema_migrations") {
		t.ledgerReads.Add(1)
	}
	if strings.Contains(data.SQL, "schema_migrations where version=$1") {
		t.pointReads.Add(1)
	}
	return ctx
}

func (*migrationQueryTracer) TraceQueryEnd(context.Context, *pgx.Conn, pgx.TraceQueryEndData) {}

func TestMigrationAndSeedLifecycle(t *testing.T) {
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

	if err := Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	firstStatus, err := InspectMigrations(ctx, pool)
	if err != nil {
		t.Fatal(err)
	}
	if !firstStatus.ChecksumTracking || len(firstStatus.Unverified) != 0 {
		t.Fatalf("first migration run left unverified checksums: %+v", firstStatus)
	}
	if err := Migrate(ctx, pool); err != nil {
		t.Fatalf("second migration run: %v", err)
	}
	status, err := InspectMigrations(ctx, pool)
	if err != nil {
		t.Fatal(err)
	}
	if status.AppliedCount != status.TotalCount || len(status.Pending) != 0 {
		t.Fatalf("migration status = %+v", status)
	}
	if !status.ChecksumTracking || len(status.Drifted) != 0 || len(status.Unverified) != 0 {
		t.Fatalf("migration checksum status = %+v", status)
	}
	if status.AppliedVersion != status.LatestVersion {
		t.Fatalf("applied %q, latest %q", status.AppliedVersion, status.LatestVersion)
	}

	if err := SeedAchievements(ctx, pool, testSeedProbes()); err != nil {
		t.Fatal(err)
	}
	if err := SeedJobtraceCompanies(ctx, pool, testSeedProbes()); err != nil {
		t.Fatal(err)
	}
	if err := SeedContent(ctx, pool, testSeedProbes()); err != nil {
		t.Fatal(err)
	}
	var coursesBefore int
	if err := pool.QueryRow(ctx, `select count(*) from learn.courses`).Scan(&coursesBefore); err != nil {
		t.Fatal(err)
	}
	if coursesBefore == 0 {
		t.Fatal("content seed inserted no courses")
	}
	// An unchanged seed must not re-execute: its `on conflict do update` clauses
	// would revert CMS/studio edits on every boot.
	secondContent, err := SeedContentWithResult(ctx, pool, testSeedProbes())
	if err != nil {
		t.Fatalf("second content seed: %v", err)
	}
	if secondContent.Status != "skipped" {
		t.Fatalf("second content seed status = %q, want skipped", secondContent.Status)
	}
	var coursesAfter int
	if err := pool.QueryRow(ctx, `select count(*) from learn.courses`).Scan(&coursesAfter); err != nil {
		t.Fatal(err)
	}
	if coursesAfter != coursesBefore {
		t.Fatalf("content seed changed course count %d -> %d", coursesBefore, coursesAfter)
	}
	seedStates, err := InspectSeeds(ctx, pool, testSeedProbes())
	if err != nil {
		t.Fatal(err)
	}
	seedNames := RequiredLearnSeedNames()
	if len(db.JobtraceSeedSQL) > 0 {
		seedNames = append(seedNames, SeedJobtraceName)
	}
	for _, name := range seedNames {
		state := seedStates[name]
		if state.RowCount == 0 || !state.ChecksumCurrent {
			t.Fatalf("seed %s state = %+v", name, state)
		}
	}
	if rooms := seedStates[SeedMemoryRoomsName]; rooms.RowCount != 381 ||
		rooms.SourceDigest != MemoryRoomSeedSourceDigest {
		t.Fatalf("memory room seed state = %+v", rooms)
	}
	freePractice, err := inspectFreePracticeContractTest(ctx, pool)
	if err != nil {
		t.Fatal(err)
	}
	if !freePractice.Current {
		t.Fatalf("free-practice contract = %+v", freePractice)
	}
	minimumRows := map[string]int{"learn.achievements": 9}
	if len(db.JobtraceSeedSQL) > 0 {
		minimumRows["jobs.jobtrace_companies"] = 40
	}
	for table, minimum := range minimumRows {
		var count int
		if err := pool.QueryRow(ctx, "select count(*) from "+table).Scan(&count); err != nil {
			t.Fatal(err)
		}
		if count < minimum {
			t.Fatalf("%s rows = %d, want at least %d", table, count, minimum)
		}
	}
}

func TestMigrateReadsAppliedLedgerOnce(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	baseline, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	if err := Migrate(ctx, baseline); err != nil {
		baseline.Close()
		t.Fatal(err)
	}
	baseline.Close()

	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	tracer := &migrationQueryTracer{}
	cfg.ConnConfig.Tracer = tracer
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	if err := Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if got := tracer.ledgerReads.Load(); got != 1 {
		t.Fatalf("schema_migrations ledger reads = %d, want one bulk read", got)
	}
	if got := tracer.pointReads.Load(); got != 0 {
		t.Fatalf("schema_migrations point reads = %d, want none", got)
	}
}

func TestMigrateHonorsCallerDeadlineWhileWaitingForLock(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	holderPool, err := pgxpool.New(context.Background(), url)
	if err != nil {
		t.Fatal(err)
	}
	defer holderPool.Close()
	holder, err := holderPool.Acquire(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	defer holder.Release()
	if _, err := holder.Exec(context.Background(), `select pg_advisory_lock($1)`, migrate.LockKey); err != nil {
		t.Fatal(err)
	}
	defer func() {
		unlockCtx, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		_, _ = holder.Exec(unlockCtx, `select pg_advisory_unlock($1)`, migrate.LockKey)
	}()

	pool, err := pgxpool.New(context.Background(), url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	started := time.Now()
	err = Migrate(ctx, pool)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("Migrate error = %v, want context deadline exceeded", err)
	}
	if elapsed := time.Since(started); elapsed > 2*time.Second {
		t.Fatalf("migration lock cancellation took %s", elapsed)
	}
}

func TestMigrateLockWaitIsIndependentOfStatementTimeout(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	holderPool, err := pgxpool.New(context.Background(), url)
	if err != nil {
		t.Fatal(err)
	}
	defer holderPool.Close()
	holder, err := holderPool.Acquire(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	defer holder.Release()
	if _, err := holder.Exec(context.Background(), `select pg_advisory_lock($1)`, migrate.LockKey); err != nil {
		t.Fatal(err)
	}
	released := make(chan error, 1)
	go func() {
		time.Sleep(200 * time.Millisecond)
		_, err := holder.Exec(context.Background(), `select pg_advisory_unlock($1)`, migrate.LockKey)
		released <- err
	}()

	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.RuntimeParams["statement_timeout"] = "100"
	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := Migrate(ctx, pool); err != nil {
		t.Fatalf("Migrate with short statement_timeout: %v", err)
	}
	if err := <-released; err != nil {
		t.Fatalf("release held migration lock: %v", err)
	}
}

// This test deliberately corrupts a recorded checksum on the shared test
// database. Go runs package test binaries concurrently, so any other package
// calling Migrate during that window would fail with ErrMigrationDrift through
// no fault of its own.
//
// The window is closed by holding Migrate's own advisory lock for its duration.
// The pool is capped at one connection and that connection is released back to
// the pool while still holding the session-level lock, so Migrate and
// InspectMigrations below reuse the same session: pg_advisory_lock is re-entrant
// per session, and Migrate's single unlock only decrements its own acquisition.
// Concurrent packages block on the lock instead of observing the drift.
func TestMigrationDriftIsRejected(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = 1
	cfg.MinConns = 0
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	conn, err := pool.Acquire(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(ctx, `select pg_advisory_lock($1)`, migrate.LockKey); err != nil {
		conn.Release()
		t.Fatalf("acquire migration lock: %v", err)
	}
	conn.Release()
	defer func() {
		unlock, err := pool.Acquire(context.Background())
		if err != nil {
			return
		}
		defer unlock.Release()
		_, _ = unlock.Exec(context.Background(), `select pg_advisory_unlock($1)`, migrate.LockKey)
	}()

	const version = "base/001_extensions_and_ledger"
	var original string
	if err := pool.QueryRow(ctx, `select checksum from public.schema_migrations where version=$1`, version).Scan(&original); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `update public.schema_migrations set checksum='drifted' where version=$1`, version); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `update public.schema_migrations set checksum=$2 where version=$1`, version, original)
	}()

	status, err := InspectMigrations(ctx, pool)
	if err != nil {
		t.Fatal(err)
	}
	if len(status.Drifted) != 1 || status.Drifted[0] != version {
		t.Fatalf("drifted migrations = %v", status.Drifted)
	}
	if err := Migrate(ctx, pool); !errors.Is(err, ErrMigrationDrift) {
		t.Fatalf("Migrate error = %v, want ErrMigrationDrift", err)
	}
}

func TestOpenRunsConfiguredLifecycle(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	t.Setenv("DATABASE_URL", url)
	t.Setenv("RUN_MIGRATIONS", "true")
	t.Setenv("RUN_CONTENT_SEED", "true")
	t.Setenv("RUN_JOBTRACE_SEED", "true")

	ctx := context.Background()
	baselinePool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer baselinePool.Close()
	if err := Migrate(ctx, baselinePool); err != nil {
		t.Fatal(err)
	}
	beforeSeeds, err := InspectSeeds(ctx, baselinePool, testSeedProbes())
	if err != nil {
		t.Fatal(err)
	}
	beforeJobtrace := beforeSeeds[SeedJobtraceName]

	dbHandle, err := Open(ctx, config.Load().Database, WithSeedProbes(testSeedProbes()))
	if err != nil {
		t.Fatal(err)
	}
	if dbHandle == nil {
		t.Fatal("Open returned nil database")
	}
	defer dbHandle.Close()
	status, err := InspectMigrations(ctx, dbHandle.Pool())
	if err != nil {
		t.Fatal(err)
	}
	if len(status.Pending) != 0 || len(status.Drifted) != 0 || len(status.Unverified) != 0 {
		t.Fatalf("migration status = %+v", status)
	}
	seeds, err := InspectSeeds(ctx, dbHandle.Pool(), testSeedProbes())
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range RequiredLearnSeedNames() {
		if state := seeds[name]; state.RowCount == 0 || !state.ChecksumCurrent {
			t.Fatalf("seed %s state = %+v", name, state)
		}
	}
	if state := seeds[SeedJobtraceName]; len(db.JobtraceSeedSQL) > 0 && (state.RowCount == 0 || !state.ChecksumCurrent) {
		t.Fatalf("jobs company seed state = %+v (before Open: %+v)", state, beforeJobtrace)
	}
	if rooms := seeds[SeedMemoryRoomsName]; rooms.RowCount != 381 ||
		rooms.SourceDigest != MemoryRoomSeedSourceDigest {
		t.Fatalf("memory room seed state = %+v", rooms)
	}
	freePractice, err := inspectFreePracticeContractTest(ctx, dbHandle.Pool())
	if err != nil {
		t.Fatal(err)
	}
	if !freePractice.Current {
		t.Fatalf("free-practice contract = %+v", freePractice)
	}
}

func inspectFreePracticeContractTest(ctx context.Context, pool *pgxpool.Pool) (FreePracticeContractStatus, error) {
	var status FreePracticeContractStatus
	if err := pool.QueryRow(ctx, `
select exists (
  select 1 from learn.plan_templates
  where id = 'free-practice'
    and is_free_set
    and published_at is not null
    and archived_at is null
)`).Scan(&status.TemplatePublished); err != nil {
		return status, fmt.Errorf("inspect free-practice template: %w", err)
	}
	if err := pool.QueryRow(ctx, fmt.Sprintf(`
select coalesce((
  select value @> jsonb_build_object(
      'enabled', true,
      'guestTasteCount', %d,
      'templateId', 'free-practice',
      'keepStarterProblems', false
    )
    and value -> 'rules' -> 'difficulties' = '["Easy"]'::jsonb
    and coalesce(jsonb_array_length(value -> 'rules' -> 'courseIds'), 0) = 0
    and coalesce(value -> 'rules' -> 'courseDifficulties', '{}'::jsonb) = '{}'::jsonb
    and coalesce((value -> 'rules' ->> 'guestPreview')::boolean, false) = true
  from platform.site_config
  where key = 'freeAccess'
), false)`, CanonicalFreePracticeGuestTasteCount)).Scan(&status.ConfigCurrent); err != nil {
		return status, fmt.Errorf("inspect free-practice config: %w", err)
	}
	if err := pool.QueryRow(ctx, `
select count(*)::int,
       count(distinct item_id)::int,
       coalesce(array_agg(item_id order by position), '{}'::text[])
from learn.plan_template_items
where template_id = 'free-practice'`).Scan(&status.ItemCount, &status.UniqueCount, &status.ItemIDs); err != nil {
		return status, fmt.Errorf("inspect free-practice items: %w", err)
	}
	if err := pool.QueryRow(ctx, `
select count(*)::int,
       coalesce(array_agg(distinct i.course_id order by i.course_id), '{}'::text[])
from learn.plan_template_items pti
join learn.items i
  on i.id = pti.item_id
 and i.kind = 'problem'
 and i.published_at is not null
 and i.archived_at is null
join learn.problems p
  on p.id = i.problem_id
 and p.archived_at is null
join learn.courses c
  on c.id = i.course_id
 and c.archived_at is null
left join learn.topics t
  on t.id = i.topic_id
where pti.template_id = 'free-practice'
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))`).Scan(&status.PublishedCount, &status.CourseIDs); err != nil {
		return status, fmt.Errorf("inspect free-practice published catalog: %w", err)
	}
	return EvaluateFreePracticeContract(status), nil
}
