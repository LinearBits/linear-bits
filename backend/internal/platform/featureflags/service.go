package featureflags

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/sync/singleflight"
)

const cacheTTL = 2 * time.Second

var (
	ErrConflict   = errors.New("feature flag changed; reload and try again")
	ErrUnknownKey = errors.New("unknown feature flag")
)

type Override struct {
	Key     Key   `json:"key"`
	Enabled bool  `json:"enabled"`
	Version int64 `json:"version"`
	// Reset marks a tombstone (`reset_to_default`, migration 261): the flag
	// resolves to its default, and the row survives only so its version keeps
	// counting up across a reset.
	Reset     bool      `json:"reset,omitempty"`
	Reason    string    `json:"reason"`
	UpdatedBy *string   `json:"updatedBy,omitempty"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type State struct {
	Definition
	Enabled   bool   `json:"enabled"`
	Effective bool   `json:"effective"`
	Source    string `json:"source"`
	Available bool   `json:"available"`
	// Overridden reports a live operator choice. Version alone cannot say so: a
	// reset keeps counting (migration 261), so a flag back on its default can
	// carry a non-zero version, and that is the version a change must quote.
	Overridden bool    `json:"overridden"`
	Version    int64   `json:"version"`
	Reason     string  `json:"reason,omitempty"`
	UpdatedBy  *string `json:"updatedBy,omitempty"`
	// `omitzero`, not `omitempty`: the latter is a no-op on a struct, so every
	// flag with no override row shipped `"0001-01-01T00:00:00Z"` and the console
	// rendered a "Changed 12/31/1" line under all of them.
	UpdatedAt time.Time `json:"updatedAt,omitzero"`
}

type Snapshot struct {
	Flags          []State `json:"flags"`
	ETag           string  `json:"etag"`
	StoreAvailable bool    `json:"storeAvailable"`
	// StoreDegraded reports that the newest override read FAILED and these are
	// the last known values rather than fresh ones. StoreAvailable deliberately
	// keeps its last-known value: buildSnapshot has already resolved every
	// fail-closed flag against it, and flipping it on a transient read error
	// would take those surfaces down while a perfectly good cached answer is in
	// hand. Operators need both signals — "what is resolving" and "is that
	// answer current".
	StoreDegraded bool `json:"storeDegraded"`

	byKey     map[Key]State
	extFlags  []State
	extByKey  map[Key]State
	public    map[string]bool
	extPublic map[string]bool
}

func (s Snapshot) State(key Key) (State, bool) {
	if state, ok := s.byKey[key]; ok {
		return state, true
	}
	state, ok := s.extByKey[key]
	return state, ok
}

func (s Snapshot) ExtensionFlags() []State {
	if len(s.extFlags) == 0 {
		return []State{}
	}
	return append([]State(nil), s.extFlags...)
}

func (s Snapshot) PublicFlags() map[string]bool {
	out := make(map[string]bool, len(s.public))
	for key, value := range s.public {
		out[key] = value
	}
	return out
}

func (s Snapshot) PublicFlagsWithExtensions() map[string]bool {
	out := make(map[string]bool, len(s.public)+len(s.extPublic))
	for key, value := range s.public {
		out[key] = value
	}
	for key, value := range s.extPublic {
		out[key] = value
	}
	return out
}

type Change struct {
	Key             Key
	Enabled         *bool
	Reset           bool
	ExpectedVersion int64
}

type queryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

type Service struct {
	pool *pgxpool.Pool
	// read is the override-table read, injected so the failure path can be
	// exercised without a live pool. Nil exactly when there is no pool.
	read func(context.Context) (map[Key]Override, error)

	mu           sync.RWMutex
	cache        *Snapshot
	cacheLoaded  time.Time
	capabilities map[Key]bool
	generation   uint64
	// reload collapses concurrent cache-miss reads. Keyed by generation so a
	// caller that observed an Invalidate never joins a read that predates it.
	reload singleflight.Group
}

func NewService(pool *pgxpool.Pool) *Service {
	service := &Service{pool: pool, capabilities: map[Key]bool{}}
	if pool != nil {
		service.read = func(ctx context.Context) (map[Key]Override, error) {
			return readOverrides(ctx, pool)
		}
	}
	return service
}

func (s *Service) SetCapability(key Key, available bool) {
	if s == nil {
		return
	}
	s.mu.Lock()
	s.capabilities[key] = available
	s.cache = nil
	s.cacheLoaded = time.Time{}
	s.generation++
	s.mu.Unlock()
}

func (s *Service) Invalidate() {
	if s == nil {
		return
	}
	s.mu.Lock()
	s.cache = nil
	s.cacheLoaded = time.Time{}
	s.generation++
	s.mu.Unlock()
}

func (s *Service) Start(ctx context.Context) {
	if s == nil || s.pool == nil {
		return
	}
	safe.Go(ctx, "featureflags.listen", s.listen)
}

func (s *Service) listen(ctx context.Context) {
	backoff := 100 * time.Millisecond
	for ctx.Err() == nil {
		conn, err := s.pool.Acquire(ctx)
		if err == nil {
			// A LISTEN session is idle outside a transaction by design, so the
			// pool-wide idle_session_timeout (database.applyPoolConfig) killed it
			// every five minutes and dropped any notification sent in the gap.
			_, err = conn.Exec(ctx, `set idle_session_timeout = 0`)
		}
		if err == nil {
			_, err = conn.Exec(ctx, `listen feature_flags_changed`)
		}
		if err == nil {
			backoff = 100 * time.Millisecond
			for ctx.Err() == nil {
				if _, err = conn.Conn().WaitForNotification(ctx); err != nil {
					break
				}
				s.Invalidate()
			}
		}
		if conn != nil {
			// Never hand the timeout-free session back to the pool.
			closeCtx, cancel := context.WithTimeout(context.Background(), time.Second)
			_ = conn.Hijack().Close(closeCtx)
			cancel()
		}
		if ctx.Err() != nil {
			return
		}
		timer := time.NewTimer(backoff)
		select {
		case <-ctx.Done():
			timer.Stop()
			return
		case <-timer.C:
		}
		if backoff < 5*time.Second {
			backoff *= 2
			if backoff > 5*time.Second {
				backoff = 5 * time.Second
			}
		}
	}
}

func (s *Service) capabilitySnapshot() map[Key]bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make(map[Key]bool, len(s.capabilities))
	for key, value := range s.capabilities {
		out[key] = value
	}
	return out
}

func cloneSnapshot(in Snapshot) Snapshot {
	out := in
	out.Flags, out.byKey = cloneStates(in.Flags)
	out.extFlags, out.extByKey = cloneStates(in.extFlags)
	out.public = in.PublicFlags()
	out.extPublic = make(map[string]bool, len(in.extPublic))
	for key, value := range in.extPublic {
		out.extPublic[key] = value
	}
	return out
}

func cloneStates(states []State) ([]State, map[Key]State) {
	cloned := make([]State, len(states))
	byKey := make(map[Key]State, len(states))
	for i, state := range states {
		state.Definition = cloneDefinition(state.Definition)
		if state.UpdatedBy != nil {
			author := *state.UpdatedBy
			state.UpdatedBy = &author
		}
		cloned[i] = state
		byKey[state.Key] = state
	}
	return cloned, byKey
}

// Snapshot returns a private copy the caller may keep or mutate.
func (s *Service) Snapshot(ctx context.Context) Snapshot {
	return cloneSnapshot(s.sharedSnapshot(ctx))
}

// sharedSnapshot is Snapshot without the defensive copy: the result may alias
// the cached snapshot, which is never mutated once published, so read-only
// callers (FeatureEnabled) skip the per-call clone.
func (s *Service) sharedSnapshot(ctx context.Context) Snapshot {
	if s == nil {
		return buildSnapshot(nil, nil, true)
	}
	for attempt := 0; ; attempt++ {
		s.mu.RLock()
		last, generation := s.cache, s.generation
		fresh := last != nil && time.Since(s.cacheLoaded) < cacheTTL
		s.mu.RUnlock()
		if fresh {
			return *last
		}
		if ctx.Err() != nil && s.read != nil {
			return s.lastKnown(last)
		}

		detached := context.WithoutCancel(ctx)
		ch := s.reload.DoChan(strconv.FormatUint(generation, 10), func() (any, error) {
			// Another flight may have published between the miss and joining this group.
			s.mu.RLock()
			current := s.cache
			fresh := s.generation == generation && current != nil && time.Since(s.cacheLoaded) < cacheTTL
			s.mu.RUnlock()
			if fresh {
				return *current, nil
			}

			var overrides map[Key]Override
			var err error
			if s.read != nil {
				readCtx, cancel := context.WithTimeout(detached, overrideReadTimeout)
				defer cancel()
				overrides, err = s.read(readCtx)
			}
			var snapshot Snapshot
			if err != nil {
				snapshot = s.lastKnown(last)
				snapshot.StoreDegraded = true
			} else {
				snapshot = buildSnapshot(overrides, s.capabilitySnapshot(), true)
			}

			s.mu.Lock()
			if s.generation == generation {
				s.cache, s.cacheLoaded = &snapshot, time.Now()
			}
			s.mu.Unlock()
			return snapshot, nil
		})
		select {
		case <-ctx.Done():
			return s.lastKnown(last)
		case result := <-ch:
			s.mu.RLock()
			current := s.generation == generation
			s.mu.RUnlock()
			snapshot := result.Val.(Snapshot)
			if current || snapshot.StoreDegraded || attempt >= 2 {
				return snapshot
			}
		}
	}
}

const overrideReadTimeout = 5 * time.Second

// lastKnown returns the values a caller gets when the newest read did not
// arrive. Only build a fresh fail-closed snapshot when there is nothing to fall
// back on: buildSnapshot digests the whole catalog, and this is the hot path
// for the duration of an outage.
func (s *Service) lastKnown(last *Snapshot) Snapshot {
	if last != nil {
		return *last
	}
	return buildSnapshot(nil, s.capabilitySnapshot(), false)
}

func (s *Service) SnapshotTx(ctx context.Context, tx pgx.Tx) (Snapshot, error) {
	overrides, err := readOverrides(ctx, tx)
	if err != nil {
		return Snapshot{}, err
	}
	return cloneSnapshot(buildSnapshot(overrides, s.capabilitySnapshot(), true)), nil
}

func (s *Service) FeatureEnabled(ctx context.Context, key Key) bool {
	state, ok := s.sharedSnapshot(ctx).State(key)
	return ok && state.Effective
}

func readOverrides(ctx context.Context, q queryer) (map[Key]Override, error) {
	rows, err := q.Query(ctx, `
select key, enabled, version, reason, updated_by::text, updated_at, reset_to_default
from public.feature_flag_overrides`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[Key]Override{}
	for rows.Next() {
		var row Override
		if err := rows.Scan(&row.Key, &row.Enabled, &row.Version, &row.Reason, &row.UpdatedBy, &row.UpdatedAt, &row.Reset); err != nil {
			return nil, err
		}
		if _, known := AnyDefinitionFor(row.Key); known {
			out[row.Key] = row
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}

func buildSnapshot(overrides map[Key]Override, capabilities map[Key]bool, storeAvailable bool) Snapshot {
	states := make([]State, 0, len(definitions))
	byKey := make(map[Key]State, len(definitions))
	public := make(map[string]bool, len(definitions))
	for _, def := range definitions {
		desired := def.DefaultEnabled
		source := "default"
		row, stored := overrides[def.Key]
		overridden := stored && !row.Reset
		if overridden {
			desired = row.Enabled
			source = "override"
		}
		available := true
		if def.Derived {
			available = capabilities[def.Key]
			if !overridden && available {
				desired = true
				source = "capability"
			}
		}
		effective := desired
		if def.Derived && !available {
			effective = false
			source = "capability"
		}
		if !storeAvailable && def.FailureMode == FailClosed {
			effective = false
			source = "store_unavailable"
		}
		for _, dependency := range def.Dependencies {
			// byKey is filled in slice order and the generator emits
			// dependencies before their dependents, so this read is complete.
			if !byKey[dependency].Effective {
				effective = false
				source = "dependency:" + string(dependency)
				break
			}
		}
		state := State{
			Definition: def, Enabled: desired, Effective: effective,
			Source: source, Available: available, Overridden: overridden,
		}
		// A tombstone reads exactly like a flag that was never overridden, except
		// for the version a change has to quote.
		if stored {
			state.Version = row.Version
		}
		if overridden {
			state.Reason = row.Reason
			state.UpdatedBy = row.UpdatedBy
			state.UpdatedAt = row.UpdatedAt
		}
		states = append(states, state)
		byKey[def.Key] = state
		public[string(def.Key)] = effective
	}
	digestInput, _ := json.Marshal(states)
	digest := sha256.Sum256(digestInput)

	extDefs := ExtensionDefinitions()
	extDefByKey := make(map[Key]Definition, len(extDefs))
	for _, def := range extDefs {
		extDefByKey[def.Key] = def
	}
	extStates := make([]State, 0, len(extDefs))
	extByKey := make(map[Key]State, len(extDefs))
	extPublic := make(map[string]bool, len(extDefs))
	// Extension flags register from init() in any order, so a dependency on
	// another extension flag is resolved on demand. An unknown dependency or a
	// cycle reads as off: an extension never opens because its prerequisite
	// could not be evaluated.
	resolving := map[Key]bool{}
	var resolveExt func(def Definition) State
	resolveExt = func(def Definition) State {
		if state, done := extByKey[def.Key]; done {
			return state
		}
		resolving[def.Key] = true
		defer delete(resolving, def.Key)
		desired := def.DefaultEnabled
		source := "default"
		row, stored := overrides[def.Key]
		overridden := stored && !row.Reset
		if overridden {
			desired = row.Enabled
			source = "override"
		}
		effective := desired
		if !storeAvailable && def.FailureMode == FailClosed {
			effective = false
			source = "store_unavailable"
		}
		for _, dependency := range def.Dependencies {
			dep, known := byKey[dependency]
			if !known {
				if extDef, isExt := extDefByKey[dependency]; isExt && !resolving[dependency] {
					dep, known = resolveExt(extDef), true
				}
			}
			if !known || !dep.Effective {
				effective = false
				source = "dependency:" + string(dependency)
				break
			}
		}
		state := State{
			Definition: def, Enabled: desired, Effective: effective,
			Source: source, Available: true, Overridden: overridden,
		}
		if stored {
			state.Version = row.Version
		}
		if overridden {
			state.Reason = row.Reason
			state.UpdatedBy = row.UpdatedBy
			state.UpdatedAt = row.UpdatedAt
		}
		extByKey[def.Key] = state
		return state
	}
	for _, def := range extDefs {
		state := resolveExt(def)
		extStates = append(extStates, state)
		extPublic[string(def.Key)] = state.Effective
	}

	return Snapshot{
		Flags: states, ETag: `"ff-` + hex.EncodeToString(digest[:12]) + `"`,
		StoreAvailable: storeAvailable, byKey: byKey, public: public,
		extFlags: extStates, extByKey: extByKey, extPublic: extPublic,
	}
}

func (s *Service) ApplyChanges(
	ctx context.Context,
	tx pgx.Tx,
	changes []Change,
	reason string,
	actorID string,
) error {
	if s == nil || tx == nil {
		return errors.New("feature flag store unavailable")
	}
	reason = strings.TrimSpace(reason)
	if len(reason) < 3 || len(reason) > 500 {
		return errors.New("reason must contain 3 to 500 characters")
	}
	ordered := append([]Change(nil), changes...)
	sort.Slice(ordered, func(i, j int) bool { return ordered[i].Key < ordered[j].Key })
	seen := map[Key]bool{}
	for _, change := range ordered {
		if _, ok := AnyDefinitionFor(change.Key); !ok {
			return fmt.Errorf("%w: %s", ErrUnknownKey, change.Key)
		}
		if seen[change.Key] {
			return fmt.Errorf("duplicate feature flag %q", change.Key)
		}
		seen[change.Key] = true
		if change.ExpectedVersion < 0 {
			return errors.New("expectedVersion must be non-negative")
		}
		if change.Reset == (change.Enabled != nil) {
			return fmt.Errorf("feature flag %q must provide enabled or reset", change.Key)
		}

		// One transaction can change several flags. Stable key ordering plus a
		// transaction-scoped advisory lock prevents both insert races and batch
		// deadlocks without a global control-plane lock.
		if _, err := tx.Exec(ctx,
			`select pg_advisory_xact_lock(hashtextextended('feature-flag:' || $1, 0))`, string(change.Key)); err != nil {
			return err
		}
		var currentVersion int64
		var tombstone bool
		err := tx.QueryRow(ctx,
			`select version, reset_to_default from public.feature_flag_overrides where key=$1 for update`, string(change.Key),
		).Scan(&currentVersion, &tombstone)
		if errors.Is(err, pgx.ErrNoRows) {
			currentVersion = 0
		} else if err != nil {
			return err
		}
		if currentVersion != change.ExpectedVersion {
			return fmt.Errorf("%w: %s", ErrConflict, change.Key)
		}
		if change.Reset {
			if currentVersion == 0 || tombstone {
				continue
			}
			// Never DELETE: a re-inserted row would restart at version 1, and a
			// console still holding the version 1 it read before this reset would
			// then pass the check above and overwrite a change it never saw.
			tag, err := tx.Exec(ctx, `
update public.feature_flag_overrides
set enabled=$5, reset_to_default=true, version=version+1, reason=$3,
    updated_by=nullif($4, '')::uuid, updated_at=now()
where key=$1 and version=$2`, string(change.Key), currentVersion, reason, actorID, tombstoneEnabled(change.Key))
			if err != nil {
				return err
			}
			if tag.RowsAffected() != 1 {
				return fmt.Errorf("%w: %s", ErrConflict, change.Key)
			}
			continue
		}
		if currentVersion == 0 {
			tag, err := tx.Exec(ctx, `
insert into public.feature_flag_overrides (key, enabled, version, reason, updated_by, updated_at)
values ($1, $2, 1, $3, nullif($4, '')::uuid, now())
on conflict (key) do nothing`, string(change.Key), *change.Enabled, reason, actorID)
			if err != nil {
				return err
			}
			if tag.RowsAffected() != 1 {
				return fmt.Errorf("%w: %s", ErrConflict, change.Key)
			}
			continue
		}
		tag, err := tx.Exec(ctx, `
update public.feature_flag_overrides
set enabled=$2, reset_to_default=false, version=version+1, reason=$3,
    updated_by=nullif($4, '')::uuid, updated_at=now()
where key=$1 and version=$5`, string(change.Key), *change.Enabled, reason, actorID, currentVersion)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return fmt.Errorf("%w: %s", ErrConflict, change.Key)
		}
	}
	return nil
}

// tombstoneEnabled is the `enabled` a reset stores. This code never reads it —
// a tombstone resolves as no override — but a binary that predates migration
// 261 does, during a rolling deploy, and must resolve the flag the same way:
// the shipped default, or `true` for a capability-derived flag, which
// buildSnapshot still forces off while the capability is missing.
func tombstoneEnabled(key Key) bool {
	def, _ := AnyDefinitionFor(key)
	return def.Derived || def.DefaultEnabled
}
