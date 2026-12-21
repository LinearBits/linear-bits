// Package migrate is the one migration engine for the linear-pad database:
// Pad, Jobs and the embedded LinearBits ERP. It applies the migration tree
// (backend/db/migrations, embedded by the Pad API) in order
// and records each file by basename and checksum in public.schema_migrations.
package migrate

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io/fs"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// LockKey is the session advisory lock a migration run holds from before it
// reads the ledger until its last migration commits.
const LockKey int64 = 6_616_739_383_057_331_611

const (
	lockWaitTimeout  = 90 * time.Second
	lockPollInterval = 250 * time.Millisecond
)

// ErrDrift is returned when an applied migration's recorded checksum differs
// from its file.
var ErrDrift = errors.New("applied migration checksum does not match the embedded file")

// ErrForeignLedger is returned, before anything is applied, when
// public.schema_migrations was written by another migration tree: it records
// versions this tree does not know and none that it does, or it is not keyed
// by version at all. A database migrated by the retired pre-unification tree
// (001_arcade_schema through 471_erp_baseline and its timestamped tail) is
// the case that matters: the unified tree restructures that schema rather
// than extending it, so applying it on top would fail on the first CREATE
// TABLE and, if it did not, leave the data behind. Such a database is cut
// over to a freshly migrated one (docs/DATABASE.md, "Databases migrated by
// the retired tree"); the engine never guesses.
var ErrForeignLedger = errors.New("public.schema_migrations belongs to another migration tree")

const ensureLedgerSQL = `
create table if not exists public.schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
)`

// Action is what a Decide rule settles for a pending migration.
type Action int

const (
	// Apply runs the migration's SQL and records it.
	Apply Action = iota
	// Record records the migration without running its SQL: the database
	// already holds what it creates.
	Record
)

// Migration is one file of the tree.
type Migration struct {
	Version string
	Body    []byte
}

// Rules are what a tree needs beyond its SQL files.
type Rules struct {
	// Retired names ledger rows whose file was deleted on purpose. Inspect
	// reports them apart from unexpected rows.
	Retired map[string]struct{}
	// Lifecycle is the migration that adds schema_migrations.checksum. Rows
	// recorded before it is applied carry no checksum until it is.
	Lifecycle string
	// Prepare runs under the lock once the approval check passed, before the
	// ledger is created. It may move aside a public.schema_migrations that is
	// not keyed by version, and must leave one that is alone: the run keeps
	// the rows it read before Prepare.
	Prepare func(ctx context.Context, conn *pgxpool.Conn, r *Runner) error
	// Decide runs under the lock, after the approval check and before the
	// first migration is applied, for each pending migration it names. A
	// refusal therefore applies nothing.
	Decide map[string]func(ctx context.Context, conn *pgxpool.Conn, m Migration) (Action, error)
	// Before runs in a pending migration's transaction ahead of its SQL.
	Before map[string]func(ctx context.Context, tx pgx.Tx, m Migration) error
}

// Runner applies one migration tree: the *.sql files at the root of its FS.
type Runner struct {
	fsys      fs.FS
	rules     Rules
	checksums func() (map[string]string, error)
}

// New returns the runner for the *.sql files at the root of fsys.
func New(fsys fs.FS, rules Rules) *Runner {
	r := &Runner{fsys: fsys, rules: rules}
	// The files are immutable for the process lifetime, and /readyz plus the
	// admin dashboard inspect them on every probe.
	r.checksums = sync.OnceValues(func() (map[string]string, error) {
		versions, err := r.Versions()
		if err != nil {
			return nil, err
		}
		out := make(map[string]string, len(versions))
		for _, version := range versions {
			body, err := r.read(version)
			if err != nil {
				return nil, err
			}
			out[version] = Checksum(body)
		}
		return out, nil
	})
	return r
}

// Status is a database's ledger compared with the tree.
type Status struct {
	AppliedVersion   string
	DatabaseVersion  string
	LatestVersion    string
	AppliedCount     int
	TotalCount       int
	ChecksumTracking bool
	Pending          []string
	Drifted          []string
	Unverified       []string
	Unexpected       []string
	Retired          []string
}

// sortRank puts the 3-digit legacy migrations ahead of the 14-digit
// timestamped ones.
func sortRank(version string) int {
	prefix, _, ok := strings.Cut(version, "_")
	if ok && len(prefix) >= 14 {
		return 1
	}
	return 0
}

// CompareVersions orders migration versions the way they are applied.
func CompareVersions(a, b string) int {
	ra, rb := sortRank(a), sortRank(b)
	if ra != rb {
		if ra < rb {
			return -1
		}
		return 1
	}
	return strings.Compare(a, b)
}

// Checksum is the ledger checksum of a migration file.
func Checksum(body []byte) string {
	return fmt.Sprintf("%x", sha256.Sum256(body))
}

// Body is the SQL the runner executes for a file: the file without its
// top-level begin;/commit; lines, since each migration already runs in its
// own transaction.
func Body(body []byte) string {
	lines := strings.Split(string(body), "\n")
	out := lines[:0]
	for _, line := range lines {
		switch strings.ToLower(strings.TrimSpace(line)) {
		case "begin;", "commit;":
			continue
		default:
			out = append(out, line)
		}
	}
	return strings.Join(out, "\n")
}

// Versions lists the tree's migrations in apply order.
func (r *Runner) Versions() ([]string, error) {
	names, err := fs.Glob(r.fsys, "*.sql")
	if err != nil {
		return nil, err
	}
	versions := make([]string, len(names))
	for i, name := range names {
		versions[i] = strings.TrimSuffix(name, ".sql")
	}
	sort.Slice(versions, func(i, j int) bool { return CompareVersions(versions[i], versions[j]) < 0 })
	return versions, nil
}

// Checksums maps every version of the tree to its file's checksum.
func (r *Runner) Checksums() (map[string]string, error) {
	return r.checksums()
}

// Latest is the last migration of the tree, or "" when it cannot be read.
func (r *Runner) Latest() string {
	versions, err := r.Versions()
	if err != nil || len(versions) == 0 {
		return ""
	}
	return versions[len(versions)-1]
}

func (r *Runner) read(version string) ([]byte, error) {
	return fs.ReadFile(r.fsys, version+".sql")
}

type rowQuerier interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

func checksumColumnExists(ctx context.Context, q rowQuerier) (bool, error) {
	var exists bool
	err := q.QueryRow(ctx, `
select exists (
  select 1 from information_schema.columns
  where table_schema='public' and table_name='schema_migrations' and column_name='checksum'
)`).Scan(&exists)
	return exists, err
}

type rowsQuerier interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}

func loadApplied(ctx context.Context, db rowsQuerier, checksums bool) (map[string]string, error) {
	query := `select version, '' from public.schema_migrations`
	if checksums {
		query = `select version, coalesce(checksum, '') from public.schema_migrations`
	}
	rows, err := db.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	applied := make(map[string]string)
	for rows.Next() {
		var version, checksum string
		if err := rows.Scan(&version, &checksum); err != nil {
			return nil, err
		}
		applied[version] = checksum
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return applied, nil
}

// ledger is public.schema_migrations as a run first finds it.
type ledger struct {
	// applied maps each recorded version to its checksum ("" when the ledger
	// has no checksum column or the row predates it). Empty unless keyed.
	applied map[string]string
	// exists is whether the table is there at all.
	exists bool
	// keyed is whether it has the version column this engine keys on. A
	// table without one was written by another tool (refused, never adopted).
	keyed bool
	// checksums is whether it has the checksum column.
	checksums bool
}

// readLedger reads public.schema_migrations without changing the database.
// When the table is absent the tree is entirely pending.
func readLedger(ctx context.Context, conn *pgxpool.Conn) (ledger, error) {
	var led ledger
	if err := conn.QueryRow(ctx, `
select count(*) > 0, coalesce(bool_or(column_name = 'version'), false), coalesce(bool_or(column_name = 'checksum'), false)
from information_schema.columns
where table_schema = 'public' and table_name = 'schema_migrations'`).Scan(&led.exists, &led.keyed, &led.checksums); err != nil {
		return ledger{}, err
	}
	led.applied = map[string]string{}
	if !led.keyed {
		led.checksums = false
		return led, nil
	}
	applied, err := loadApplied(ctx, conn, led.checksums)
	if err != nil {
		return ledger{}, err
	}
	led.applied = applied
	return led, nil
}

// Foreign lists, in apply order, the recorded versions that neither the tree
// nor its retired list knows. Inspect reports them as Unexpected; Migrate
// refuses a ledger made only of them.
func Foreign(versions []string, applied map[string]string, retired map[string]struct{}) []string {
	known := make(map[string]struct{}, len(versions))
	for _, version := range versions {
		known[version] = struct{}{}
	}
	var foreign []string
	for version := range applied {
		if _, ok := known[version]; ok {
			continue
		}
		if _, ok := retired[version]; ok {
			continue
		}
		foreign = append(foreign, version)
	}
	sort.Slice(foreign, func(i, j int) bool { return CompareVersions(foreign[i], foreign[j]) < 0 })
	return foreign
}

// refuseForeignLedger returns ErrForeignLedger for a ledger this tree cannot
// continue: one without a version column, or one that records only versions
// the tree does not know. A ledger that records at least one version of the
// tree is this tree's, whatever else it holds (Inspect reports the rest), and
// an absent or empty ledger is a fresh database.
func (r *Runner) refuseForeignLedger(versions []string, led ledger) error {
	if !led.exists {
		return nil
	}
	if !led.keyed {
		return fmt.Errorf("%w: the table has no version column", ErrForeignLedger)
	}
	foreign := Foreign(versions, led.applied, r.rules.Retired)
	if len(foreign) == 0 || len(Pending(versions, led.applied)) != len(versions) {
		return nil
	}
	return fmt.Errorf("%w: it records %d migration(s) this tree does not know (%s through %s) and none of the %d it does; migrate a fresh database, or cut this one over first (docs/DATABASE.md, \"Databases migrated by the retired tree\")",
		ErrForeignLedger, len(foreign), foreign[0], foreign[len(foreign)-1], len(versions))
}

func (r *Runner) backfillChecksums(ctx context.Context, conn *pgxpool.Conn, versions []string, applied map[string]string) error {
	var missing, sums []string
	for _, version := range versions {
		if checksum, ok := applied[version]; !ok || checksum != "" {
			continue
		}
		body, err := r.read(version)
		if err != nil {
			return fmt.Errorf("read %s.sql: %w", version, err)
		}
		missing = append(missing, version)
		sums = append(sums, Checksum(body))
	}
	if len(missing) == 0 {
		return nil
	}
	if _, err := conn.Exec(ctx, `
update public.schema_migrations as migrations
set checksum=expected.checksum
from unnest($1::text[], $2::text[]) as expected(version, checksum)
where migrations.version=expected.version
  and coalesce(migrations.checksum, '')=''`, missing, sums); err != nil {
		return fmt.Errorf("backfill migration checksums: %w", err)
	}
	for i, version := range missing {
		applied[version] = sums[i]
	}
	return nil
}

func releaseLock(conn *pgxpool.Conn) {
	unlockCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, _ = conn.Exec(unlockCtx, `select pg_advisory_unlock($1)`, LockKey)
}

func acquireLock(ctx context.Context, conn *pgxpool.Conn) error {
	lockCtx, cancel := context.WithTimeout(ctx, lockWaitTimeout)
	defer cancel()
	ticker := time.NewTicker(lockPollInterval)
	defer ticker.Stop()
	for {
		var acquired bool
		if err := conn.QueryRow(lockCtx, `select pg_try_advisory_lock($1)`, LockKey).Scan(&acquired); err != nil {
			return err
		}
		if acquired {
			return nil
		}
		select {
		case <-lockCtx.Done():
			return lockCtx.Err()
		case <-ticker.C:
		}
	}
}

// Pending lists, in apply order, the versions a ledger does not record.
func Pending(versions []string, applied map[string]string) (pending []string) {
	for _, version := range versions {
		if _, ok := applied[version]; !ok {
			pending = append(pending, version)
		}
	}
	return pending
}

// Migrate applies each unrecorded migration once, in order. When the approval
// is required and does not cover every pending migration, it returns
// ErrNotApproved without changing the database.
func (r *Runner) Migrate(ctx context.Context, pool *pgxpool.Pool, approval Approval) error {
	versions, err := r.Versions()
	if err != nil {
		return err
	}
	conn, err := pool.Acquire(ctx)
	if err != nil {
		return err
	}
	defer conn.Release()

	if err := acquireLock(ctx, conn); err != nil {
		releaseLock(conn)
		return fmt.Errorf("acquire migration lock: %w", err)
	}
	defer releaseLock(conn)

	// Decided under the advisory lock and before the run writes anything (the
	// ledger, Prepare, checksum backfill): a refused release changes nothing.
	led, err := readLedger(ctx, conn)
	if err != nil {
		return fmt.Errorf("load schema_migrations: %w", err)
	}
	// Another tree's ledger is refused before the approval check, so the
	// operator reads the right reason first instead of approving migrations
	// that could never apply.
	if err := r.refuseForeignLedger(versions, led); err != nil {
		return err
	}
	applied, checksums, keyed := led.applied, led.checksums, led.keyed
	if err := approval.check(Pending(versions, applied), versions); err != nil {
		return err
	}

	if r.rules.Prepare != nil {
		if err := r.rules.Prepare(ctx, conn, r); err != nil {
			return err
		}
	}
	if !keyed {
		if _, err := conn.Exec(ctx, ensureLedgerSQL); err != nil {
			return fmt.Errorf("ensure schema_migrations: %w", err)
		}
		if checksums, err = checksumColumnExists(ctx, conn); err != nil {
			return fmt.Errorf("inspect schema_migrations: %w", err)
		}
		if applied, err = loadApplied(ctx, conn, checksums); err != nil {
			return fmt.Errorf("load schema_migrations: %w", err)
		}
		if err := approval.check(Pending(versions, applied), versions); err != nil {
			return err
		}
	}
	if checksums {
		if err := r.backfillChecksums(ctx, conn, versions, applied); err != nil {
			return err
		}
	}

	decisions, err := r.decidePending(ctx, conn, Pending(versions, applied))
	if err != nil {
		return err
	}

	for _, version := range versions {
		name := version + ".sql"
		body, err := r.read(version)
		if err != nil {
			return fmt.Errorf("read %s: %w", name, err)
		}
		checksum := Checksum(body)
		recordedChecksum, alreadyApplied := applied[version]
		if alreadyApplied {
			if checksums && recordedChecksum != "" && recordedChecksum != checksum {
				return fmt.Errorf("%w: %s recorded=%s current=%s", ErrDrift, version, recordedChecksum, checksum)
			}
			continue
		}

		withChecksum := checksums || version == r.rules.Lifecycle
		if err := r.applyMigration(ctx, conn, Migration{Version: version, Body: body}, decisions[version], checksum, withChecksum); err != nil {
			return err
		}
		applied[version] = ""
		if withChecksum {
			applied[version] = checksum
		}
		if !checksums && version == r.rules.Lifecycle {
			checksums = true
			if err := r.backfillChecksums(ctx, conn, versions, applied); err != nil {
				return err
			}
		}
	}
	return nil
}

// Inspect compares a database's ledger with the tree without changing either.
func (r *Runner) Inspect(ctx context.Context, pool *pgxpool.Pool) (Status, error) {
	versions, err := r.Versions()
	if err != nil {
		return Status{}, err
	}
	status := Status{TotalCount: len(versions)}
	if len(versions) > 0 {
		status.LatestVersion = versions[len(versions)-1]
	}
	status.ChecksumTracking, err = checksumColumnExists(ctx, pool)
	if err != nil {
		return status, err
	}

	applied, err := loadApplied(ctx, pool, status.ChecksumTracking)
	if err != nil {
		return status, err
	}

	expected, err := r.checksums()
	if err != nil {
		return status, err
	}
	for _, version := range versions {
		recorded, ok := applied[version]
		if !ok {
			status.Pending = append(status.Pending, version)
			continue
		}
		status.AppliedVersion = version
		status.AppliedCount++
		if recorded == "" {
			status.Unverified = append(status.Unverified, version)
			continue
		}
		if recorded != expected[version] {
			status.Drifted = append(status.Drifted, version)
		}
	}
	for version := range applied {
		if CompareVersions(version, status.DatabaseVersion) > 0 {
			status.DatabaseVersion = version
		}
		if _, retired := r.rules.Retired[version]; retired {
			status.Retired = append(status.Retired, version)
			continue
		}
		if _, known := expected[version]; !known {
			status.Unexpected = append(status.Unexpected, version)
		}
	}
	sort.Strings(status.Retired)
	sort.Strings(status.Unexpected)
	return status, nil
}

// RevokeLedgerWrites revokes DML privileges on public.schema_migrations from
// runtimeRole so a compromised runtime session cannot tamper with the ledger.
func RevokeLedgerWrites(ctx context.Context, ownerPool *pgxpool.Pool, runtimeRole string) error {
	runtimeRole = strings.TrimSpace(runtimeRole)
	if ownerPool == nil || runtimeRole == "" {
		return nil
	}
	roleIdent := pgx.Identifier{runtimeRole}.Sanitize()
	_, err := ownerPool.Exec(ctx,
		"DO $$ BEGIN IF to_regclass('public.schema_migrations') IS NOT NULL THEN "+
			"EXECUTE 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.schema_migrations FROM "+
			strings.ReplaceAll(roleIdent, "'", "''")+"'; END IF; END $$")
	return err
}
