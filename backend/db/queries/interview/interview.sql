-- name: CreateInterviewSession :one
insert into collab.interview_sessions (owner_profile_id, title, purpose, guest_token)
values (sqlc.arg(owner_profile_id)::uuid, sqlc.arg(title), sqlc.arg(purpose), sqlc.arg(guest_token))
returning
  id::text,
  owner_profile_id,
  room_code,
  title,
  purpose,
  brief,
  status,
  guest_token,
  guest_link_enabled,
  canvas_locked,
  canvas,
  questions,
  notes,
  rubric,
  recommendation,
  timeline,
  settings,
  created_at,
  updated_at,
  ended_at;

-- name: ListInterviewSummaries :many
-- Paginated in SQL. The handler used to fetch a fixed 200 rows and slice in
-- memory, so any page past the 200th row came back empty with a wrong total.
-- Ordered by updated_at desc with id as a tiebreak so a board you just edited
-- stays at the top, and paging is stable when two sessions share a timestamp.
-- The list shows only who and what each board is for, so brief (up to 256 KiB)
-- is cut to those fields; the whole brief comes with the board on open.
select
  id::text,
  title,
  purpose,
  jsonb_strip_nulls(jsonb_build_object(
    'candidate', brief->>'candidate',
    'role', brief->>'role',
    'company', brief->>'company'
  )) as brief,
  status,
  room_code,
  guest_link_enabled,
  canvas_locked,
  updated_at,
  archived_at
from collab.interview_sessions
where owner_profile_id = sqlc.arg(owner_profile_id)::uuid
  and (archived_at is not null) = sqlc.arg(archived)::boolean
order by updated_at desc, id desc
limit sqlc.arg(lim)
offset sqlc.arg(off);

-- name: CountInterviewSummaries :one
select count(*)::int from collab.interview_sessions
where owner_profile_id = sqlc.arg(owner_profile_id)::uuid
  and (archived_at is not null) = sqlc.arg(archived)::boolean;

-- name: GetInterviewSession :one
select
  id::text,
  owner_profile_id,
  room_code,
  title,
  purpose,
  brief,
  status,
  guest_token,
  guest_link_enabled,
  canvas_locked,
  canvas,
  questions,
  notes,
  rubric,
  recommendation,
  timeline,
  settings,
  created_at,
  updated_at,
  ended_at
from collab.interview_sessions
where id = sqlc.arg(id)::uuid;

-- name: EndInterviewSession :one
-- Idempotent: a second end keeps the first ended_at rather than moving it.
update collab.interview_sessions
set status = 'ended', ended_at = coalesce(ended_at, now()), updated_at = now()
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
returning
  id::text,
  owner_profile_id,
  room_code,
  title,
  purpose,
  brief,
  status,
  guest_token,
  guest_link_enabled,
  canvas_locked,
  canvas,
  questions,
  notes,
  rubric,
  recommendation,
  timeline,
  settings,
  created_at,
  updated_at,
  ended_at;

-- name: ReopenInterviewSession :one
-- Reopening mints a fresh guest_token: without it, everyone who ever held the
-- invite link to the ended session silently regains access to the live board.
update collab.interview_sessions
set status = 'active', ended_at = null, guest_token = sqlc.arg(guest_token), updated_at = now()
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
returning
  id::text,
  owner_profile_id,
  room_code,
  title,
  purpose,
  brief,
  status,
  guest_token,
  guest_link_enabled,
  canvas_locked,
  canvas,
  questions,
  notes,
  rubric,
  recommendation,
  timeline,
  settings,
  created_at,
  updated_at,
  ended_at;

-- name: RecordInterviewParticipant :exec
-- Written when a caller is authorized onto a session's collab document. This is
-- the only evidence of who actually attended; the brief is host-authored text.
-- Hosts are force-approved; guests keep their existing admission_status (so a
-- kicked guest cannot re-authorize into "approved" by minting again).
insert into collab.interview_participants (session_id, profile_id, role, admission_status)
values (
  sqlc.arg(session_id)::uuid,
  sqlc.arg(profile_id)::uuid,
  sqlc.arg(role),
  case when sqlc.arg(role) = 'host' then 'approved' else 'pending' end
)
on conflict (session_id, profile_id) do update set
  last_seen_at = now(),
  role = case when collab.interview_participants.role = 'host' then 'host' else excluded.role end,
  admission_status = case
    when excluded.role = 'host' then 'approved'
    else collab.interview_participants.admission_status
  end;

-- name: ListInterviewParticipants :many
select
  profile_id::text as profile_id,
  role,
  admission_status,
  display_name,
  first_joined_at,
  last_seen_at
from collab.interview_participants
where session_id = sqlc.arg(session_id)::uuid
order by
  case admission_status when 'pending' then 0 when 'approved' then 1 else 2 end,
  first_joined_at
limit 200;

-- name: GetActiveInterviewSessionByOwner :one
select
  id::text,
  owner_profile_id,
  room_code,
  title,
  purpose,
  brief,
  status,
  guest_token,
  guest_link_enabled,
  canvas_locked,
  canvas,
  questions,
  notes,
  rubric,
  recommendation,
  timeline,
  settings,
  created_at,
  updated_at,
  ended_at
from collab.interview_sessions
where owner_profile_id = sqlc.arg(owner_profile_id)::uuid
  and status = 'active'
  and purpose = 'interview'
order by updated_at desc, id desc
limit 1;

-- name: GetInterviewSessionByRoomCode :one
select
  id::text,
  owner_profile_id,
  room_code,
  title,
  purpose,
  brief,
  status,
  guest_token,
  guest_link_enabled,
  canvas_locked,
  canvas,
  questions,
  notes,
  rubric,
  recommendation,
  timeline,
  settings,
  created_at,
  updated_at,
  ended_at
from collab.interview_sessions
where room_code = sqlc.arg(room_code)
  and status = 'active'
limit 1;

-- name: ClearInterviewRoomCode :exec
-- Frees a personal room code so the owner's active session can bind to it.
update collab.interview_sessions
set room_code = null, updated_at = now()
where room_code = sqlc.arg(room_code)
  and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
  and id <> sqlc.arg(except_id)::uuid;

-- name: BindInterviewRoomCode :one
update collab.interview_sessions
set room_code = sqlc.arg(room_code), updated_at = now()
where id = sqlc.arg(id)::uuid
  and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
returning
  id::text,
  owner_profile_id,
  room_code,
  title,
  purpose,
  brief,
  status,
  guest_token,
  guest_link_enabled,
  canvas_locked,
  canvas,
  questions,
  notes,
  rubric,
  recommendation,
  timeline,
  settings,
  created_at,
  updated_at,
  ended_at;

-- name: CreateInterviewSessionWithRoom :one
insert into collab.interview_sessions (owner_profile_id, title, guest_token, room_code)
values (
  sqlc.arg(owner_profile_id)::uuid,
  sqlc.arg(title),
  sqlc.arg(guest_token),
  sqlc.arg(room_code)
)
returning
  id::text,
  owner_profile_id,
  room_code,
  title,
  purpose,
  brief,
  status,
  guest_token,
  guest_link_enabled,
  canvas_locked,
  canvas,
  questions,
  notes,
  rubric,
  recommendation,
  timeline,
  settings,
  created_at,
  updated_at,
  ended_at;

-- name: UpsertInterviewJoinRequest :one
-- A guest already on the roster (waiting, admitted or removed) always refreshes
-- their row. A new one joins the waiting room only while fewer than max_pending
-- guests are waiting there: anyone holding the invite link could otherwise fill
-- the host's roster without bound. No row comes back when it is full.
insert into collab.interview_participants (
  session_id, profile_id, role, admission_status, display_name
)
select
  sqlc.arg(session_id)::uuid,
  sqlc.arg(profile_id)::uuid,
  'guest',
  'pending',
  sqlc.arg(display_name)
where exists (
    select 1 from collab.interview_participants existing
    where existing.session_id = sqlc.arg(session_id)::uuid
      and existing.profile_id = sqlc.arg(profile_id)::uuid
  )
  or (
    select count(*) from collab.interview_participants waiting
    where waiting.session_id = sqlc.arg(session_id)::uuid
      and waiting.admission_status = 'pending'
  ) < sqlc.arg(max_pending)::int
on conflict (session_id, profile_id) do update set
  display_name = excluded.display_name,
  last_seen_at = now(),
  -- Kicked guests stay kicked; approved stay approved; others go pending.
  admission_status = case
    when collab.interview_participants.admission_status = 'kicked' then 'kicked'
    when collab.interview_participants.admission_status = 'approved' then 'approved'
    else 'pending'
  end
returning
  profile_id::text as profile_id,
  role,
  admission_status,
  display_name,
  first_joined_at,
  last_seen_at;

-- name: GetInterviewParticipant :one
select
  profile_id::text as profile_id,
  role,
  admission_status,
  display_name,
  first_joined_at,
  last_seen_at
from collab.interview_participants
where session_id = sqlc.arg(session_id)::uuid
  and profile_id = sqlc.arg(profile_id)::uuid;

-- name: SetInterviewParticipantAdmission :one
update collab.interview_participants
set admission_status = sqlc.arg(admission_status), last_seen_at = now()
where session_id = sqlc.arg(session_id)::uuid
  and profile_id = sqlc.arg(profile_id)::uuid
  and role <> 'host'
returning
  profile_id::text as profile_id,
  role,
  admission_status,
  display_name,
  first_joined_at,
  last_seen_at;

-- name: RotateInterviewToken :one
update collab.interview_sessions
set guest_token = sqlc.arg(guest_token), updated_at = now()
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
returning
  id::text,
  owner_profile_id,
  room_code,
  title,
  purpose,
  brief,
  status,
  guest_token,
  guest_link_enabled,
  canvas_locked,
  canvas,
  questions,
  notes,
  rubric,
  recommendation,
  timeline,
  settings,
  created_at,
  updated_at,
  ended_at;

-- name: GetInterviewSessionByRoomCodeAny :one
-- Status-blind lookup for hub admission. An ended session keeps its room code,
-- and the status-filtered lookup above answered "no interview here" for it, so
-- anyone holding the code walked into the ended room as an open arcade room.
select
  id::text,
  owner_profile_id,
  room_code,
  title,
  purpose,
  brief,
  status,
  guest_token,
  guest_link_enabled,
  canvas_locked,
  canvas,
  questions,
  notes,
  rubric,
  recommendation,
  timeline,
  settings,
  created_at,
  updated_at,
  ended_at
from collab.interview_sessions
where room_code = sqlc.arg(room_code)
order by (status = 'active') desc, updated_at desc, id desc
limit 1;

-- name: ResetInterviewGuestAdmissions :exec
-- Reopen and rotate-token mint a fresh invite so old links stop working, but
-- admission is checked on the participant row, not the token: an approved
-- guest from the previous run walked straight back in. Send them back through
-- the waiting room; kicked guests stay kicked and the host stays approved.
update collab.interview_participants
set admission_status = 'pending', last_seen_at = now()
where session_id = sqlc.arg(session_id)::uuid
  and role <> 'host'
  and admission_status = 'approved';

-- name: DeleteInterviewSession :execrows
-- Owner-only, and only for a draft (never bound to a room) or an ended session;
-- a live room is ended first. Participants cascade, bookings are set null.
delete from collab.interview_sessions
where id = sqlc.arg(id)::uuid
  and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
  and (status <> 'active' or room_code is null);

-- name: SetInterviewSessionArchived :one
update collab.interview_sessions
set archived_at = case when sqlc.arg(archived)::boolean then coalesce(archived_at, now()) else null end
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
returning archived_at;
