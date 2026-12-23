package interview

import (
	"context"
	"log/slog"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/telemetry"
	"github.com/jackc/pgx/v5/pgtype"
)

// Idle-close policy for public.interview_sessions.
//
// A session stays `active` until someone ends it. Hosts forget, tabs die, and
// the guest token plus room code keep working — that is how the admin Sessions
// list fills with weeks-old "active" rows. Ending is reversible (reopen mints
// a fresh invite), so the rule is time since last real use, not time since
// create.
//
// "Use" is interview_sessions.updated_at (REST writes, bind/rotate, end/reopen)
// or any participant last_seen_at (join, admit, kick). Canvas CRDT writes do
// not bump either column, so the window is measured in days: long enough that
// a live interview or a weekend take-home cannot expire mid-board, short
// enough that a leftover invite is not still a live capability a month later.
const (
	defaultInterviewIdleDays     = 7
	defaultInterviewIdleInterval = time.Hour
	defaultInterviewIdleBatch    = 200
	maxInterviewIdleBatches      = 25
	interviewIdleBatchPause      = 200 * time.Millisecond
)

// IdleConfig is the deployment-tunable half of the sweep.
type IdleConfig struct {
	Window    time.Duration
	Interval  time.Duration
	BatchSize int
}

// IdleConfigFromEnv reads INTERVIEW_IDLE_DAYS,
// INTERVIEW_IDLE_SWEEP_INTERVAL_MINUTES and INTERVIEW_IDLE_SWEEP_BATCH.
// Anything missing, unparseable or out of range falls back to the default.
// The floor on the window is 1 day: ending is reversible, but
// `INTERVIEW_IDLE_DAYS=0` must not be readable as "close every live room".
func IdleConfigFromEnv() IdleConfig {
	return IdleConfig{
		Window: time.Duration(
			envInt("INTERVIEW_IDLE_DAYS", defaultInterviewIdleDays, 1, 365),
		) * 24 * time.Hour,
		Interval: time.Duration(
			envInt("INTERVIEW_IDLE_SWEEP_INTERVAL_MINUTES",
				int(defaultInterviewIdleInterval/time.Minute), 5, 10_080),
		) * time.Minute,
		BatchSize: envInt("INTERVIEW_IDLE_SWEEP_BATCH", defaultInterviewIdleBatch, 10, 5_000),
	}
}

// idleCloser is the persistence seam so batching and stop conditions are
// asserted without a live Postgres.
type idleCloser interface {
	EndSessionsIdleSince(ctx context.Context, cutoff time.Time, limit int) (int64, error)
}

// Sweeper ends abandoned interview sessions so guest links and room codes stop
// working. The board row is kept; only status/ended_at change.
type Sweeper struct {
	store idleCloser
	cfg   IdleConfig
}

func NewSweeper(db *database.DB) *Sweeper {
	return &Sweeper{store: NewRepository(db), cfg: IdleConfigFromEnv()}
}

func (s *Sweeper) Run(ctx context.Context) {
	if s == nil || s.store == nil {
		return
	}
	slog.Info("interview: idle-close sweeper started",
		"windowDays", int(s.cfg.Window/(24*time.Hour)),
		"intervalMinutes", int(s.cfg.Interval/time.Minute),
		"batch", s.cfg.BatchSize)
	runIdleSweep(ctx, s.store, s.cfg, time.Now, idleSleep)
	ticker := time.NewTicker(s.cfg.Interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			slog.Info("interview: idle-close sweeper stopped")
			return
		case <-ticker.C:
			runIdleSweep(ctx, s.store, s.cfg, time.Now, idleSleep)
		}
	}
}

// runIdleSweep ends at most maxInterviewIdleBatches*BatchSize sessions and
// returns how many it closed. It stops early on a short batch, on cancellation,
// and on any error — a failing sweep must not spin.
func runIdleSweep(
	ctx context.Context,
	store idleCloser,
	cfg IdleConfig,
	now func() time.Time,
	pause func(context.Context, time.Duration),
) int64 {
	cutoff := now().UTC().Add(-cfg.Window)
	var total int64
	for batch := 0; batch < maxInterviewIdleBatches; batch++ {
		if ctx.Err() != nil {
			return total
		}
		closed, err := store.EndSessionsIdleSince(ctx, cutoff, cfg.BatchSize)
		if err != nil {
			telemetry.Failure(ctx, "interview.idle_close", err, "closed", total)
			return total
		}
		total += closed
		if closed < int64(cfg.BatchSize) {
			break
		}
		pause(ctx, interviewIdleBatchPause)
	}
	if total > 0 {
		telemetry.Event(ctx, "interview.idle_close",
			"closed", total, "cutoff", cutoff.Format(time.RFC3339))
	}
	return total
}

func idleSleep(ctx context.Context, d time.Duration) {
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

func idleCutoff() time.Time {
	return time.Now().UTC().Add(-IdleConfigFromEnv().Window)
}

func sessionMayBeIdle(s *InterviewSession, cutoff time.Time) bool {
	return s != nil && s.Status == "active" && s.UpdatedAt.Before(cutoff)
}

// idleCloseWhere is the shared close predicate. cutoffParam is the placeholder
// for the idle cutoff — the same instant for updated_at, last_seen_at, and
// booking.ends_at. bookedParam is a uuid[] of session IDs with a confirmed
// booking whose meeting has not finished, or finished inside the window.
func idleCloseWhere(alias, cutoffParam, bookedParam string) string {
	return `
  ` + alias + `.status = 'active'
  and ` + alias + `.updated_at < ` + cutoffParam + `
  and not exists (
    select 1 from public.interview_participants p
    where p.session_id = ` + alias + `.id
      and p.admission_status = 'approved'
      and p.last_seen_at >= ` + cutoffParam + `
  )
  and not (` + alias + `.id = any(` + bookedParam + `::uuid[]))`
}

func (r *Repository) loadBookedSessionIDs(ctx context.Context, minEnd time.Time) ([]string, error) {
	if r == nil || r.bookedSessionIDs == nil {
		return []string{}, nil
	}
	ids, err := r.bookedSessionIDs(ctx, r.db.Pool(), minEnd)
	if err != nil {
		return nil, err
	}
	if ids == nil {
		return []string{}, nil
	}
	return ids, nil
}

func idleCloseActiveDocsClause(alias, activeDocsParam string) string {
	return `
  and not (('interview:' || ` + alias + `.id::text) = any(` + activeDocsParam + `::text[]))
  and (` + alias + `.room_code is null or not (` + alias + `.room_code = any(` + activeDocsParam + `::text[])))`
}

func (r *Repository) loadActiveYjsDocs(ctx context.Context, cutoff time.Time) ([]string, error) {
	if r == nil || r.activeYjsDocs == nil {
		return []string{}, nil
	}
	names, err := r.activeYjsDocs(ctx, cutoff)
	if err != nil {
		return nil, err
	}
	if names == nil {
		return []string{}, nil
	}
	return names, nil
}

// closeIfIdle ends a session that has passed the idle window. Participant
// last_seen_at can still keep it open; that check lives in SQL so a concurrent
// join wins the race. A close failure leaves the original row — the sweeper
// retries, and a guest read must not 500 because cleanup lagged.
func (r *Repository) closeIfIdle(ctx context.Context, session *InterviewSession) *InterviewSession {
	cutoff := idleCutoff()
	if !sessionMayBeIdle(session, cutoff) {
		return session
	}
	ended, err := r.endIdleSession(ctx, session.ID, cutoff)
	if err != nil {
		slog.Warn("interview: idle close failed", "session_id", session.ID, "error", err)
		return session
	}
	if ended == nil {
		return session
	}
	return ended
}

func (r *Repository) endIdleSession(ctx context.Context, id string, cutoff time.Time) (*InterviewSession, error) {
	uid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, nil
	}
	activeDocs, err := r.loadActiveYjsDocs(ctx, cutoff)
	if err != nil {
		return nil, err
	}
	bookedIDs, err := r.loadBookedSessionIDs(ctx, cutoff)
	if err != nil {
		return nil, err
	}
	row := r.db.Pool().QueryRow(ctx, `
update public.interview_sessions s
set status = 'ended', ended_at = coalesce(s.ended_at, now()), updated_at = now()
where s.id = $1
  and `+idleCloseWhere("s", "$2", "$4")+idleCloseActiveDocsClause("s", "$3")+`
returning `+interviewCols, uid, cutoff, activeDocs, bookedIDs)
	return scanInterviewSession(row)
}

// EndSessionsIdleSince ends at most `limit` active sessions unused since cutoff.
//
// The ctid subquery keeps the UPDATE off the table for long: it plans as a
// bounded scan of interview_sessions_active_updated_idx, so a known-small set
// of rows is locked rather than every active session.
func (r *Repository) EndSessionsIdleSince(
	ctx context.Context,
	cutoff time.Time,
	limit int,
) (int64, error) {
	activeDocs, err := r.loadActiveYjsDocs(ctx, cutoff)
	if err != nil {
		return 0, err
	}
	bookedIDs, err := r.loadBookedSessionIDs(ctx, cutoff)
	if err != nil {
		return 0, err
	}
	tag, err := r.db.Pool().Exec(ctx, `
update public.interview_sessions s
set status = 'ended', ended_at = coalesce(s.ended_at, now()), updated_at = now()
where s.ctid = any (array(
  select cand.ctid from public.interview_sessions cand
  where `+idleCloseWhere("cand", "$1", "$4")+idleCloseActiveDocsClause("cand", "$3")+`
  order by cand.updated_at
  limit $2
))
  and `+idleCloseWhere("s", "$1", "$4")+idleCloseActiveDocsClause("s", "$3"), cutoff, limit, activeDocs, bookedIDs)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

func scanInterviewSession(row interface{ Scan(dest ...any) error }) (*InterviewSession, error) {
	var (
		sid, title, purpose, status, guestToken, notes, recommendation string
		owner                                                          pgtype.UUID
		room                                                           pgtype.Text
		guestLinkEnabled, canvasLocked                                 bool
		brief, canvas, questions, rubric, timeline, settings           []byte
		createdAt, updatedAt, endedAt                                  pgtype.Timestamptz
	)
	err := row.Scan(
		&sid, &owner, &room, &title, &purpose, &brief, &status, &guestToken,
		&guestLinkEnabled, &canvasLocked, &canvas, &questions, &notes, &rubric,
		&recommendation, &timeline, &settings, &createdAt, &updatedAt, &endedAt,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return interviewFromSessionRow(
		sid, owner, room, title, purpose, status, guestToken,
		brief,
		guestLinkEnabled, canvasLocked, canvas, questions, rubric, timeline, settings,
		notes, recommendation, createdAt, updatedAt, endedAt,
	), nil
}
