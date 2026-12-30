package database

import (
	"context"
	"crypto/sha256"
	"fmt"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/db"
	"github.com/LinearBits/linear-bits/shared/migrate"
)

const (
	SeedAchievementsName          = "achievements"
	SeedContentName               = "content"
	SeedEnrichmentName            = "content_enrichment"
	SeedMemoryRoomsName           = "memory_rooms"
	SeedJobtraceName              = "jobtrace_companies"
	MemoryRoomSeedSourceDigest    = "9fdf8b222f3e0765"
	MemoryRoomSpecCount           = 381
	MemoryRoomPublishedAssetCount = 497
	seedLockWaitTimeout           = 90 * time.Second
	seedLockPollInterval          = 250 * time.Millisecond
)

var requiredLearnSeedNames = []string{
	SeedAchievementsName,
	SeedContentName,
	SeedEnrichmentName,
	SeedMemoryRoomsName,
}

type SeedResult struct {
	Name     string
	Status   string
	RowCount int64
	Checksum string
}

type SeedState struct {
	Name                 string
	Status               string
	RowCount             int64
	Checksum             string
	ExpectedChecksum     string
	ChecksumCurrent      bool
	SourceDigest         string
	ExpectedSourceDigest string
	LastRunAt            time.Time
}

// SeedRowCountProbe counts rows in a seed's owning table within tx.
type SeedRowCountProbe func(ctx context.Context, tx pgx.Tx) (int64, error)

// SeedInventory holds live row counts and memory-room digest state reported by
// owning-domain probes during InspectSeeds.
type SeedInventory struct {
	AchievementsRows  int64
	ContentRows       int64
	EnrichmentRows    int64
	MemoryRoomRows    int64
	MemoryRoomAssets  int64
	MemoryRoomDigests int
	MemoryRoomDigest  string
}

// SeedProbes supplies owning-domain table-count and inventory probes so
// platform/database does not embed cross-owner SQL.
type SeedProbes struct {
	CountAchievements      SeedRowCountProbe
	CountCourses           SeedRowCountProbe
	CountPatternCards      SeedRowCountProbe
	CountMemoryRoomSpecs   SeedRowCountProbe
	CountJobtraceCompanies SeedRowCountProbe
	InspectInventory       func(ctx context.Context, pool *pgxpool.Pool) (SeedInventory, error)
}

func RequiredLearnSeedNames() []string {
	return append([]string(nil), requiredLearnSeedNames...)
}

type seedSpec struct {
	name     string
	body     []byte
	countSQL string
	countFn  SeedRowCountProbe
	emptyErr error
}

func seedChecksum(body []byte) string {
	return fmt.Sprintf("%x", sha256.Sum256(body))
}

type seedChecksumCache struct {
	once sync.Once
	sums map[string]string
}

// get hashes the embedded seeds (several MB) once per DB instance; callers
// must treat the returned map as read-only.
func (c *seedChecksumCache) get() map[string]string {
	c.once.Do(func() {
		c.sums = computeExpectedSeedChecksums()
	})
	return c.sums
}

func computeExpectedSeedChecksums() map[string]string {
	return map[string]string{
		SeedAchievementsName: seedChecksum(db.AchievementSeedSQL),
		SeedContentName:      seedChecksum(db.ContentSeedSQL),
		SeedEnrichmentName:   seedChecksum(db.EnrichmentSeedSQL),
		SeedMemoryRoomsName:  seedChecksum(db.MemoryRoomSeedSQL),
		SeedJobtraceName:     seedChecksum(db.JobtraceSeedSQL),
	}
}

// SeedRunRecorded reports whether a seed ledger row exists for name.
func (d *DB) SeedRunRecorded(ctx context.Context, name string) (bool, error) {
	var recorded bool
	err := d.pool.QueryRow(ctx,
		`select exists(select 1 from platform.seed_runs where name = $1)`, name,
	).Scan(&recorded)
	return recorded, err
}

// SeedRunRecordedTx reports whether a seed ledger row exists for name within tx.
func SeedRunRecordedTx(ctx context.Context, tx pgx.Tx, name string) (bool, error) {
	var recorded bool
	err := tx.QueryRow(ctx,
		`select exists(select 1 from platform.seed_runs where name = $1)`, name,
	).Scan(&recorded)
	return recorded, err
}

// RecordSeedRunIfAbsent inserts a seed ledger row if no entry exists for name.
func RecordSeedRunIfAbsent(ctx context.Context, tx pgx.Tx, name, checksum, status string, rowCount int) error {
	_, err := tx.Exec(ctx, `
		insert into platform.seed_runs(name, checksum, status, row_count, details)
		values ($1, $2, $3, $4, '{}'::jsonb)
		on conflict (name) do nothing`, name, checksum, status, rowCount)
	return err
}

func recordSeedRun(ctx context.Context, tx pgx.Tx, result SeedResult, details string) error {
	_, err := tx.Exec(ctx, `
insert into platform.seed_runs(name, checksum, status, row_count, details, last_run_at)
values ($1, $2, $3, $4, $5::jsonb, now())
on conflict (name) do update set
  checksum=excluded.checksum,
  status=excluded.status,
  row_count=excluded.row_count,
  details=excluded.details,
  last_run_at=excluded.last_run_at`,
		result.Name, result.Checksum, result.Status, result.RowCount, details,
	)
	return err
}

func acquireSeedLock(ctx context.Context, tx pgx.Tx, name string) error {
	lockCtx, cancel := context.WithTimeout(ctx, seedLockWaitTimeout)
	defer cancel()
	ticker := time.NewTicker(seedLockPollInterval)
	defer ticker.Stop()
	for {
		var acquired bool
		if err := tx.QueryRow(lockCtx,
			`select pg_try_advisory_xact_lock(hashtextextended($1, 0))`,
			"linear-pad-seed:"+name,
		).Scan(&acquired); err != nil {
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

func runSeed(ctx context.Context, pool *pgxpool.Pool, spec seedSpec) (SeedResult, error) {
	if len(spec.body) == 0 {
		return SeedResult{}, spec.emptyErr
	}
	result := SeedResult{Name: spec.name, Checksum: seedChecksum(spec.body)}
	tx, err := pool.Begin(ctx)
	if err != nil {
		return result, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	// Same reasoning as migrate.go: exempt this administrative transaction
	// from the pool-wide statement_timeout (db.go's applyPoolConfig), sized
	// for steady-state request-serving queries, not a bulk seed insert.
	if _, err := tx.Exec(ctx, "set local statement_timeout = 0"); err != nil {
		return result, err
	}
	if err := acquireSeedLock(ctx, tx, spec.name); err != nil {
		return result, fmt.Errorf("acquire seed lock for %s: %w", spec.name, err)
	}
	// Do not let a concurrent CMS/admin transaction hold startup forever. The
	// seed remains exempt from statement_timeout because its bulk upserts are
	// intentionally larger than request-serving queries.
	if _, err := tx.Exec(ctx, "set local lock_timeout = '15s'"); err != nil {
		return result, fmt.Errorf("configure seed lock timeout for %s: %w", spec.name, err)
	}

	var ledgerAvailable bool
	if err := tx.QueryRow(ctx, `select to_regclass('platform.seed_runs') is not null`).Scan(&ledgerAvailable); err != nil {
		return result, err
	}
	if !ledgerAvailable {
		return result, ErrSeedLedgerUnavailable
	}

	// Seeds re-apply with `on conflict do update`, so re-running an unchanged
	// seed on every boot silently reverts CMS/studio edits to the seeded values.
	// The ledger checksum says the file has not changed since it last applied,
	// which means there is nothing new to write; editing the seed (or clearing
	// its ledger row) is how an operator forces it through again.
	var applied bool
	if err := tx.QueryRow(ctx,
		`select exists(
		   select 1 from platform.seed_runs
		   where name = $1 and checksum = $2 and status = 'applied'
		 )`,
		spec.name, result.Checksum,
	).Scan(&applied); err != nil {
		return result, err
	}
	countRows := func() (int64, error) {
		switch {
		case spec.countFn != nil:
			return spec.countFn(ctx, tx)
		case spec.countSQL != "":
			var n int64
			err := tx.QueryRow(ctx, spec.countSQL).Scan(&n)
			return n, err
		default:
			return 0, nil
		}
	}
	if applied {
		count, err := countRows()
		if err != nil {
			return result, err
		}
		result.RowCount = count
		result.Status = "skipped"
		if err := tx.Commit(ctx); err != nil {
			return result, err
		}
		return result, nil
	}

	// Item rows the seed writes are source syncs, not editorial revisions; the
	// revision trigger records them as 'source-sync' so a later seed can still
	// refresh them (migration 20261215055319).
	if _, err := tx.Exec(ctx, `select set_config('linearbits.content_writer', 'source', true)`); err != nil {
		return result, err
	}
	if _, err := tx.Exec(ctx, migrate.Body(spec.body)); err != nil {
		return result, err
	}
	count, err := countRows()
	if err != nil {
		return result, err
	}
	result.RowCount = count
	result.Status = "applied"
	if err := recordSeedRun(ctx, tx, result, `{}`); err != nil {
		return result, err
	}
	if err := tx.Commit(ctx); err != nil {
		return result, err
	}
	return result, nil
}

func SeedAchievementsWithResult(ctx context.Context, pool *pgxpool.Pool, probes ...SeedProbes) (SeedResult, error) {
	p := firstSeedProbes(probes)
	return runSeed(ctx, pool, seedSpec{
		name: SeedAchievementsName, body: db.AchievementSeedSQL,
		countFn: p.CountAchievements, emptyErr: ErrEmptyAchievementSeed,
	})
}

func SeedContentWithResult(ctx context.Context, pool *pgxpool.Pool, probes ...SeedProbes) (SeedResult, error) {
	p := firstSeedProbes(probes)
	result, err := runSeed(ctx, pool, seedSpec{
		name: SeedContentName, body: db.ContentSeedSQL,
		countFn: p.CountCourses, emptyErr: ErrEmptyContentSeed,
	})
	if err != nil {
		return result, err
	}
	// Gists / glyphs / pattern cards (migration 078). Skip when the seed file
	// is empty (partial checkouts) so catalog bootstrap still succeeds.
	if len(db.EnrichmentSeedSQL) == 0 {
		return result, nil
	}
	if _, enrichErr := runSeed(ctx, pool, seedSpec{
		name: SeedEnrichmentName, body: db.EnrichmentSeedSQL,
		countFn:  p.CountPatternCards,
		emptyErr: ErrEmptyContentSeed,
	}); enrichErr != nil {
		return result, enrichErr
	}
	// Memory Room spec digest + neighbour graph (migration 189). Same posture
	// as enrichment: derived content only, skipped when the file is absent from
	// a partial checkout so catalog bootstrap still succeeds.
	if len(db.MemoryRoomSeedSQL) == 0 {
		return result, nil
	}
	if roomErr := SeedMemoryRooms(ctx, pool, p); roomErr != nil {
		return result, roomErr
	}
	return result, nil
}

// SeedMemoryRoomsWithResult applies the derived Memory Room tables. It never
// touches learn.memory_room_annotations — operator dot placements cannot be
// regenerated from anything, so no seed is allowed to overwrite them.
func SeedMemoryRoomsWithResult(ctx context.Context, pool *pgxpool.Pool, probes ...SeedProbes) (SeedResult, error) {
	p := firstSeedProbes(probes)
	return runSeed(ctx, pool, seedSpec{
		name: SeedMemoryRoomsName, body: db.MemoryRoomSeedSQL,
		countFn:  p.CountMemoryRoomSpecs,
		emptyErr: ErrEmptyContentSeed,
	})
}

func SeedMemoryRooms(ctx context.Context, pool *pgxpool.Pool, probes ...SeedProbes) error {
	_, err := SeedMemoryRoomsWithResult(ctx, pool, probes...)
	return err
}

func firstSeedProbes(probes []SeedProbes) SeedProbes {
	if len(probes) > 0 {
		return probes[0]
	}
	return SeedProbes{}
}

// SeedJobtraceCompaniesWithResult applies the curated Jobs employer catalog
// using the probe registered by repo:linear-job via shared/jobcontract. When
// no probe is registered (e.g. -tags no_jobs), the seed is skipped cleanly.
func SeedJobtraceCompaniesWithResult(ctx context.Context, pool *pgxpool.Pool, probes ...SeedProbes) (SeedResult, error) {
	p := firstSeedProbes(probes)
	if p.CountJobtraceCompanies == nil || len(db.JobtraceSeedSQL) == 0 {
		return SeedResult{
			Name:     SeedJobtraceName,
			Status:   "skipped",
			Checksum: seedChecksum(db.JobtraceSeedSQL),
		}, nil
	}
	return runSeed(ctx, pool, seedSpec{
		name: SeedJobtraceName, body: db.JobtraceSeedSQL,
		countFn: p.CountJobtraceCompanies, emptyErr: ErrEmptyJobtraceSeed,
	})
}

func SeedAchievements(ctx context.Context, pool *pgxpool.Pool, probes ...SeedProbes) error {
	_, err := SeedAchievementsWithResult(ctx, pool, probes...)
	return err
}

func SeedContent(ctx context.Context, pool *pgxpool.Pool, probes ...SeedProbes) error {
	_, err := SeedContentWithResult(ctx, pool, probes...)
	return err
}

func SeedJobtraceCompanies(ctx context.Context, pool *pgxpool.Pool, probes ...SeedProbes) error {
	_, err := SeedJobtraceCompaniesWithResult(ctx, pool, probes...)
	return err
}

func applyLiveSeedInventory(states map[string]SeedState, inventory SeedInventory) {
	for name, rowCount := range map[string]int64{
		SeedAchievementsName: inventory.AchievementsRows,
		SeedContentName:      inventory.ContentRows,
		SeedEnrichmentName:   inventory.EnrichmentRows,
	} {
		state := states[name]
		state.RowCount = rowCount
		states[name] = state
	}
	roomState := states[SeedMemoryRoomsName]
	roomState.RowCount = inventory.MemoryRoomRows
	roomState.SourceDigest = inventory.MemoryRoomDigest
	roomState.ExpectedSourceDigest = MemoryRoomSeedSourceDigest
	if inventory.MemoryRoomRows != MemoryRoomSpecCount || inventory.MemoryRoomDigests != 1 ||
		roomState.SourceDigest != roomState.ExpectedSourceDigest || inventory.MemoryRoomAssets != MemoryRoomPublishedAssetCount {
		roomState.ChecksumCurrent = false
	}
	states[SeedMemoryRoomsName] = roomState
}

// InspectSeeds reports seed ledger state using the DB instance's memoized
// embedded seed checksums and configured owning-domain inventory probe.
func (d *DB) InspectSeeds(ctx context.Context) (map[string]SeedState, error) {
	return inspectSeeds(ctx, d.pool, d.seedChecksums.get(), d.seedProbes.InspectInventory)
}

func InspectSeeds(ctx context.Context, pool *pgxpool.Pool, probes ...SeedProbes) (map[string]SeedState, error) {
	return inspectSeeds(ctx, pool, computeExpectedSeedChecksums(), firstSeedProbes(probes).InspectInventory)
}

func inspectSeeds(ctx context.Context, pool *pgxpool.Pool, expected map[string]string, inspectInventory func(context.Context, *pgxpool.Pool) (SeedInventory, error)) (map[string]SeedState, error) {
	states := make(map[string]SeedState, len(expected))
	for name, checksum := range expected {
		states[name] = SeedState{Name: name, ExpectedChecksum: checksum}
	}
	rows, err := pool.Query(ctx, `select name, checksum, status, row_count, last_run_at from platform.seed_runs`)
	if err != nil {
		return states, err
	}
	defer rows.Close()
	for rows.Next() {
		var state SeedState
		var checksum string
		if err := rows.Scan(&state.Name, &checksum, &state.Status, &state.RowCount, &state.LastRunAt); err != nil {
			return states, err
		}
		expectedChecksum, known := expected[state.Name]
		if !known {
			continue
		}
		state.Checksum = checksum
		state.ExpectedChecksum = expectedChecksum
		state.ChecksumCurrent = checksum == expectedChecksum
		states[state.Name] = state
	}
	if err := rows.Err(); err != nil {
		return states, err
	}
	// Close before running the inventory query so /readyz never pins two
	// pooled connections at once.
	rows.Close()
	if inspectInventory == nil {
		return states, nil
	}
	inventory, err := inspectInventory(ctx, pool)
	if err != nil {
		return states, err
	}
	applyLiveSeedInventory(states, inventory)
	return states, nil
}
