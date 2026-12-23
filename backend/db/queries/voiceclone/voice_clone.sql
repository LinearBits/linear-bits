-- name: CreateVoiceProfile :one
insert into public.voice_profiles (
  owner_key,
  name,
  sample_path,
  sample_mime,
  consent_version,
  consent_at
)
values (
  sqlc.arg(owner_key),
  sqlc.arg(name),
  sqlc.arg(sample_path),
  sqlc.arg(sample_mime),
  sqlc.arg(consent_version),
  now()
)
returning *;

-- name: ListVoiceProfilesByOwner :many
select *
from public.voice_profiles
where owner_key = sqlc.arg(owner_key)
order by created_at desc
limit 100;

-- name: GetVoiceProfileByIDForOwner :one
select *
from public.voice_profiles
where id = sqlc.arg(id)::uuid
  and owner_key = sqlc.arg(owner_key);

-- name: MarkVoiceProfileReady :execrows
update public.voice_profiles
set
  artifact_path = sqlc.arg(artifact_path),
  duration_ms = sqlc.arg(duration_ms),
  status = 'ready',
  error = null,
  updated_at = now()
where id = sqlc.arg(id)::uuid
  and owner_key = sqlc.arg(owner_key)
  and status = 'pending';

-- name: MarkVoiceProfileFailed :execrows
update public.voice_profiles
set
  status = 'failed',
  error = sqlc.arg(error),
  updated_at = now()
where id = sqlc.arg(id)::uuid
  and owner_key = sqlc.arg(owner_key)
  and status = 'pending';

-- name: DeleteVoiceProfile :execrows
delete from public.voice_profiles
where id = sqlc.arg(id)::uuid
  and owner_key = sqlc.arg(owner_key);

-- name: CreateVoiceJob :one
insert into public.voice_jobs (
  id,
  owner_key,
  profile_id,
  mode,
  text,
  source_audio_path
)
values (
  sqlc.arg(id)::uuid,
  sqlc.arg(owner_key),
  sqlc.arg(profile_id)::uuid,
  sqlc.arg(mode),
  sqlc.narg(text),
  sqlc.narg(source_audio_path)
)
returning *;

-- name: ListVoiceJobsForCleanup :many
select
  jobs.id,
  profiles.sample_path
from public.voice_jobs jobs
join public.voice_profiles profiles on profiles.id = jobs.profile_id
where jobs.status in ('queued', 'running')
order by jobs.created_at asc
limit 500;

-- name: ListFailedVoiceJobsPendingCleanup :many
-- Terminal 'failed' jobs whose on-disk cleanup did not succeed the one time
-- failJob tried it (see cleanup_pending's own comment, migration 201).
select
  jobs.id,
  profiles.sample_path
from public.voice_jobs jobs
join public.voice_profiles profiles on profiles.id = jobs.profile_id
where jobs.status = 'failed'
  and jobs.cleanup_pending
order by jobs.created_at asc
limit 200;

-- name: MarkVoiceJobCleanupPending :exec
update public.voice_jobs
set cleanup_pending = true
where id = sqlc.arg(id)::uuid;

-- name: ClearVoiceJobCleanupPending :exec
update public.voice_jobs
set cleanup_pending = false
where id = sqlc.arg(id)::uuid;

-- name: LockVoiceJobOwner :exec
select pg_advisory_xact_lock(hashtextextended(sqlc.arg(owner_key), 0));

-- name: GetVoiceJobByIDForOwner :one
select *
from public.voice_jobs
where id = sqlc.arg(id)::uuid
  and owner_key = sqlc.arg(owner_key);

-- name: CountActiveVoiceJobsForOwner :one
select count(*)::int
from public.voice_jobs
where owner_key = sqlc.arg(owner_key)
  and status in ('queued', 'running');

-- name: MarkVoiceJobRunning :execrows
update public.voice_jobs
set
  status = 'running',
  error = null,
  updated_at = now()
where id = sqlc.arg(id)::uuid
  and owner_key = sqlc.arg(owner_key)
  and status = 'queued';

-- name: CompleteVoiceJob :execrows
update public.voice_jobs
set
  output_path = sqlc.arg(output_path),
  output_mime = sqlc.arg(output_mime),
  status = 'succeeded',
  error = null,
  updated_at = now()
where id = sqlc.arg(id)::uuid
  and owner_key = sqlc.arg(owner_key)
  and status = 'running';

-- name: CountActiveVoiceJobsForProfile :one
select count(*)::int
from public.voice_jobs
where profile_id = sqlc.arg(profile_id)::uuid
  and owner_key = sqlc.arg(owner_key)
  and status in ('queued', 'running');

-- name: FailVoiceJob :execrows
update public.voice_jobs
set
  status = 'failed',
  error = sqlc.arg(error),
  updated_at = now()
where id = sqlc.arg(id)::uuid
  and owner_key = sqlc.arg(owner_key)
  and status in ('queued', 'running');

-- name: FailInterruptedVoiceWork :exec
with failed_profiles as (
  update public.voice_profiles
  set
    status = 'failed',
    error = 'Voice processing was interrupted. Clone this sample again.',
    updated_at = now()
  where status = 'pending'
  returning id
)
update public.voice_jobs
set
  status = 'failed',
  error = 'Voice processing was interrupted. Start this dub again.',
  updated_at = now()
where status in ('queued', 'running');
