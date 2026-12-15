-- The content seed refreshes a built-in item only while no editorial revision
-- exists for it, so Content Studio edits are never overwritten. The revision
-- trigger, though, recorded every UPDATE as 'updated': the seed's own writes and
-- embedding refreshes included. After one such write an item never took a source
-- fix again. Source-pipeline writes now record 'source-sync' (the seed and the
-- pack catalog set linearbits.content_writer = 'source' in their transaction),
-- and updates that change only derived columns record nothing.

alter table public.content_item_revisions
  drop constraint if exists content_item_revisions_action_check;
alter table public.content_item_revisions
  add constraint content_item_revisions_action_check
  check (action = any (array['created', 'updated', 'published', 'unpublished', 'source-sync']));

create or replace function public.record_content_item_revision() returns trigger
  language plpgsql
  as $$
declare
  derived constant text[] := array[
    'updated_at', 'embedding', 'embedding_model', 'embedding_dimensions', 'embedding_skipped_at'
  ];
  revision_action text;
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - derived) = (to_jsonb(old) - derived) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    revision_action := 'created';
  elsif coalesce(current_setting('linearbits.content_writer', true), '') = 'source' then
    revision_action := 'source-sync';
  elsif old.published_at is null and new.published_at is not null then
    revision_action := 'published';
  elsif old.published_at is not null and new.published_at is null then
    revision_action := 'unpublished';
  else
    revision_action := 'updated';
  end if;

  insert into public.content_item_revisions (item_id, content_version, action, snapshot)
  values (new.id, new.content_version, revision_action, to_jsonb(new));
  return new;
end
$$;

-- Earlier 'updated' revisions that changed no authored column (embedding
-- refreshes, no-op rewrites) are reclassified, so they stop blocking source
-- fixes. Revisions the old trigger wrote for real seed edits cannot be told
-- apart from studio edits and stay 'updated'; docs/DATABASE.md describes how an
-- operator reviews them.
with ordered as (
  select
    id,
    action,
    snapshot - array['updated_at', 'embedding', 'embedding_model', 'embedding_dimensions', 'embedding_skipped_at'] as body,
    lag(snapshot - array['updated_at', 'embedding', 'embedding_model', 'embedding_dimensions', 'embedding_skipped_at'])
      over (partition by item_id order by created_at, id) as previous_body
  from public.content_item_revisions
)
update public.content_item_revisions as revisions
   set action = 'source-sync'
  from ordered
 where revisions.id = ordered.id
   and ordered.action = 'updated'
   and ordered.previous_body is not null
   and ordered.body = ordered.previous_body;
