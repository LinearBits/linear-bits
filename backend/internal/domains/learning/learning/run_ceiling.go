package learning

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// Run ceilings (migration 287).
//
// The per-member daily quota is a product rule; this is a cost rule. Every
// minted token is one privileged sandbox execution, so even an unlimited plan
// gets a hard daily line, and the whole service gets one above it. Both are
// tunable (config.RunCeiling: CODE_RUN_DAILY_PER_USER_MAX and
// CODE_RUN_DAILY_GLOBAL_MAX) and default to the plan's numbers; 0 disables a
// line.
const (
	// runCeilingReason is the machine reason in the 429 body. The client maps
	// it in lib/run/runnerTypes.ts.
	runCeilingReason = "run_ceiling"
)

// RunMintStore records one mint per call and says whether the ceilings allow
// it. The record and the check are one statement so two replicas cannot both
// admit the last run of the day. ReleaseRunMint hands back a recorded slot
// when the plan gate after the ceiling refuses the run: a 402 executes
// nothing, so it must not occupy the day's line.
type RunMintStore interface {
	RecordRunMint(ctx context.Context, profileID string, day time.Time, perUserMax, globalMax int) (RunMintVerdict, error)
	ReleaseRunMint(ctx context.Context, profileID string, day time.Time) error
}

// RunMintVerdict is the outcome of one mint attempt.
type RunMintVerdict struct {
	Allowed bool
	// Scope is "user" or "global" when refused.
	Scope string
	// UserCount and GlobalCount are the day's counts BEFORE this attempt.
	UserCount, GlobalCount int
}

type runCeilingLimits struct {
	perUser int
	global  int
}

// ConfigureRunCeiling installs the store and limits. A nil store disables the
// check (logged once at boot); production refuses to boot that way (see
// RunCeilingArmed). A limit of 0 disables only its own line.
func (h *Handler) ConfigureRunCeiling(store RunMintStore, perUserMax, globalMax int) {
	h.runMints = store
	h.runCeiling = runCeilingLimits{perUser: perUserMax, global: globalMax}
	if store == nil {
		slog.Warn("learning: run ceilings disabled (no mint store)")
		return
	}
	slog.Info("learning: run ceilings armed", "per_user", perUserMax, "global", globalMax)
}

// RunCeilingArmed reports whether minted runs are counted against a store. The
// limits may still be 0 by operator choice; a missing store is a wiring fault.
func (h *Handler) RunCeilingArmed() bool {
	return h.runMints != nil
}

func noRunMintRelease() {}

// enforceRunCeiling answers 429 when today's mint would cross a ceiling. It
// resolves the profile itself when the caller has not, and stays silent for
// guests: the gate after it answers their 401, and a guest mints nothing.
//
// An admitted attempt holds its slot until the caller knows whether a token is
// issued; release gives the slot back and must be called on every path that
// answers without one. It is never nil.
func (h *Handler) enforceRunCeiling(w http.ResponseWriter, r *http.Request, p *identitykit.Profile) (denied bool, release func()) {
	if h.runMints == nil || (h.runCeiling.perUser <= 0 && h.runCeiling.global <= 0) {
		return false, noRunMintRelease
	}
	if p == nil && h.auth != nil {
		resolved, code, _ := h.auth.ProfileFromRequest(r.Context(), r)
		if code != 0 {
			return false, noRunMintRelease
		}
		p = resolved
	}
	if p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == "" {
		return false, noRunMintRelease
	}
	now := time.Now().UTC()
	verdict, err := h.runMints.RecordRunMint(r.Context(), p.ID, now, h.runCeiling.perUser, h.runCeiling.global)
	if err != nil {
		slog.Warn("learning: run ceiling check failed", "error", err)
		w.Header().Set("Retry-After", "30")
		httputil.WriteErr(w, http.StatusServiceUnavailable, "run accounting temporarily unavailable")
		return true, noRunMintRelease
	}
	if verdict.Allowed {
		store, profileID := h.runMints, p.ID
		return false, func() {
			// The request may already be cancelled (the 402 is written); the
			// slot still has to come back.
			ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), 2*time.Second)
			defer cancel()
			if err := store.ReleaseRunMint(ctx, profileID, now); err != nil {
				slog.Warn("learning: run ceiling release failed", "error", err)
			}
		}
	}
	resetsAt := now.Truncate(24 * time.Hour).Add(24 * time.Hour)
	w.Header().Set("Retry-After", strconv.Itoa(int(time.Until(resetsAt).Seconds())+1))
	message := "This account has reached today's run ceiling."
	if verdict.Scope == "global" {
		message = "The sandbox has reached its daily run ceiling."
	}
	httputil.WriteJSON(w, http.StatusTooManyRequests, map[string]any{
		"error":     message,
		"reason":    runCeilingReason,
		"scope":     verdict.Scope,
		"resets_at": resetsAt,
	})
	return true, noRunMintRelease
}

const runMintLockNamespace = 0x52554e

const lockRunMintDayQuery = `
select pg_advisory_xact_lock($1::int, ($2::date - date '2000-01-01')::int)`

// admitRunMintQuery adds the mint only under both limits and returns the counts
// from before it. The day row is written from the account's, so both rows are
// locked in the order a release locks them.
const admitRunMintQuery = `
with counts as (
  select
    coalesce((select count from public.run_token_mints where profile_id = $1::uuid and day = $2::date), 0) as for_user,
    coalesce((select count from public.run_token_mint_days where day = $2::date), 0) as for_everyone
), user_mint as (
  insert into public.run_token_mints (profile_id, day, count)
  select $1::uuid, $2::date, 1 from counts where for_user < $3::int and for_everyone < $4::int
  on conflict (profile_id, day) do update
    set count = public.run_token_mints.count + 1, updated_at = now()
  returning day
), day_mint as (
  insert into public.run_token_mint_days (day, count)
  select day, 1 from user_mint
  on conflict (day) do update
    set count = public.run_token_mint_days.count + 1, updated_at = now()
)
select for_user, for_everyone from counts`

const releaseRunMintQuery = `
with released as (
  update public.run_token_mints
  set count = count - 1, updated_at = now()
  where profile_id = $1::uuid and day = $2::date and count > 0
  returning day
)
update public.run_token_mint_days d
set count = greatest(d.count - 1, 0), updated_at = now()
from released
where d.day = released.day`

// reconcileRunMintDayQuery lifts the day total to at least the per-profile sum.
// Instances built before run_token_mint_days existed (a rolling deploy, or a
// rollback) increment only run_token_mints, so the migration's one-time
// backfill falls behind and the global cap would undercount that day. Taking
// the greater value never lowers the total; releases that only one table saw
// leave it high, which errs toward refusing.
const reconcileRunMintDayQuery = `
insert into public.run_token_mint_days (day, count)
select $1::date, coalesce(sum(count), 0)::integer
from public.run_token_mints
where day = $1::date
on conflict (day) do update
  set count = greatest(public.run_token_mint_days.count, excluded.count), updated_at = now()
  where public.run_token_mint_days.count < excluded.count`

// runMintReconcileInterval bounds how long an older instance's mints can go
// uncounted by the global cap; the reconcile is one indexed sum per interval.
const runMintReconcileInterval = time.Minute

// PostgresRunMintStore is the production store.
type PostgresRunMintStore struct {
	db *database.DB
	// lastReconcile is the unix-nano time of this instance's last day reconcile.
	lastReconcile atomic.Int64
}

// reconcileDue claims the next reconcile slot when the interval has passed,
// returning the claimed stamp so a rollback only clears its own claim.
func (s *PostgresRunMintStore) reconcileDue(now time.Time) (int64, bool) {
	last := s.lastReconcile.Load()
	stamp := now.UnixNano()
	if last != 0 && now.Sub(time.Unix(0, last)) < runMintReconcileInterval {
		return 0, false
	}
	if !s.lastReconcile.CompareAndSwap(last, stamp) {
		return 0, false
	}
	return stamp, true
}

// NewRunMintStore wraps the shared pool.
func NewRunMintStore(db *database.DB) *PostgresRunMintStore { return &PostgresRunMintStore{db: db} }

var errRunMintStoreUnavailable = errors.New("learning: run mint store unavailable")

// RecordRunMint implements RunMintStore.
func (s *PostgresRunMintStore) RecordRunMint(ctx context.Context, profileID string, day time.Time, perUserMax, globalMax int) (RunMintVerdict, error) {
	if s == nil || s.db == nil || s.db.Pool() == nil {
		return RunMintVerdict{}, errRunMintStoreUnavailable
	}
	dayString := day.UTC().Format("2006-01-02")
	perUserMax, globalMax = unlimitedIfZero(perUserMax), unlimitedIfZero(globalMax)
	// One round trip and one transaction. The lock is a statement of its own
	// because a statement counts from the snapshot it started with: the count
	// after it starts once every mint that held the lock has committed.
	batch := &pgx.Batch{}
	batch.Queue(lockRunMintDayQuery, runMintLockNamespace, dayString)
	stamp, reconciled := s.reconcileDue(time.Now())
	if reconciled {
		batch.Queue(reconcileRunMintDayQuery, dayString)
	}
	var v RunMintVerdict
	batch.Queue(admitRunMintQuery, profileID, dayString, perUserMax, globalMax).QueryRow(func(row pgx.Row) error {
		return row.Scan(&v.UserCount, &v.GlobalCount)
	})
	if err := s.db.Pool().SendBatch(ctx, batch).Close(); err != nil {
		if reconciled {
			// The failed batch discarded the reconcile too; free the slot so the
			// next mint retries instead of waiting out the interval.
			s.lastReconcile.CompareAndSwap(stamp, 0)
		}
		return RunMintVerdict{}, err
	}
	v.Allowed = v.UserCount < perUserMax && v.GlobalCount < globalMax
	v.Scope = refusedScope(v, perUserMax, globalMax)
	return v, nil
}

// ReleaseRunMint implements RunMintStore.
func (s *PostgresRunMintStore) ReleaseRunMint(ctx context.Context, profileID string, day time.Time) error {
	if s == nil || s.db == nil || s.db.Pool() == nil {
		return errRunMintStoreUnavailable
	}
	_, err := s.db.Pool().Exec(ctx, releaseRunMintQuery, profileID, day.UTC().Format("2006-01-02"))
	return err
}

func unlimitedIfZero(n int) int {
	if n <= 0 {
		return 1 << 30
	}
	return n
}

func refusedScope(v RunMintVerdict, perUserMax, globalMax int) string {
	if v.Allowed {
		return ""
	}
	if perUserMax > 0 && v.UserCount >= perUserMax {
		return "user"
	}
	if globalMax > 0 && v.GlobalCount >= globalMax {
		return "global"
	}
	return "user"
}

// MemoryRunMintStore is the in-process store for tests and local runs.
type MemoryRunMintStore struct {
	mu     sync.Mutex
	counts map[string]int // "day|profile"
}

// NewMemoryRunMintStore returns an empty store.
func NewMemoryRunMintStore() *MemoryRunMintStore {
	return &MemoryRunMintStore{counts: map[string]int{}}
}

// RecordRunMint implements RunMintStore.
func (m *MemoryRunMintStore) RecordRunMint(_ context.Context, profileID string, day time.Time, perUserMax, globalMax int) (RunMintVerdict, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	d := day.UTC().Format("2006-01-02")
	v := RunMintVerdict{UserCount: m.counts[d+"|"+profileID]}
	for key, n := range m.counts {
		if strings.HasPrefix(key, d+"|") {
			v.GlobalCount += n
		}
	}
	v.Allowed = v.UserCount < unlimitedIfZero(perUserMax) && v.GlobalCount < unlimitedIfZero(globalMax)
	if v.Allowed {
		m.counts[d+"|"+profileID]++
	}
	v.Scope = refusedScope(v, perUserMax, globalMax)
	return v, nil
}

// ReleaseRunMint implements RunMintStore.
func (m *MemoryRunMintStore) ReleaseRunMint(_ context.Context, profileID string, day time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	key := day.UTC().Format("2006-01-02") + "|" + profileID
	if m.counts[key] > 0 {
		m.counts[key]--
	}
	return nil
}
