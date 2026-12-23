package collab

import (
	"context"
	"errors"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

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
