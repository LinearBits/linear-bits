-- Migration: 20261215050921_pad_scrub_erased_orbit_comment_words.sql
-- Created by `npm run new-migration -- pad_scrub_erased_orbit_comment_words`
--
-- Account erasure took an erased learner's comments down (orbit_comments.
-- profile_id = null, deleted_at set) but kept their words, which the community
-- console's "deleted" list still showed. Moderating a comment also copied it,
-- the author's address, display name and words included, into the audit row
-- (kernel.audit_logs before_json and after_json.comment, resource
-- 'orbit_comments'), and the audit scrub only reached rows the person wrote as
-- an actor. Erasure now overwrites both (learning/orbit and identity/profile
-- privacy plans); this applies the same scrub to the accounts erased before.
--
-- Which comments: profile ids are never deleted by erasure (the profiles row is
-- anonymised in place; the guest purge deletes it only after the plan ran), and
-- the plan always sets deleted_at with the null, so profile_id is null and
-- deleted_at is not null is an erased author. A comment moderators removed from
-- a living author keeps its profile_id and is left alone. An account erased
-- before the orbit rule existed still links its comments to the anonymised
-- profile (both erasure paths leave is_anonymous, no address, 'Deleted user'
-- and a suspension), so those are taken down here first.

SET LOCAL search_path TO public, kernel;

UPDATE public.orbit_comments c
   SET profile_id = NULL, deleted_at = coalesce(c.deleted_at, now())
  FROM public.profiles p
 WHERE p.id = c.profile_id
   AND p.is_anonymous
   AND p.email IS NULL
   AND p.display_name = 'Deleted user'
   AND p.account_status = 'suspended';

UPDATE kernel.audit_logs a
   SET before_json = CASE WHEN jsonb_typeof(a.before_json) = 'object'
                          THEN a.before_json - '{authorEmail,authorName,body}'::text[]
                          ELSE a.before_json END,
       after_json = CASE WHEN jsonb_typeof(a.after_json -> 'comment') = 'object'
                         THEN jsonb_set(a.after_json, '{comment}',
                                        (a.after_json -> 'comment') - '{authorEmail,authorName,body}'::text[])
                         ELSE a.after_json END
 WHERE a.resource = 'orbit_comments'
   AND (a.before_json ?| '{authorEmail,authorName,body}'::text[]
        OR a.after_json -> 'comment' ?| '{authorEmail,authorName,body}'::text[])
   AND (
     EXISTS (SELECT 1 FROM public.orbit_comments c
              WHERE c.id::text = a.record_id
                AND c.profile_id IS NULL
                AND c.deleted_at IS NOT NULL)
     OR EXISTS (SELECT 1
                  FROM (VALUES (a.before_json ->> 'profileId'),
                               (a.after_json #>> '{comment,profileId}')) AS author(id)
                 WHERE author.id IS NOT NULL
                   AND NOT EXISTS (SELECT 1 FROM public.profiles p
                                    WHERE p.id::text = author.id
                                      AND (NOT coalesce(p.is_anonymous, false)
                                           OR p.email IS NOT NULL
                                           OR p.display_name IS DISTINCT FROM 'Deleted user'
                                           OR p.account_status IS DISTINCT FROM 'suspended')))
   );

UPDATE public.orbit_comments
   SET body = '[erased]'
 WHERE profile_id IS NULL
   AND deleted_at IS NOT NULL
   AND body <> '[erased]';
