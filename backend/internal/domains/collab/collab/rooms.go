package collab

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/realtime/hub"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// Room records who owns a freeform collaboration board and whether the owner
// has locked or closed it. A legacy board or game without a record uses the
// room code as its capability.
type Room struct {
	Owner  string
	Locked bool
	Closed bool
}

// RoomStore persists freeform board rooms. Optional: without one, every
// freeform document is an unrecorded room.
type RoomStore interface {
	// Admission returns code's record (nil when it has none) and whether
	// profileID was removed from it. With claim set, a code that has neither a
	// record nor a document yet — a board opened for the first time, by its
	// creator — is recorded as profileID's.
	Admission(ctx context.Context, code, profileID string, claim bool) (*Room, bool, error)
	// Ban records that the owner removed profileID from code's room. The owner
	// cannot be banned, and a code without a record keeps none.
	Ban(ctx context.Context, code, profileID string) error
	// UpdateLocked records the lock code's owner published.
	UpdateLocked(ctx context.Context, code, owner string, locked bool) error
	// UpdateClosed closes or reopens code's room; found is false unless owner owns it.
	UpdateClosed(ctx context.Context, code, owner string, closed bool) (found bool, err error)
}

// ErrRemoved means the room's owner removed this member. It is a 403 the
// client reads as terminal, like an interview kick.
var ErrRemoved = errors.New("removed from the room")

// Hub refusals for a join the room record refuses (see RoomAdmission).
const (
	RefusalRemoved = "kicked"
	RefusalClosed  = "room-closed"
)

// RoomCloser is the realtime hub's eject-everyone-else, used when an owner
// closes a board. Optional, like RoomAccessLookup.
type RoomCloser interface {
	EjectOthers(code, keep string) int
}

// WithRoomStore wires the room records. Optional; see RoomStore.
func WithRoomStore(store RoomStore) HandlerOption {
	return func(h *Handler) { h.store = store }
}

// WithRoomCloser wires the hub so closing a board empties its live room.
func WithRoomCloser(closer RoomCloser) HandlerOption {
	return func(h *Handler) { h.closer = closer }
}

// roomRecord returns the freeform document's room record, refusing a member the
// owner removed and anyone but the owner while the room is closed. A closed
// room reads as not found, like an ended interview.
func (h *Handler) roomRecord(ctx context.Context, doc, profileID string) (*Room, error) {
	if h.store == nil {
		return nil, nil
	}
	room, banned, err := h.store.Admission(ctx, doc, profileID, false)
	if err != nil {
		return nil, err
	}
	if room == nil {
		return nil, nil
	}
	if room.Owner == profileID {
		return room, nil
	}
	if banned {
		return nil, ErrRemoved
	}
	if room.Closed {
		return nil, ErrDocumentNotFound
	}
	return room, nil
}

// RoomAdmission is the /ws join check for a room that is not an interview's:
// the owner the hub must keep the host seat for ("" when the code has no
// record), or the hub refusal for a member the owner removed or a closed
// room. claim records a brand-new board as profileID's (see RoomStore).
func (h *Handler) RoomAdmission(ctx context.Context, code, profileID string, claim bool) (owner, refusal string, err error) {
	owner, refusal, _, _, err = h.RoomAdmissionInfo(ctx, code, profileID, claim)
	return owner, refusal, err
}

// RoomAdmissionInfo returns the same admission verdict as RoomAdmission plus
// whether the code belongs to a claimed board (membersOnly) and its stored lock
// state so a reopened hub room enforces both before a host publishes.
func (h *Handler) RoomAdmissionInfo(ctx context.Context, code, profileID string, claim bool) (owner, refusal string, membersOnly, locked bool, err error) {
	if h == nil || h.store == nil || code == "" {
		return "", "", false, false, nil
	}
	// A code too short to be a freeform document (validDocumentName) never
	// syncs a board, so it is never recorded as one.
	claim = claim && profileID != "" && validDocumentName(code)
	room, banned, err := h.store.Admission(ctx, code, profileID, claim)
	if err != nil || room == nil {
		return "", "", false, false, err
	}
	if room.Owner != profileID {
		if banned {
			return room.Owner, RefusalRemoved, true, room.Locked, nil
		}
		if room.Closed {
			return room.Owner, RefusalClosed, true, room.Locked, nil
		}
	}
	return room.Owner, "", true, room.Locked, nil
}

// roomEventTimeout bounds a hub event's write: they run off the hub's
// goroutines, so a slow database delays the record, never a room.
const roomEventTimeout = 5 * time.Second

// RoomKicked records a host's removal of pid from code's room so it outlives
// the room, and has the relay re-check pid's document connections now. The
// hub calls it (Hub.OnKick); it does not block.
func (h *Handler) RoomKicked(code, pid string) {
	if h == nil || h.store == nil {
		return
	}
	if _, err := uuid.Parse(pid); err != nil {
		return // a guest's reconnect token: no account to keep out
	}
	h.closeMu.Lock()
	if h.closed {
		h.closeMu.Unlock()
		return
	}
	safe.GoWG(context.Background(), &h.revokeWG, "collab.room_kicked", func(context.Context) {
		ctx, cancel := context.WithTimeout(context.Background(), roomEventTimeout)
		defer cancel()
		if err := h.store.Ban(ctx, code, pid); err != nil {
			slog.Warn("collab: recording a room removal failed", "error", err)
			return
		}
		h.RevokeDocument(code)
	})
	h.closeMu.Unlock()
}

// RoomPolicyChanged records the lock code's host published, when the host is
// the room's owner, so a locked board stays locked after its room empties, and
// has the relay re-check the board's connections, so a lock, an unlock or a
// change to whether guests may move panels reaches them now rather than on
// its next sweep. The hub calls it (Hub.OnBoardPolicy); it does not block.
func (h *Handler) RoomPolicyChanged(code, host string, locked bool) {
	if h == nil {
		return
	}
	if _, err := uuid.Parse(host); err != nil || h.store == nil {
		h.RevokeDocument(code)
		return
	}
	// One writer per room, storing the latest change: with a goroutine per
	// change, a lock write the database held up could land after the unlock
	// that followed it.
	// Hold closeMu across lockWrites.want and GoWG (matching RevokeDocument) so
	// Close() cannot finish waiting between recording the write and spawning it.
	h.closeMu.Lock()
	defer h.closeMu.Unlock()
	if h.closed {
		return
	}
	if !h.lockWrites.want(code, roomLock{host: host, locked: locked}) {
		return
	}
	safe.GoWG(context.Background(), &h.revokeWG, "collab.room_policy_changed", func(context.Context) {
		for {
			change := h.lockWrites.take(code)
			ctx, cancel := context.WithTimeout(context.Background(), roomEventTimeout)
			if err := h.store.UpdateLocked(ctx, code, change.host, change.locked); err != nil {
				slog.Warn("collab: recording a board lock failed", "error", err)
			}
			cancel()
			h.RevokeDocument(code)
			if h.lockWrites.done(code) {
				return
			}
		}
	})
}

// roomLock is a lock a room's host published.
type roomLock struct {
	host   string
	locked bool
}

// latestPerKey runs at most one worker per key and hands it the latest value
// asked for; a request that arrives while the worker runs becomes one more
// pass with the newest value.
type latestPerKey[T any] struct {
	mu    sync.Mutex
	slots map[string]*latestSlot[T]
}

type latestSlot[T any] struct {
	value T
	dirty bool
}

// want records value and reports whether the caller must start key's worker.
func (q *latestPerKey[T]) want(key string, value T) bool {
	q.mu.Lock()
	defer q.mu.Unlock()
	if q.slots == nil {
		q.slots = make(map[string]*latestSlot[T])
	}
	slot, running := q.slots[key]
	if !running {
		slot = &latestSlot[T]{}
		q.slots[key] = slot
	}
	slot.value, slot.dirty = value, true
	return !running
}

// take returns the value for the pass about to run.
func (q *latestPerKey[T]) take(key string) T {
	q.mu.Lock()
	defer q.mu.Unlock()
	slot := q.slots[key]
	slot.dirty = false
	return slot.value
}

// done ends key's worker unless another pass was asked for meanwhile.
func (q *latestPerKey[T]) done(key string) bool {
	q.mu.Lock()
	defer q.mu.Unlock()
	if q.slots[key].dirty {
		return false
	}
	delete(q.slots, key)
	return true
}

// handleCloseRoom lets a board's owner close it to everyone else (POST
// /api/collab/rooms/{code}/close) or open it again (/reopen). A leaked code
// used to be a write capability forever: closing refuses every other member's
// join, token and live relay connection until the owner reopens it.
func (h *Handler) handleCloseRoom(closed bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if h.auth == nil || h.store == nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "rooms unavailable")
			return
		}
		p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
		if code != 0 {
			httputil.WriteErr(w, code, msg)
			return
		}
		if p == nil || p.IsAnonymous {
			httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
			return
		}
		raw := strings.TrimSpace(r.PathValue("code"))
		canon := hub.NormalizeRoomCode(raw)
		if !validDocumentName(raw) && !validDocumentName(canon) {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		room := raw
		var (
			found bool
			err   error
		)
		if validDocumentName(raw) {
			found, err = h.store.UpdateClosed(r.Context(), raw, p.ID, closed)
			if err != nil {
				httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
				return
			}
		}
		if !found && validDocumentName(canon) && canon != raw {
			found, err = h.store.UpdateClosed(r.Context(), canon, p.ID, closed)
			if err != nil {
				httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
				return
			}
			if found {
				room = canon
			}
		}
		if !found {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		if closed {
			if h.closer != nil {
				h.closer.EjectOthers(room, p.ID)
			}
			h.RevokeDocument(room)
		}
		httputil.WriteJSON(w, http.StatusOK, roomClosedResponse{Closed: closed})
	}
}

type roomClosedResponse struct {
	Closed bool `json:"closed"`
}

// --- relay revocation --------------------------------------------------------

// relayRevokeTimeout bounds the call; the relay's own sweep is the fallback.
const relayRevokeTimeout = 3 * time.Second

// WithRelayRevokeURL tells the handler where the embedded relay's revoke
// endpoint is (it moves when the child restarts). HOCUSPOCUS_REVOKE_URL, for a
// standalone relay, takes precedence.
func WithRelayRevokeURL(url func() string) HandlerOption {
	return func(h *Handler) { h.revokeURL = url }
}

func (h *Handler) relayRevokeURL() string {
	if url := config.LoadCollab().RevokeURL; url != "" {
		return url
	}
	if h.revokeURL != nil {
		return h.revokeURL()
	}
	return ""
}

// Handler.stopCh returns a channel closed once Close begins so queued
// revocations abort promptly instead of sleeping past shutdown.
func (h *Handler) stopCh() <-chan struct{} {
	if h == nil {
		return nil
	}
	return h.closedCh
}

// Close stops queued relay revocation sleeps and waits up to ctx for in-flight
// HTTP revocation requests to drain cleanly. Safe to call multiple times or on
// nil.
func (h *Handler) Close(ctx context.Context) {
	if h == nil {
		return
	}
	h.closeMu.Lock()
	if !h.closed {
		h.closed = true
		if h.closedCh != nil {
			close(h.closedCh)
		}
	}
	h.closeMu.Unlock()
	done := make(chan struct{})
	safe.GoFunc("collab.close_wait", func() {
		defer close(done)
		h.revokeWG.Wait()
	})
	if ctx == nil {
		<-done
		return
	}
	select {
	case <-done:
	case <-ctx.Done():
	}
}

func (h *Handler) httpClient() *http.Client {
	if h != nil && h.revokeClient != nil {
		return h.revokeClient
	}
	return defaultRevokeClient
}

// --- Postgres ----------------------------------------------------------------

// PgRoomStore stores rooms in the collaboration board catalog.
type PgRoomStore struct{ db *database.DB }

func NewRoomStore(db *database.DB) *PgRoomStore {
	return &PgRoomStore{db: db}
}

var _ RoomStore = (*PgRoomStore)(nil)

func (s *PgRoomStore) Admission(ctx context.Context, code, profileID string, claim bool) (*Room, bool, error) {
	var (
		owner          string
		locked, closed bool
		banned         bool
	)
	// The claim and the read are one statement: the CTE's insert is invisible
	// to the plain select, so exactly one of the two yields the row.
	err := s.db.Pool().QueryRow(ctx, `
with claimed as (
  insert into crm_ops.collab_boards (tenant_id, board_kind, room_code, owner_profile_id)
  select
    coalesce((select p.personal_tenant_id from public.profiles p where p.id = nullif($2, '')::uuid), kernel.system_tenant_id()),
    'room',
    $1,
    nullif($2, '')::uuid
  where $3 and $2 <> ''
    and not exists (select 1 from public.yjs_documents where name = $1)
    and not exists (
      select 1 from crm_ops.collab_boards cb
      where cb.room_code = $1
        and cb.owner_profile_id is not null
        and cb.owner_profile_id <> nullif($2, '')::uuid
    )
    and not exists (
      select 1 from public.interview_sessions s
      where s.room_code = $1
    )
    and not exists (
      select 1 from public.profiles p
      where p.personal_room_code = $1
        and p.id <> nullif($2, '')::uuid
    )
  on conflict (room_code) where room_code is not null and board_kind = 'room' do nothing
  returning owner_profile_id, locked, closed
), room as (
  select owner_profile_id, locked, closed, 0 as prio from claimed
  union all
  select owner_profile_id, locked, closed, case when board_kind = 'canvas' then 1 else 2 end as prio
  from crm_ops.collab_boards
  where room_code = $1 and board_kind in ('room', 'canvas') and owner_profile_id is not null
)
select room.owner_profile_id::text, room.locked, room.closed,
       exists (select 1 from crm_ops.collab_room_bans b
               where b.code = $1 and b.profile_id = nullif($2, '')::uuid)
from room
order by room.prio asc
limit 1`, code, uuidOrEmpty(profileID), claim).Scan(&owner, &locked, &closed, &banned)
	if errors.Is(err, pgx.ErrNoRows) && claim && profileID != "" {
		// Under READ COMMITTED, a concurrent claimer's COMMIT after our CTE statement
		// began is invisible to the plain SELECT branch; re-read on a fresh snapshot.
		err = s.db.Pool().QueryRow(ctx, `
select b.owner_profile_id::text, b.locked, b.closed,
       exists (select 1 from crm_ops.collab_room_bans ban
               where ban.code = $1 and ban.profile_id = nullif($2, '')::uuid)
from crm_ops.collab_boards b
where b.room_code = $1 and b.board_kind in ('room', 'canvas') and b.owner_profile_id is not null
order by case when b.board_kind = 'canvas' then 1 else 2 end asc
limit 1`, code, uuidOrEmpty(profileID)).Scan(&owner, &locked, &closed, &banned)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return &Room{Owner: owner, Locked: locked, Closed: closed}, banned, nil
}

func (s *PgRoomStore) Ban(ctx context.Context, code, profileID string) error {
	_, err := s.db.Pool().Exec(ctx, `
insert into crm_ops.collab_room_bans (tenant_id, code, profile_id)
select tenant_id, room_code, $2::uuid from crm_ops.collab_boards
where room_code = $1 and board_kind in ('room', 'canvas') and owner_profile_id <> $2::uuid
order by case when board_kind = 'canvas' then 1 else 2 end asc
limit 1
on conflict do nothing`, code, profileID)
	return err
}

func (s *PgRoomStore) UpdateLocked(ctx context.Context, code, owner string, locked bool) error {
	_, err := s.db.Pool().Exec(ctx, `
update crm_ops.collab_boards set locked = $3, updated_at = now()
where room_code = $1 and board_kind in ('room', 'canvas') and owner_profile_id = $2::uuid and locked <> $3`, code, owner, locked)
	return err
}

func (s *PgRoomStore) UpdateClosed(ctx context.Context, code, owner string, closed bool) (bool, error) {
	tag, err := s.db.Pool().Exec(ctx, `
update crm_ops.collab_boards set closed = $3, updated_at = now()
where room_code = $1 and board_kind in ('room', 'canvas') and owner_profile_id = $2::uuid`, code, owner, closed)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// uuidOrEmpty keeps a pid that is not a profile id (a guest's token) out of a
// uuid cast.
func uuidOrEmpty(id string) string {
	if _, err := uuid.Parse(id); err != nil {
		return ""
	}
	return id
}
