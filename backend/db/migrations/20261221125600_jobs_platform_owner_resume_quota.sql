CREATE FUNCTION linear_job.resume_source_limit(owner_id uuid) RETURNS integer
    LANGUAGE sql STABLE
    SET search_path = pg_catalog, pg_temp
    AS $$
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = owner_id
      AND p.admin_role = 'owner'
      AND p.account_status = 'active'
      AND NOT p.is_anonymous
  ) THEN 20 ELSE 4 END;
$$;

CREATE OR REPLACE FUNCTION linear_job.enforce_resume_source_limit() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
declare
  source_limit integer;
begin
  if new.deleted_at is not null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.deleted_at is null then
      return new;
    end if;
  end if;
  perform pg_advisory_xact_lock(
    hashtextextended('linear_job.resume_quota:' || new.owner_profile_id::text, 0)
  );
  source_limit := linear_job.resume_source_limit(new.owner_profile_id);
  if (
    select count(*)
    from linear_job.resumes
    where owner_profile_id = new.owner_profile_id
      and deleted_at is null
      and id <> new.id
  ) >= source_limit then
    raise exception using
      errcode = 'P0001',
      message = 'resume_limit_reached',
      detail = format('A profile may store at most %s source resumes.', source_limit);
  end if;
  return new;
end;
$$;
