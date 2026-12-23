package collab

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// PgRoomStore stores rooms in the collaboration board catalog.
type PgRoomStore struct {
	db     *database.DB
	guards RoomClaimGuards
}

func NewRoomStore(db *database.DB, opts ...RoomStoreOption) *PgRoomStore {
	s := &PgRoomStore{db: db}
	for _, opt := range opts {
		if opt != nil {
			opt(s)
		}
	}
	return s
}

var _ RoomStore = (*PgRoomStore)(nil)

func (s *PgRoomStore) Admission(ctx context.Context, code, profileID string, claim bool) (*Room, bool, error) {
	if claim && profileID != "" {
		return s.admissionWithClaim(ctx, code, profileID)
	}
	return s.readRoom(ctx, s.db.Pool(), code, profileID)
}

func (s *PgRoomStore) admissionWithClaim(ctx context.Context, code, profileID string) (*Room, bool, error) {
	if s.guards.PersonalTenantID == nil || s.guards.InterviewRoomClaimed == nil || s.guards.PersonalRoomClaimedByOther == nil {
		return nil, false, errRoomClaimGuardsUnavailable
	}
	tx, err := s.db.Pool().Begin(ctx)
	if err != nil {
		return nil, false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	tenantID, err := s.guards.PersonalTenantID(ctx, tx, profileID)
	if err != nil {
		return nil, false, err
	}
	interviewClaimed, err := s.guards.InterviewRoomClaimed(ctx, tx, code)
	if err != nil {
		return nil, false, err
	}
	profileClaimed, err := s.guards.PersonalRoomClaimedByOther(ctx, tx, code, profileID)
	if err != nil {
		return nil, false, err
	}
	canClaim := !interviewClaimed && !profileClaimed

	var (
		owner          string
		locked, closed bool
		banned         bool
	)
	err = s.queryClaimOrRead(ctx, tx, code, profileID, canClaim, tenantID, &owner, &locked, &closed, &banned)
	if errors.Is(err, pgx.ErrNoRows) {
		_ = tx.Rollback(ctx)
		// Under READ COMMITTED, a concurrent claimer's COMMIT after our CTE statement
		// began is invisible to the plain SELECT branch; re-read on a fresh snapshot.
		return s.readRoom(ctx, s.db.Pool(), code, profileID)
	}
	if err != nil {
		return nil, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, false, err
	}
	return &Room{Owner: owner, Locked: locked, Closed: closed}, banned, nil
}

func (s *PgRoomStore) queryClaimOrRead(
	ctx context.Context,
	q database.DBTX,
	code, profileID string,
	claim bool,
	tenantID pgtype.UUID,
	owner *string,
	locked, closed, banned *bool,
) error {
	return q.QueryRow(ctx, `
with claimed as (
  insert into crm_ops.collab_boards (tenant_id, board_kind, room_code, owner_profile_id)
  select
    $4::uuid,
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
limit 1`, code, uuidOrEmpty(profileID), claim, tenantID).Scan(owner, locked, closed, banned)
}

func (s *PgRoomStore) readRoom(ctx context.Context, q database.DBTX, code, profileID string) (*Room, bool, error) {
	var (
		owner          string
		locked, closed bool
		banned         bool
	)
	err := q.QueryRow(ctx, `
select b.owner_profile_id::text, b.locked, b.closed,
       exists (select 1 from crm_ops.collab_room_bans ban
               where ban.code = $1 and ban.profile_id = nullif($2, '')::uuid)
from crm_ops.collab_boards b
where b.room_code = $1 and b.board_kind in ('room', 'canvas') and b.owner_profile_id is not null
order by case when b.board_kind = 'canvas' then 1 else 2 end asc
limit 1`, code, uuidOrEmpty(profileID)).Scan(&owner, &locked, &closed, &banned)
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
