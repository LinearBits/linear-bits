-- Calendly scheduling domain queries backed by unified crm_ops.appointments and crm_ops.calendly_*.
-- Owner-scoped queries always filter on owner_profile_id; public (token) queries
-- gate on the capability token instead. Times are UTC timestamptz.

-- ---------------------------------------------------------------------------
-- Event types (owner)
-- ---------------------------------------------------------------------------

-- name: ListCalendlyEventTypes :many
select
  id::text,
  owner_profile_id,
  public_token,
  link_enabled,
  status,
  title,
  description,
  duration_minutes,
  buffer_before_min,
  buffer_after_min,
  min_notice_min,
  max_advance_days,
  timezone,
  location,
  color,
  kind,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  job_title,
  job_company,
  created_at,
  updated_at
from crm_ops.calendly_event_types
where owner_profile_id = sqlc.arg(owner_id)::uuid
  and status = 'active'
order by updated_at desc
limit 200;

-- name: GetCalendlyEventType :one
select
  id::text,
  owner_profile_id,
  public_token,
  link_enabled,
  status,
  title,
  description,
  duration_minutes,
  buffer_before_min,
  buffer_after_min,
  min_notice_min,
  max_advance_days,
  timezone,
  location,
  color,
  kind,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  job_title,
  job_company,
  created_at,
  updated_at
from crm_ops.calendly_event_types
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_id)::uuid;

-- name: GetCalendlyEventTypeByToken :one
select
  id::text,
  owner_profile_id,
  public_token,
  link_enabled,
  status,
  title,
  description,
  duration_minutes,
  buffer_before_min,
  buffer_after_min,
  min_notice_min,
  max_advance_days,
  timezone,
  location,
  color,
  kind,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  job_title,
  job_company,
  created_at,
  updated_at
from crm_ops.calendly_event_types
where public_token = sqlc.arg(public_token);

-- name: GetCalendlyEventTypeByID :one
select
  id::text,
  owner_profile_id,
  public_token,
  link_enabled,
  status,
  title,
  description,
  duration_minutes,
  buffer_before_min,
  buffer_after_min,
  min_notice_min,
  max_advance_days,
  timezone,
  location,
  color,
  kind,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  job_title,
  job_company,
  created_at,
  updated_at
from crm_ops.calendly_event_types
where id = sqlc.arg(id)::uuid;

-- name: CreateCalendlyEventType :one
insert into crm_ops.calendly_event_types (
  tenant_id, owner_profile_id, public_token, title, description, duration_minutes,
  buffer_before_min, buffer_after_min, min_notice_min, max_advance_days,
  timezone, location, color, kind, job_id, application_id, job_title, job_company
) values (
  coalesce((select p.personal_tenant_id from public.profiles p where p.id = sqlc.arg(owner_id)::uuid), kernel.system_tenant_id()),
  sqlc.arg(owner_id)::uuid, sqlc.arg(public_token), sqlc.arg(title),
  sqlc.arg(description), sqlc.arg(duration_minutes), sqlc.arg(buffer_before_min),
  sqlc.arg(buffer_after_min), sqlc.arg(min_notice_min), sqlc.arg(max_advance_days),
  sqlc.arg(timezone), sqlc.arg(location), sqlc.arg(color), sqlc.arg(kind),
  sqlc.narg(job_id)::uuid, sqlc.narg(application_id)::uuid,
  sqlc.arg(job_title), sqlc.arg(job_company)
)
returning
  id::text,
  owner_profile_id,
  public_token,
  link_enabled,
  status,
  title,
  description,
  duration_minutes,
  buffer_before_min,
  buffer_after_min,
  min_notice_min,
  max_advance_days,
  timezone,
  location,
  color,
  kind,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  job_title,
  job_company,
  created_at,
  updated_at;

-- name: RotateCalendlyEventTypeToken :one
update crm_ops.calendly_event_types
set public_token = sqlc.arg(public_token), updated_at = now()
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_id)::uuid
returning
  id::text,
  owner_profile_id,
  public_token,
  link_enabled,
  status,
  title,
  description,
  duration_minutes,
  buffer_before_min,
  buffer_after_min,
  min_notice_min,
  max_advance_days,
  timezone,
  location,
  color,
  kind,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  job_title,
  job_company,
  created_at,
  updated_at;

-- name: UpdateCalendlyEventType :one
update crm_ops.calendly_event_types
set
  title             = coalesce(sqlc.narg(title), title),
  description       = coalesce(sqlc.narg(description), description),
  duration_minutes  = coalesce(sqlc.narg(duration_minutes), duration_minutes),
  buffer_before_min = coalesce(sqlc.narg(buffer_before_min), buffer_before_min),
  buffer_after_min  = coalesce(sqlc.narg(buffer_after_min), buffer_after_min),
  min_notice_min    = coalesce(sqlc.narg(min_notice_min), min_notice_min),
  max_advance_days  = coalesce(sqlc.narg(max_advance_days), max_advance_days),
  timezone          = coalesce(sqlc.narg(timezone), timezone),
  location          = coalesce(sqlc.narg(location), location),
  color             = coalesce(sqlc.narg(color), color),
  kind              = coalesce(sqlc.narg(kind), kind),
  link_enabled      = coalesce(sqlc.narg(link_enabled), link_enabled),
  status            = coalesce(sqlc.narg(status), status),
  updated_at        = now()
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_id)::uuid
returning
  id::text,
  owner_profile_id,
  public_token,
  link_enabled,
  status,
  title,
  description,
  duration_minutes,
  buffer_before_min,
  buffer_after_min,
  min_notice_min,
  max_advance_days,
  timezone,
  location,
  color,
  kind,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  job_title,
  job_company,
  created_at,
  updated_at;

-- name: DeleteCalendlyEventType :execrows
update crm_ops.calendly_event_types
set link_enabled = false,
    status = 'archived',
    updated_at = now()
where id = sqlc.arg(id)::uuid
  and owner_profile_id = sqlc.arg(owner_id)::uuid
  and (link_enabled or status <> 'archived');

-- ---------------------------------------------------------------------------
-- Availability rules + overrides (owner)
-- ---------------------------------------------------------------------------

-- name: ListCalendlyRules :many
select id::text, day_of_week, start_minute, end_minute
from crm_ops.calendly_availability_rules
where owner_profile_id = sqlc.arg(owner_id)::uuid
order by day_of_week, start_minute;

-- name: DeleteCalendlyRulesForOwner :exec
delete from crm_ops.calendly_availability_rules
where owner_profile_id = sqlc.arg(owner_id)::uuid;

-- name: InsertCalendlyRule :exec
insert into crm_ops.calendly_availability_rules (tenant_id, owner_profile_id, day_of_week, start_minute, end_minute)
values (
  coalesce((select p.personal_tenant_id from public.profiles p where p.id = sqlc.arg(owner_id)::uuid), kernel.system_tenant_id()),
  sqlc.arg(owner_id)::uuid, sqlc.arg(day_of_week), sqlc.arg(start_minute), sqlc.arg(end_minute)
);

-- name: InsertCalendlyRules :exec
insert into crm_ops.calendly_availability_rules (tenant_id, owner_profile_id, day_of_week, start_minute, end_minute)
select
  coalesce((select p.personal_tenant_id from public.profiles p where p.id = sqlc.arg(owner_id)::uuid), kernel.system_tenant_id()),
  sqlc.arg(owner_id)::uuid,
  day_of_week,
  start_minute,
  end_minute
from (
  select
    unnest(sqlc.arg(days)::int[]) as day_of_week,
    unnest(sqlc.arg(starts)::int[]) as start_minute,
    unnest(sqlc.arg(ends)::int[]) as end_minute
) t;

-- name: ListCalendlyOverridesForOwner :many
select id::text, on_date, available, start_minute, end_minute
from crm_ops.calendly_availability_overrides
where owner_profile_id = sqlc.arg(owner_id)::uuid
order by on_date
limit 500;

-- name: UpsertCalendlyOverride :one
insert into crm_ops.calendly_availability_overrides (tenant_id, owner_profile_id, on_date, available, start_minute, end_minute)
values (
  coalesce((select p.personal_tenant_id from public.profiles p where p.id = sqlc.arg(owner_id)::uuid), kernel.system_tenant_id()),
  sqlc.arg(owner_id)::uuid, sqlc.arg(on_date), sqlc.arg(available), sqlc.narg(start_minute), sqlc.narg(end_minute)
)
on conflict (owner_profile_id, on_date) do update
  set available = excluded.available,
      start_minute = excluded.start_minute,
      end_minute = excluded.end_minute
returning id::text, on_date, available, start_minute, end_minute;

-- name: DeleteCalendlyOverride :execrows
delete from crm_ops.calendly_availability_overrides
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_id)::uuid;

-- ---------------------------------------------------------------------------
-- Bookings (unified in crm_ops.appointments)
-- ---------------------------------------------------------------------------

-- name: ListCalendlyBookingsForOwner :many
select
  id::text,
  coalesce(event_type_id::text, '')::text as event_type_id,
  owner_profile_id,
  booker_profile_id,
  appointment_start as starts_at,
  appointment_end as ends_at,
  invitee_name,
  invitee_email,
  invitee_phone,
  invitee_notes,
  invitee_timezone,
  status,
  coalesce(manage_token, '')::text as manage_token,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  coalesce(interview_session_id::text, '')::text as interview_session_id,
  created_at,
  updated_at
from crm_ops.appointments
where owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null
order by appointment_start desc
limit 501;

-- name: GetCalendlyBooking :one
select
  id::text,
  coalesce(event_type_id::text, '')::text as event_type_id,
  owner_profile_id,
  booker_profile_id,
  appointment_start as starts_at,
  appointment_end as ends_at,
  invitee_name,
  invitee_email,
  invitee_phone,
  invitee_notes,
  invitee_timezone,
  status,
  coalesce(manage_token, '')::text as manage_token,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  coalesce(interview_session_id::text, '')::text as interview_session_id,
  created_at,
  updated_at
from crm_ops.appointments
where id = sqlc.arg(id)::uuid::text
  and owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null;

-- name: GetCalendlyBookingByToken :one
select
  id::text,
  coalesce(event_type_id::text, '')::text as event_type_id,
  owner_profile_id,
  booker_profile_id,
  appointment_start as starts_at,
  appointment_end as ends_at,
  invitee_name,
  invitee_email,
  invitee_phone,
  invitee_notes,
  invitee_timezone,
  status,
  coalesce(manage_token, '')::text as manage_token,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  coalesce(interview_session_id::text, '')::text as interview_session_id,
  created_at,
  updated_at
from crm_ops.appointments
where manage_token = sqlc.arg(manage_token)::text
  and event_type_id is not null;

-- name: ListCalendlyConfirmedBookingsInRange :many
select id::text, appointment_start as starts_at, appointment_end as ends_at
from crm_ops.appointments
where owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null
  and status = 'confirmed'
  and appointment_start < sqlc.arg(to_ts) and appointment_end > sqlc.arg(from_ts)
order by appointment_start
limit 500;

-- name: CountCalendlyOverlap :one
select count(*)::int
from crm_ops.appointments
where owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null
  and status = 'confirmed'
  and appointment_start < sqlc.arg(ends_at) and appointment_end > sqlc.arg(starts_at);

-- name: CountCalendlyOverlapExcluding :one
select count(*)::int
from crm_ops.appointments
where owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null
  and status = 'confirmed'
  and id <> sqlc.arg(exclude_id)::uuid::text
  and appointment_start < sqlc.arg(ends_at) and appointment_end > sqlc.arg(starts_at);

-- name: CreateCalendlyBooking :one
insert into crm_ops.appointments (
  tenant_id, company_id, booking_origin, status,
  event_type_id, owner_profile_id, booker_profile_id, appointment_start, appointment_end,
  invitee_name, invitee_email, invitee_phone, invitee_notes, invitee_timezone,
  manage_token, job_id, application_id
) values (
  coalesce((select p.personal_tenant_id from public.profiles p where p.id = sqlc.narg(owner_id)::uuid), kernel.system_tenant_id()),
  -- The owner's personal company is the one row the companies table holds for the
  -- personal tenant (its id is the tenant id); company_tenant_scope_fkey refuses
  -- the system company under a personal tenant.
  coalesce((select p.personal_tenant_id::text from public.profiles p where p.id = sqlc.narg(owner_id)::uuid and p.personal_tenant_id <> kernel.system_tenant_id()), kernel.system_company_id()),
  'calendly', 'confirmed',
  sqlc.arg(event_type_id)::uuid, sqlc.narg(owner_id)::uuid, sqlc.narg(booker_id)::uuid,
  sqlc.arg(starts_at), sqlc.arg(ends_at),
  sqlc.arg(invitee_name), sqlc.arg(invitee_email), sqlc.arg(invitee_phone),
  sqlc.arg(invitee_notes), sqlc.arg(invitee_timezone), sqlc.arg(manage_token)::text,
  sqlc.narg(job_id)::uuid, sqlc.narg(application_id)::uuid
)
returning
  id::text,
  coalesce(event_type_id::text, '')::text as event_type_id,
  owner_profile_id,
  booker_profile_id,
  appointment_start as starts_at,
  appointment_end as ends_at,
  invitee_name,
  invitee_email,
  invitee_phone,
  invitee_notes,
  invitee_timezone,
  status,
  coalesce(manage_token, '')::text as manage_token,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  coalesce(interview_session_id::text, '')::text as interview_session_id,
  created_at,
  updated_at;

-- name: CancelCalendlyBooking :execrows
update crm_ops.appointments
set status = 'canceled', cancelled_at = now(), updated_at = now()
where id = sqlc.arg(id)::uuid::text
  and owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null
  and status = 'confirmed';

-- name: CancelCalendlyBookingByToken :execrows
update crm_ops.appointments
set status = 'canceled', cancelled_at = now(), updated_at = now()
where manage_token = sqlc.arg(manage_token)::text
  and event_type_id is not null
  and status = 'confirmed';

-- name: RescheduleCalendlyBookingByToken :one
update crm_ops.appointments
set appointment_start = sqlc.arg(starts_at), appointment_end = sqlc.arg(ends_at), updated_at = now()
where manage_token = sqlc.arg(manage_token)::text
  and event_type_id is not null
  and status = 'confirmed'
returning
  id::text,
  coalesce(event_type_id::text, '')::text as event_type_id,
  owner_profile_id,
  booker_profile_id,
  appointment_start as starts_at,
  appointment_end as ends_at,
  invitee_name,
  invitee_email,
  invitee_phone,
  invitee_notes,
  invitee_timezone,
  status,
  coalesce(manage_token, '')::text as manage_token,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  coalesce(interview_session_id::text, '')::text as interview_session_id,
  created_at,
  updated_at;

-- name: LinkCalendlyBookingJob :one
update crm_ops.appointments
set job_id = sqlc.narg(job_id)::uuid, application_id = sqlc.narg(application_id)::uuid
where id = sqlc.arg(id)::uuid::text
  and owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null
returning
  id::text,
  coalesce(event_type_id::text, '')::text as event_type_id,
  owner_profile_id,
  booker_profile_id,
  appointment_start as starts_at,
  appointment_end as ends_at,
  invitee_name,
  invitee_email,
  invitee_phone,
  invitee_notes,
  invitee_timezone,
  status,
  coalesce(manage_token, '')::text as manage_token,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  coalesce(interview_session_id::text, '')::text as interview_session_id,
  created_at,
  updated_at;

-- name: LinkCalendlyBookingInterview :one
update crm_ops.appointments
set interview_session_id = sqlc.narg(interview_session_id)::uuid
where id = sqlc.arg(id)::uuid::text
  and owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null
returning
  id::text,
  coalesce(event_type_id::text, '')::text as event_type_id,
  owner_profile_id,
  booker_profile_id,
  appointment_start as starts_at,
  appointment_end as ends_at,
  invitee_name,
  invitee_email,
  invitee_phone,
  invitee_notes,
  invitee_timezone,
  status,
  coalesce(manage_token, '')::text as manage_token,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  coalesce(interview_session_id::text, '')::text as interview_session_id,
  created_at,
  updated_at;

-- name: SetCalendlyBookingStatus :execrows
update crm_ops.appointments
set status = sqlc.arg(status), updated_at = now()
where id = sqlc.arg(id)::uuid::text
  and owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null
  and status = 'confirmed';

-- ---------------------------------------------------------------------------
-- Reminders (background worker)
-- ---------------------------------------------------------------------------

-- name: ListCalendlyUpcomingBookings :many
select
  id::text,
  coalesce(event_type_id::text, '')::text as event_type_id,
  owner_profile_id,
  booker_profile_id,
  appointment_start as starts_at,
  appointment_end as ends_at,
  invitee_name,
  invitee_email,
  invitee_phone,
  invitee_notes,
  invitee_timezone,
  status,
  coalesce(manage_token, '')::text as manage_token,
  coalesce(job_id::text, '')::text as job_id,
  coalesce(application_id::text, '')::text as application_id,
  coalesce(interview_session_id::text, '')::text as interview_session_id,
  created_at,
  updated_at
from crm_ops.appointments
where event_type_id is not null
  and status = 'confirmed'
  and appointment_start > now()
  and appointment_start <= sqlc.arg(horizon)::timestamptz
  and exists (
    select 1
    from unnest(sqlc.arg(leads)::int[]) as lead(lead_min)
    where appointments.appointment_start - make_interval(mins => lead.lead_min) <= now()
      and appointments.appointment_start - make_interval(mins => lead.lead_min) >= appointments.updated_at
      and not exists (
        select 1
        from crm_ops.calendly_booking_reminders r
        where r.booking_id = appointments.id
          and r.lead_min = lead.lead_min
      )
  )
order by appointment_start
limit 500;

-- name: ClaimCalendlyReminder :execrows
insert into crm_ops.calendly_booking_reminders (booking_id, lead_min)
values (sqlc.arg(booking_id)::uuid::text, sqlc.arg(lead_min))
on conflict (booking_id, lead_min) do nothing;

-- name: ReleaseCalendlyReminder :exec
delete from crm_ops.calendly_booking_reminders
where booking_id = sqlc.arg(booking_id)::uuid::text and lead_min = sqlc.arg(lead_min);

-- name: DeleteCalendlyRemindersForBooking :exec
delete from crm_ops.calendly_booking_reminders
where booking_id = sqlc.arg(booking_id)::uuid::text;

-- ---------------------------------------------------------------------------
-- Analytics (owner)
-- ---------------------------------------------------------------------------

-- name: CalendlyBookingStats :one
select
  count(*)::int as total,
  count(*) filter (where status = 'confirmed')::int as confirmed,
  count(*) filter (where status in ('canceled', 'cancelled'))::int as canceled,
  count(*) filter (where status = 'completed')::int as completed,
  count(*) filter (where status = 'no_show')::int as no_show,
  count(*) filter (where status = 'confirmed' and appointment_start > now())::int as upcoming,
  count(*) filter (where created_at > now() - interval '30 days')::int as last30
from crm_ops.appointments
where owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null;

-- name: CalendlyBookingsDaily :many
select
  (appointment_start at time zone sqlc.arg(tz)::text)::date as day,
  count(*)::int as count
from crm_ops.appointments
where owner_profile_id = sqlc.arg(owner_id)::uuid
  and event_type_id is not null
  and status not in ('canceled', 'cancelled')
  and appointment_start > now() - interval '30 days'
  and appointment_start < now() + interval '30 days'
group by 1
order by 1;
