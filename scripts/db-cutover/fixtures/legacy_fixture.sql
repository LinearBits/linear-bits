-- Synthetic member data for the cutover rehearsal, written in the LEGACY
-- schema (the tree before 2026-11-30) on top of the legacy seeds. It touches
-- every table the unified tree replaced or moved, plus the learning, jobs and
-- billing rows that keep their name, so verify.sql has something to count for
-- each mapping. Nothing here is real: three accounts (the platform owner at the
-- configured address, a member, a guest) and a handful of rows each.
--
--   psql "$LEGACY_DATABASE_URL" -v ON_ERROR_STOP=1 -v owner_email="$PLATFORM_ADMIN_EMAIL" -f scripts/db-cutover/fixtures/legacy_fixture.sql

\set ON_ERROR_STOP on
\if :{?owner_email}
\else
\set owner_email 'owner@linearbits.com'
\endif

BEGIN;

-- Accounts ------------------------------------------------------------------
INSERT INTO public.profiles (id, display_name, avatar_seed, is_anonymous, email, is_admin, admin_role, account_status, email_verified_at, registered_at, plan_id, subscription_status, created_at, updated_at)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'Platform Owner', 'owner', false, :'owner_email', true, 'owner', 'active', now() - interval '400 days', now() - interval '400 days', 'pro', 'active', now() - interval '400 days', now() - interval '1 day'),
  ('22222222-2222-4222-8222-222222222222', 'Maya Member', 'maya', false, 'maya.member@example.com', false, NULL, 'active', now() - interval '90 days', now() - interval '90 days', 'free', 'none', now() - interval '90 days', now() - interval '2 hours'),
  ('33333333-3333-4333-8333-333333333333', 'Guest', 'guest', true, NULL, false, NULL, 'active', NULL, NULL, 'free', 'none', now() - interval '3 days', now() - interval '3 days');

-- Learning (kept tables) ----------------------------------------------------
INSERT INTO public.problem_progress (profile_id, problem_id)
SELECT '22222222-2222-4222-8222-222222222222', p.id FROM public.problems p ORDER BY p.id LIMIT 3;
INSERT INTO public.learning_notes (profile_id, item_id)
SELECT '22222222-2222-4222-8222-222222222222', i.id FROM public.items i WHERE i.published_at IS NOT NULL ORDER BY i.id LIMIT 2;
INSERT INTO public.lesson_reads (profile_id, item_id)
SELECT '22222222-2222-4222-8222-222222222222', i.id FROM public.items i WHERE i.published_at IS NOT NULL ORDER BY i.id LIMIT 2;
INSERT INTO public.learning_xp_events (profile_id, earned_on, amount, source)
VALUES ('22222222-2222-4222-8222-222222222222', current_date - 1, 25, 'problem'),
       ('22222222-2222-4222-8222-222222222222', current_date, 10, 'lesson');

-- Jobs and résumés (kept tables) ---------------------------------------------
INSERT INTO linear_job.jobtrace_jobs (id, company_id, external_id, title)
SELECT 'aaaaaaaa-0000-4000-8000-000000000001', c.id, 'fixture-job-1', 'Backend Engineer' FROM linear_job.jobtrace_companies c ORDER BY c.id LIMIT 1;
INSERT INTO linear_job.resumes (id, owner_profile_id)
VALUES ('aaaaaaaa-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222');
INSERT INTO linear_job.jobtrace_applications (id, profile_id, job_id, resume_id, job_title, job_company)
VALUES ('aaaaaaaa-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222', 'aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'Backend Engineer', 'Fixture Co');

-- Collaboration (replaced: canvases + collab_rooms -> crm_ops.collab_boards) --
INSERT INTO public.canvases (id, owner_profile_id, room_code, title, doc, room_code_minted, created_at, updated_at)
VALUES ('bbbbbbbb-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'CANVAS01', 'Two pointers sketch', '{"nodes":[{"id":"n1","text":"left"},{"id":"n2","text":"right"}]}', true, now() - interval '20 days', now() - interval '19 days'),
       ('bbbbbbbb-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', NULL, 'Roadmap', '{"nodes":[]}', false, now() - interval '5 days', now() - interval '5 days');
INSERT INTO public.collab_rooms (code, owner_profile_id, locked, closed, created_at, updated_at)
VALUES ('ROOMFIX1', '22222222-2222-4222-8222-222222222222', true, false, now() - interval '10 days', now() - interval '9 days');
INSERT INTO public.collab_room_bans (code, profile_id)
VALUES ('ROOMFIX1', '33333333-3333-4333-8333-333333333333');

-- Feedback (replaced: product_feedback -> crm_ops.tickets) --------------------
INSERT INTO public.product_feedback (id, reference, profile_id, kind, severity, subject, message, status, priority, app, context, created_at, updated_at)
VALUES ('cccccccc-0000-4000-8000-000000000001', 'FB-FIXTURE-1', '22222222-2222-4222-8222-222222222222', 'bug', 'high', 'Canvas loses strokes', 'Drawing fast drops the last stroke on the shared canvas.', 'new', 'normal', 'pad', '{"route":"/collab"}', now() - interval '8 days', now() - interval '8 days');
INSERT INTO public.product_feedback (id, reference, profile_id, kind, severity, subject, message, status, priority, app, resolved_at, resolved_by, resolution, created_at, updated_at)
VALUES ('cccccccc-0000-4000-8000-000000000002', 'FB-FIXTURE-2', '22222222-2222-4222-8222-222222222222', 'idea', '', 'Dark mode for the Dojo', 'The Dojo pages stay bright at night.', 'resolved', 'low', 'pad', now() - interval '2 days', '11111111-1111-4111-8111-111111111111', 'Shipped with the November theme refresh.', now() - interval '30 days', now() - interval '2 days');
INSERT INTO public.product_feedback_replies (id, feedback_id, author_role, author_profile_id, author_name, body, created_at)
VALUES ('cccccccc-0000-4000-8000-000000000011', 'cccccccc-0000-4000-8000-000000000001', 'operator', '11111111-1111-4111-8111-111111111111', 'Platform Owner', 'Thanks, reproduced on Safari; fix is on the way.', now() - interval '7 days'),
       ('cccccccc-0000-4000-8000-000000000012', 'cccccccc-0000-4000-8000-000000000001', 'reporter', '22222222-2222-4222-8222-222222222222', 'Maya Member', 'Great, it is Safari 18 on a MacBook Air.', now() - interval '6 days');
INSERT INTO public.product_feedback_screenshots (feedback_id, mime, width, height, bytes, data)
VALUES ('cccccccc-0000-4000-8000-000000000001', 'image/png', 1, 1, 4, '\x89504e47');
INSERT INTO public.feedback_saved_replies (title, body)
VALUES ('Reproduced', 'Thanks, we reproduced it and are working on a fix.');

-- Studio articles (replaced: studio_articles -> crm_ops.documents) -----------
INSERT INTO public.studio_articles (slug, title, subtitle, status, category, difficulty, pattern, read_minutes, featured, summary, invariant, active_version_number, tags_json, article_json, review_notes, published_at, created_by_user_id, created_at, updated_at)
VALUES ('two-pointer-field-notes', 'Two-pointer field notes', 'When the ends walk inward', 'published', 'Patterns', 'Intermediate', 'two-pointers', 6, true, 'Why two pointers meet in the middle.', 'left <= right', 2, '["patterns","arrays"]', '{"doc":{"type":"doc","content":[{"type":"paragraph","text":"v2 body"}]}}', 'Reviewed by the owner.', now() - interval '15 days', '11111111-1111-4111-8111-111111111111', now() - interval '40 days', now() - interval '15 days');
INSERT INTO public.studio_article_versions (id, article_slug, version_number, version_label, status, title, article_json, notes, created_by_user_id, created_at)
VALUES ('two-pointer-field-notes-v1', 'two-pointer-field-notes', 1, 'v1', 'unpublished', 'Two-pointer field notes', '{"doc":{"type":"doc","content":[{"type":"paragraph","text":"v1 body"}]}}', 'first draft', '11111111-1111-4111-8111-111111111111', now() - interval '40 days'),
       ('two-pointer-field-notes-v2', 'two-pointer-field-notes', 2, 'v2', 'published', 'Two-pointer field notes', '{"doc":{"type":"doc","content":[{"type":"paragraph","text":"v2 body"}]}}', 'published', '11111111-1111-4111-8111-111111111111', now() - interval '15 days');
INSERT INTO public.studio_article_tombstones (slug, deleted_at)
VALUES ('retired-article', now() - interval '60 days');

-- Scheduling (replaced: calendly_bookings -> crm_ops.appointments; the rest moves)
INSERT INTO public.calendly_event_types (id, owner_profile_id, public_token, title, description, duration_minutes)
VALUES ('dddddddd-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'tok-fixture-mock-interview', 'Mock interview', 'A 45 minute mock interview.', 45);
INSERT INTO public.calendly_bookings (id, event_type_id, owner_profile_id, booker_profile_id, starts_at, ends_at, invitee_name, invitee_email, invitee_phone, invitee_notes, invitee_timezone, status, manage_token, created_at, updated_at)
VALUES ('dddddddd-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333', now() + interval '3 days', now() + interval '3 days 45 minutes', 'Sam Candidate', 'sam.candidate@example.com', '', 'Graph problems please.', 'Europe/Berlin', 'confirmed', 'manage-fixture-1', now() - interval '1 day', now() - interval '1 day');
INSERT INTO public.calendly_booking_reminders (booking_id, lead_min)
VALUES ('dddddddd-0000-4000-8000-000000000002', 60);
INSERT INTO public.interview_sessions (id, owner_profile_id, guest_token, title, calendly_booking_id)
VALUES ('dddddddd-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222', 'guest-fixture-1', 'Mock interview with Sam', 'dddddddd-0000-4000-8000-000000000002');

-- Platform ops (replaced: admin_audit_log -> kernel.audit_logs) ---------------
INSERT INTO public.admin_audit_log (actor_profile_id, actor_email, actor_role, action, resource, record_id, summary, before, after, ip, user_agent, request_id, created_at)
VALUES ('11111111-1111-4111-8111-111111111111', :'owner_email', 'owner', 'plan.update', 'billing.plans', 'pro', 'Raised the monthly price', '{"cents":1500}', '{"cents":1700}', '127.0.0.1', 'rehearsal', 'req-fixture-1', now() - interval '12 days'),
       ('11111111-1111-4111-8111-111111111111', :'owner_email', 'owner', 'feedback.resolve', 'product_feedback', 'cccccccc-0000-4000-8000-000000000002', 'Resolved the dark mode request', NULL, NULL, '127.0.0.1', 'rehearsal', 'req-fixture-2', now() - interval '2 days');

-- Billing ledgers (replaced: public.billing_* -> billing.*) -------------------
INSERT INTO public.billing_checkout_starts (profile_id, plan_id, interval, price_book, created_at)
VALUES ('22222222-2222-4222-8222-222222222222', 'pro', 'month', 'standard', now() - interval '45 days');
INSERT INTO public.billing_subscription_events (profile_id, status, previous_status, plan_id, previous_plan, stripe_subscription_id, created_at)
VALUES ('22222222-2222-4222-8222-222222222222', 'active', 'none', 'pro', 'free', 'sub_fixture_1', now() - interval '45 days');
INSERT INTO public.billing_refunds (profile_id, stripe_charge_id, stripe_refund_id, stripe_customer_id, amount_cents, currency, reason, note, status, actor_profile_id, actor_email, created_at)
VALUES ('22222222-2222-4222-8222-222222222222', 'ch_fixture_1', 're_fixture_1', 'cus_fixture_1', 1700, 'usd', 'requested_by_customer', 'Charged twice', 'succeeded', '11111111-1111-4111-8111-111111111111', :'owner_email', now() - interval '40 days');
INSERT INTO public.stripe_webhook_events (event_id, event_type, processed_at, payload, status)
VALUES ('evt_fixture_pad_1', 'invoice.paid', now() - interval '45 days', '{"id":"evt_fixture_pad_1"}', 'processed'),
       ('evt_fixture_pad_legacy', 'invoice.paid', now() - interval '60 days', '{"id":"evt_fixture_pad_legacy"}', NULL);
INSERT INTO kernel.erp_stripe_webhook_events (id, stripe_event_id, event_type, tenant_id, processed, payload, received_at, processed_at)
SELECT 'erp-evt-fixture-1', 'evt_fixture_erp_1', 'checkout.session.completed', t.id, true, '{"id":"evt_fixture_erp_1"}', now() - interval '20 days', now() - interval '20 days'
FROM kernel.tenants t ORDER BY t.created_at LIMIT 1;

-- Notifications (moved: public.notification_* -> kernel.notification_*) -------
INSERT INTO public.notification_email_outbox (profile_id, workspace, event, dedupe_key, to_address, subject, body_text, cadence, scheduled_for)
VALUES ('22222222-2222-4222-8222-222222222222', 'candidate', 'review_reminder', 'fixture-review-reminder-1', 'maya.member@example.com', 'Three cards are due', 'Your spaced review has three cards waiting.', 'daily', now() - interval '1 hour');
INSERT INTO public.notification_preferences (profile_id, workspace, event, channel, cadence, enabled, timezone)
VALUES ('22222222-2222-4222-8222-222222222222', 'candidate', 'review_reminder', 'email', 'daily', true, 'Europe/Berlin');

COMMIT;
