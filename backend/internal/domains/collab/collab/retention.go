package collab

import (
	"context"
	"log/slog"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

// Retention defaults for public.yjs_documents.
//
// Nothing but this sweep and DeleteCanvas ever removes a row. Most documents are
// freeform room codes, which by design carry no server-side record at all — the
// code *is* the share capability (see authorizeDocument) — so there is no
// referential way to tell an abandoned room from a live one, and an orphan join
// against canvases.room_code would delete every freeform room's board. Age on
// updated_at is the only signal available, and it is a sound one: Hocuspocus
// bumps updated_at on every persist, so the column measures time since the last
// edit rather than time since creation.
//
// The window is deliberately long. A room's CRDT blob is the *only* copy of a
// freeform board, and for a saved canvas it can still hold edits the REST
// snapshot never received — canvas dual persistence is a known open question.
// Ninety days of no writes at all is the conservative reading of "abandoned"
// for freeform rooms and interviews. Account-owned study boards are retained.
const (
	defaultYjsRetentionDays = 90
	defaultYjsSweepInterval = 24 * time.Hour
	defaultYjsSweepBatch    = 500
	// A pass stops after this many batches even if more rows qualify; the next
	// pass resumes. A first run against years of backlog drains over days
	// instead of holding one transaction over a bytea table.
	maxYjsBatchesPerPass = 20
	// Each DELETE takes row locks the relay's persist path contends with, and a
	// stalled persist is a room whose edits are not being saved.
	yjsBatchPause   = 500 * time.Millisecond
	yjsBatchTimeout = 30 * time.Second
)

// YjsRetentionConfig is the deployment-tunable half of the sweep.
type YjsRetentionConfig struct {
	Window    time.Duration
	Interval  time.Duration
	BatchSize int
}

// YjsRetentionConfigFromEnv reads YJS_RETENTION_DAYS,
// YJS_SWEEP_INTERVAL_MINUTES and YJS_SWEEP_BATCH. Anything missing,
// unparseable or out of range falls back to the default. The floor on the window
// is 7 days: this deletes the only copy of someone's board, so a fat-fingered
// `YJS_RETENTION_DAYS=0` must not be readable as "delete everything".
func YjsRetentionConfigFromEnv() YjsRetentionConfig {
	return YjsRetentionConfig{
		Window: time.Duration(
			envInt("YJS_RETENTION_DAYS", defaultYjsRetentionDays, 7, 3_650),
		) * 24 * time.Hour,
		Interval: time.Duration(
			envInt("YJS_SWEEP_INTERVAL_MINUTES", int(defaultYjsSweepInterval/time.Minute), 15, 10_080),
		) * time.Minute,
		BatchSize: envInt("YJS_SWEEP_BATCH", defaultYjsSweepBatch, 50, 10_000),
	}
}

// yjsPruner is the persistence seam. *YjsStore implements it; tests drive a pass
// through a fake so the batching and stop conditions are asserted without a live
// Postgres.
type yjsPruner interface {
	DeleteDocumentsIdleSince(ctx context.Context, cutoff time.Time, limit int) (int64, error)
}

// YjsStore is the Go side of the table Hocuspocus owns. The relay writes it; the
// pad API only ever reclaims from it.
type YjsStore struct {
	db            *database.DB
	protectedDocs func(ctx context.Context) ([]string, error)
	guards        RoomClaimGuards
}

func NewYjsStore(db *database.DB) *YjsStore { return &YjsStore{db: db} }

// WithRoomClaimGuards configures interview and profile doc protection filters.
func (s *YjsStore) WithRoomClaimGuards(guards RoomClaimGuards) *YjsStore {
	if s != nil {
		s.guards = guards
	}
	return s
}

// WithProtectedDocs configures a callback returning document names that must be
// spared during retention sweeps (fail-closed if the callback errors).
func (s *YjsStore) WithProtectedDocs(fn func(ctx context.Context) ([]string, error)) *YjsStore {
	if s != nil {
		s.protectedDocs = fn
	}
	return s
}

// DeleteDocumentsIdleSince removes at most `limit` documents untouched since
// cutoff.
//
// Candidates are read in pages off yjs_documents_updated_at_idx and deleted by
// name, so a known-small set of rows is locked rather than everything behind
// the cutoff. Extra protected names from
// the protectedDocs hook and saved canvases are excluded in SQL; study and
// active boards and personal rooms are asked of their owners through the room
// claim guards, and nothing is deleted without them.
// That matters more here than elsewhere because the rows are bytea and the
// writer is the relay's persist path, which must not queue behind a sweep.
func (s *YjsStore) DeleteDocumentsIdleSince(
	ctx context.Context,
	cutoff time.Time,
	limit int,
) (int64, error) {
	if limit <= 0 {
		return 0, nil
	}
	if s.guards.FilterProtectedInterviewDocs == nil || s.guards.FilterPersonalRoomCodes == nil {
		return 0, errRoomClaimGuardsUnavailable
	}
	protected := []string{}
	if s.protectedDocs != nil {
		var err error
		protected, err = s.protectedDocs(ctx)
		if err != nil {
			return 0, err
		}
		if protected == nil {
			protected = []string{}
		}
	}
	pageSize := max(limit, 50)
	var (
		totalDeleted int64
		hasCursor    bool
		cursorAt     time.Time
		cursorName   string
	)
	// No page bound: boards the owners protect are never deleted and stay oldest,
	// so a bound would end every pass inside them once there are enough. The
	// caller's context bounds the scan.
	for totalDeleted < int64(limit) {
		rows, err := s.db.Pool().Query(ctx, `
select doc.name, doc.updated_at
from public.yjs_documents doc
where doc.updated_at < $1
  and not (doc.name = any($3::text[]))
  and not exists (
    select 1 from crm_ops.collab_boards cb
    where cb.board_kind = 'canvas' and cb.room_code = doc.name
  )
  and (not $4::boolean or (doc.updated_at, doc.name) > ($5::timestamptz, $6::text))
order by doc.updated_at, doc.name
limit $2`, cutoff, pageSize, protected, hasCursor, cursorAt, cursorName)
		if err != nil {
			return totalDeleted, err
		}
		type cand struct {
			name      string
			updatedAt time.Time
		}
		cands := make([]cand, 0, pageSize)
		names := make([]string, 0, pageSize)
		for rows.Next() {
			var c cand
			if err := rows.Scan(&c.name, &c.updatedAt); err != nil {
				rows.Close()
				return totalDeleted, err
			}
			cands = append(cands, c)
			names = append(names, c.name)
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return totalDeleted, err
		}
		if len(cands) == 0 {
			break
		}
		last := cands[len(cands)-1]
		hasCursor, cursorAt, cursorName = true, last.updatedAt, last.name

		skip := map[string]bool{}
		boards, err := s.guards.FilterProtectedInterviewDocs(ctx, s.db.Pool(), InterviewDocPrefix, names)
		if err != nil {
			return totalDeleted, err
		}
		for name, keep := range boards {
			skip[name] = skip[name] || keep
		}
		personal, err := s.guards.FilterPersonalRoomCodes(ctx, s.db.Pool(), names)
		if err != nil {
			return totalDeleted, err
		}
		for name, keep := range personal {
			skip[name] = skip[name] || keep
		}

		remaining := limit - int(totalDeleted)
		toDelete := make([]string, 0, min(len(names), remaining))
		for _, n := range names {
			if skip[n] {
				continue
			}
			toDelete = append(toDelete, n)
			if len(toDelete) >= remaining {
				break
			}
		}
		if len(toDelete) > 0 {
			tag, err := s.db.Pool().Exec(ctx, `
delete from public.yjs_documents doc
where doc.name = any($1::text[])
  and doc.updated_at < $2
  and not exists (
    select 1 from crm_ops.collab_boards cb
    where cb.board_kind = 'canvas' and cb.room_code = doc.name
  )`, toDelete, cutoff)
			if err != nil {
				return totalDeleted, err
			}
			totalDeleted += tag.RowsAffected()
		}
		if len(cands) < pageSize {
			break
		}
	}
	return totalDeleted, nil
}

var _ yjsPruner = (*YjsStore)(nil)

// YjsSweeper reclaims abandoned CRDT documents.
//
// public.yjs_documents grew without bound: DeleteCanvas now takes the blob with
// the canvas, but a freeform room has no canvas row to delete, and an interview
// that ends leaves its board behind. Study boards remain linked to an account
// session and are reclaimed by account erasure instead.
type YjsSweeper struct {
	store yjsPruner
	cfg   YjsRetentionConfig
}

func NewYjsSweeper(db *database.DB) *YjsSweeper {
	return &YjsSweeper{store: NewYjsStore(db), cfg: YjsRetentionConfigFromEnv()}
}

// WithProtectedDocs spares document names returned by fn from idle sweeping.
func (s *YjsSweeper) WithProtectedDocs(fn func(ctx context.Context) ([]string, error)) *YjsSweeper {
	if s == nil {
		return nil
	}
	if store, ok := s.store.(*YjsStore); ok {
		store.WithProtectedDocs(fn)
	}
	return s
}

// WithRoomClaimGuards configures interview and profile doc protection filters.
func (s *YjsSweeper) WithRoomClaimGuards(guards RoomClaimGuards) *YjsSweeper {
	if s == nil {
		return nil
	}
	if store, ok := s.store.(*YjsStore); ok {
		store.WithRoomClaimGuards(guards)
	}
	return s
}

func (s *YjsSweeper) Run(ctx context.Context) {
	if s == nil || s.store == nil {
		return
	}
	slog.Info("collab: yjs retention sweeper started",
		"windowDays", int(s.cfg.Window/(24*time.Hour)),
		"intervalMinutes", int(s.cfg.Interval/time.Minute),
		"batch", s.cfg.BatchSize)
	runYjsSweep(ctx, s.store, s.cfg, time.Now, yjsSleep)
	ticker := time.NewTicker(s.cfg.Interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			slog.Info("collab: yjs retention sweeper stopped")
			return
		case <-ticker.C:
			runYjsSweep(ctx, s.store, s.cfg, time.Now, yjsSleep)
		}
	}
}

// runYjsSweep deletes at most maxYjsBatchesPerPass*BatchSize documents and
// returns how many it removed. It stops early on a short batch (nothing left),
// on cancellation, and on any error — a failing sweep must not spin.
func runYjsSweep(
	ctx context.Context,
	store yjsPruner,
	cfg YjsRetentionConfig,
	now func() time.Time,
	pause func(context.Context, time.Duration),
) int64 {
	cutoff := now().UTC().Add(-cfg.Window)
	var total int64
	for batch := 0; batch < maxYjsBatchesPerPass; batch++ {
		if ctx.Err() != nil {
			return total
		}
		// Bounded per batch so a stuck delete cannot stall the sweeper.
		batchCtx, cancel := context.WithTimeout(ctx, yjsBatchTimeout)
		removed, err := store.DeleteDocumentsIdleSince(batchCtx, cutoff, cfg.BatchSize)
		cancel()
		if err != nil {
			telemetry.Failure(ctx, "collab.yjs_retention", err, "removed", total)
			return total
		}
		total += removed
		if removed < int64(cfg.BatchSize) {
			break
		}
		pause(ctx, yjsBatchPause)
	}
	if total > 0 {
		telemetry.Event(ctx, "collab.yjs_retention",
			"removed", total, "cutoff", cutoff.Format(time.RFC3339))
	}
	return total
}

func yjsSleep(ctx context.Context, d time.Duration) {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
	case <-timer.C:
	}
}

func envInt(key string, fallback, minVal, maxVal int) int {
	return config.Int(key, fallback, minVal, maxVal)
}
