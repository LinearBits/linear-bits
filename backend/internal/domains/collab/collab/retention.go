package collab

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"strconv"
	"strings"
	"time"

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
}

func NewYjsStore(db *database.DB) *YjsStore { return &YjsStore{db: db} }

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
// The ctid subquery keeps the DELETE off the table for long: it plans as a
// bounded scan of yjs_documents_updated_at_idx, so a known-small set of rows is
// locked rather than everything behind the cutoff. The retained study names
// are read once per batch into a hashed set; a per-row NOT EXISTS with an OR
// could use no index and re-scanned interview_sessions for every retained
// board the walk passes. That matters more here than
// elsewhere because the rows are bytea and the writer is the relay's persist
// path, which must not queue behind a sweep.
func (s *YjsStore) DeleteDocumentsIdleSince(
	ctx context.Context,
	cutoff time.Time,
	limit int,
) (int64, error) {
	if s == nil || s.db == nil {
		return 0, errors.New("collab document storage unavailable")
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
	tag, err := s.db.Pool().Exec(ctx, `
delete from public.yjs_documents
where ctid = any (array(
  select doc.ctid from public.yjs_documents doc
  where doc.updated_at < $1
    and not (doc.name = any($4::text[]))
    and not exists (
      select 1 from public.interview_sessions session
      where (session.purpose = 'study' or session.status = 'active')
        and doc.name = $3 || session.id::text
    )
    and not exists (
      select 1 from public.interview_sessions session
      where (session.purpose = 'study' or session.status = 'active')
        and session.room_code = doc.name
    )
    and not exists (
      select 1 from crm_ops.collab_boards cb
      where cb.board_kind = 'canvas' and cb.room_code = doc.name
    )
    and not exists (
      select 1 from public.profiles p
      where p.personal_room_code = doc.name
    )
  order by doc.updated_at
  limit $2
))`,
		// A durable board's only CRDT copy is the `interview:<session id>`
		// document (the client pins that name as soon as it has a session id);
		// the room-code match only ever covered a board that never got one.
		cutoff, limit, InterviewDocPrefix, protected,
	)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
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
	if db == nil {
		return nil
	}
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

func envInt(key string, fallback, min, max int) int {
	parsed, err := strconv.Atoi(strings.TrimSpace(os.Getenv(key)))
	if err != nil || parsed < min || parsed > max {
		return fallback
	}
	return parsed
}
