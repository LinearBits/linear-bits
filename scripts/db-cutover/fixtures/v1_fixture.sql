-- Synthetic v1 fixture exercising every schema split, rename, and edge case
-- for the v1 -> v2 cutover rehearsal.
--
--   psql "$V1_DATABASE_URL" -v ON_ERROR_STOP=1 -v owner_email="$PLATFORM_ADMIN_EMAIL" -f scripts/db-cutover/fixtures/v1_fixture.sql

\set ON_ERROR_STOP on
\if :{?owner_email}
\else
\set owner_email 'platform-admin@linearbits.com'
\endif

BEGIN;

-- 1. Global identity profiles (owner, regular member, anonymous guest) ------
INSERT INTO public.profiles (
  id, session_token, display_name, avatar_seed, is_anonymous, xp, personal_room_code,
  email, is_admin, admin_role, admin_modules, plan_id, subscription_status,
  stripe_customer_id, account_status, email_verified_at, registered_at, created_at, updated_at
) VALUES
  ('11111111-1111-4111-8111-111111111111', 'sess-v1-owner', 'Platform Owner', 'owner', false, 500, 'OWNRM1',
   :'owner_email', true, 'owner', '{"studio":true}'::jsonb, 'pro', 'active',
   'cus_v1_owner', 'active', now() - interval '90 days', now() - interval '90 days', now() - interval '90 days', now()),
  ('22222222-2222-4222-8222-222222222222', 'sess-v1-maya', 'Maya Member', 'maya', false, 250, 'MAYARM',
   'maya.member@example.com', false, NULL, '{}'::jsonb, 'free', 'none',
   NULL, 'active', now() - interval '30 days', now() - interval '30 days', now() - interval '30 days', now()),
  ('33333333-3333-4333-8333-333333333333', 'sess-v1-guest', 'Anon Guest', 'guest', true, 10, NULL,
   NULL, false, NULL, '{}'::jsonb, 'free', 'none',
   NULL, 'active', NULL, NULL, now() - interval '2 days', now());

-- 2. ERP tenant with OIDC secret, company, workspace members (UUID + non-UUID legacy id), roles, and FK child --
INSERT INTO kernel.tenants (
  id, name, code, tenant_type, owner_profile_id, oidc_enabled, oidc_provider_label,
  oidc_issuer, oidc_client_id, oidc_client_secret_enc
) VALUES (
  '99999999-1111-4999-8999-999999999999', 'Acme Retail Co', 'acme-retail', 'organization',
  '22222222-2222-4222-8222-222222222222', true, 'Okta',
  'https://acme.okta.com', 'client-acme', 'enc:v1:oidc-secret-payload'
);

INSERT INTO kernel.companies (id, tenant_id, name, code, currency)
VALUES ('comp-acme-1', '99999999-1111-4999-8999-999999999999', 'Acme Retail HQ', 'ACME', 'USD');

INSERT INTO kernel.roles (id, tenant_id, company_id, name, base_role_type)
VALUES ('role-acme-mgr', '99999999-1111-4999-8999-999999999999', 'comp-acme-1', 'Manager', 'admin');

-- Include one canonical-UUID member linked to pad_profile_id AND one non-UUID legacy text id member.
INSERT INTO kernel.users (id, tenant_id, email, full_name, status, pad_profile_id, default_tenant_id, default_company_id, developer_mode)
VALUES
  ('aaaaaaaa-1111-4aaa-8aaa-111111111111', '99999999-1111-4999-8999-999999999999',
   'maya.member@example.com', 'Maya Member', 'active', '22222222-2222-4222-8222-222222222222',
   '99999999-1111-4999-8999-999999999999', 'comp-acme-1', true),
  ('usr_legacy_staff_1', '99999999-1111-4999-8999-999999999999',
   'cashier@acme.example.com', 'Acme Cashier', 'active', NULL,
   '99999999-1111-4999-8999-999999999999', 'comp-acme-1', false);

INSERT INTO kernel.user_roles (id, company_id, tenant_id, role_id, role_type, auth_user_id, is_default, is_active, status)
VALUES
  ('ur_legacy_1', 'comp-acme-1', '99999999-1111-4999-8999-999999999999', 'role-acme-mgr', 'admin', 'usr_legacy_staff_1', true, true, 'active');

INSERT INTO kernel.company_api_keys (id, tenant_id, company_id, name, key_prefix, key_hash, created_by)
VALUES ('key-acme-1', '99999999-1111-4999-8999-999999999999', 'comp-acme-1', 'POS Key', 'lb_live_', 'hash1', 'usr_legacy_staff_1');

-- 3. ML prediction & Automation join tables needing tenant_id ---------------
INSERT INTO ml.predictions (id, task, tenant_id, company_id, entity_type, entity_id, value, score, payload)
OVERRIDING SYSTEM VALUE
VALUES (101, 'demand_forecast', '99999999-1111-4999-8999-999999999999', 'comp-acme-1', 'product', 'sku-1', 42.5, 0.91, '{}'::jsonb);

INSERT INTO automation.workflows (id, tenant_id, company_id, name, enabled, data, created_by)
VALUES ('wf-acme-1', '99999999-1111-4999-8999-999999999999', 'comp-acme-1', 'Low stock alert', true, '{"nodes":[]}'::jsonb, 'usr_legacy_staff_1');

INSERT INTO automation.workflow_tags (id, tenant_id, company_id, name)
VALUES ('wftag-1', '99999999-1111-4999-8999-999999999999', 'comp-acme-1', 'ops');

INSERT INTO automation.workflows_tags_mapping (workflow_id, tag_id)
VALUES ('wf-acme-1', 'wftag-1');

INSERT INTO automation.workflow_executions (id, tenant_id, company_id, workflow_id, status, mode)
VALUES ('wfexec-1', '99999999-1111-4999-8999-999999999999', 'comp-acme-1', 'wf-acme-1', 'success', 'manual');

INSERT INTO automation.workflow_execution_data (execution_id, data, workflow_data)
VALUES ('wfexec-1', '{}', '{"nodes":[]}'::jsonb);

-- 4. Split pillar tables: BOTH Pad side AND ERP side ------------------------
-- 4a. Tickets & comments
INSERT INTO crm_ops.tickets (
  id, company_id, tenant_id, ticket_origin, reference, reporter_profile_id, kind, severity,
  subject, description, status, priority, app
) VALUES
  ('tix-pad-fb-1', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   'product_feedback', 'FB-V1-001', '22222222-2222-4222-8222-222222222222', 'bug', 'high',
   'Graph edge clipping', 'Zoomed edges clip slightly.', 'new', 'normal', 'pad'),
  ('tix-erp-sup-1', 'comp-acme-1', '99999999-1111-4999-8999-999999999999',
   'erp', 'ERP-TIX-1', NULL, 'support', 'medium',
   'Printer offline', 'Receipt printer needs reset.', 'open', 'normal', 'erp');

INSERT INTO crm_ops.ticket_comments (id, company_id, tenant_id, ticket_id, author_role, author_name, body)
VALUES
  ('tc-pad-1', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'tix-pad-fb-1', 'operator', 'Owner', 'Queued for patch.'),
  ('tc-erp-1', 'comp-acme-1', '99999999-1111-4999-8999-999999999999', 'tix-erp-sup-1', 'operator', 'Acme Tech', 'Checking USB port.');

INSERT INTO crm_ops.product_feedback_screenshots (feedback_id, mime, width, height, bytes, data)
VALUES ('tix-pad-fb-1', 'image/png', 1, 1, 4, '\x89504e47');

-- 4b. Appointments
INSERT INTO crm_ops.calendly_event_types (id, tenant_id, owner_profile_id, public_token, title, duration_minutes)
VALUES ('eeeeeeee-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
        '22222222-2222-4222-8222-222222222222', 'v1-tok-mock', 'System Design Mock', 45);

INSERT INTO crm_ops.appointments (
  id, company_id, tenant_id, booking_origin, event_type_id, owner_profile_id, booker_profile_id,
  appointment_start, appointment_end, invitee_name, invitee_email, status, manage_token
) VALUES
  ('appt-collab-1', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   'calendly', 'eeeeeeee-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
   '33333333-3333-4333-8333-333333333333', now() + interval '1 day', now() + interval '1 day 45 minutes',
   'Guest Invitee', 'guest@example.com', 'confirmed', 'mgr-tok-v1-1'),
  ('appt-erp-1', 'comp-acme-1', '99999999-1111-4999-8999-999999999999',
   'erp', NULL, NULL, NULL,
   now() + interval '2 days', now() + interval '2 days 30 minutes',
   'Walk-in Fitting', 'customer@example.com', 'scheduled', NULL);

INSERT INTO crm_ops.calendly_booking_reminders (tenant_id, booking_id, lead_min)
VALUES ('00000000-0000-4000-8000-000000000001', 'appt-collab-1', 60);

-- 4c. Documents -> learn.articles vs erp.documents
INSERT INTO crm_ops.documents (
  id, tenant_id, company_id, title, status, doc_kind, slug, subtitle, author_profile_id, author_id, article_json
) VALUES
  ('doc-learn-1', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   'Sliding Window Notes', 'published', 'studio_article', 'sliding-window-v1', 'Shrink when invalid',
   '11111111-1111-4111-8111-111111111111', NULL, '{"blocks":[]}'::jsonb),
  ('doc-erp-1', '99999999-1111-4999-8999-999999999999', 'comp-acme-1',
   'Opening Cash SOP', 'published', 'playbook', NULL, '',
   NULL, 'usr_legacy_staff_1', '{}'::jsonb);

INSERT INTO crm_ops.document_versions (id, document_id, version_number, tenant_id, company_id, article_slug, version_seq, version_label, status, title, content)
VALUES
  ('dv-learn-1', 'doc-learn-1', '1', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'sliding-window-v1', 1, 'v1', 'published', 'Sliding Window Notes', '{"blocks":[]}'::jsonb),
  ('dv-erp-1', 'doc-erp-1', '1', '99999999-1111-4999-8999-999999999999', 'comp-acme-1', NULL, 1, 'v1', 'published', 'Opening Cash SOP', '{}'::jsonb);

INSERT INTO crm_ops.document_tombstones (tenant_id, slug)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'old-learn-article'),
  ('99999999-1111-4999-8999-999999999999', 'old-erp-sop');

-- 4d. Audit logs & Notifications -> platform.* vs erp.*
INSERT INTO kernel.audit_logs (id, company_id, tenant_id, source_domain, actor_profile_id, actor_email, actor_role, action, resource, record_id, summary)
VALUES
  ('44444444-1111-4444-8444-111111111111', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   'pad_admin', '11111111-1111-4111-8111-111111111111', :'owner_email', 'owner', 'config.update', 'site_config', 'home', 'Updated banner'),
  ('erp-audit-txt-1', 'comp-acme-1', '99999999-1111-4999-8999-999999999999',
   'erp', NULL, 'cashier@acme.example.com', 'admin', 'invoice.post', 'invoices', 'inv-1', 'Posted invoice');

INSERT INTO kernel.notifications (id, tenant_id, company_id, profile_id, source_module, event_type, dedupe_key, title, message)
VALUES
  ('55555555-1111-4555-8555-111111111111', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001',
   '22222222-2222-4222-8222-222222222222', 'interview', 'booking.confirmed', 'notif-pad-1', 'Mock interview confirmed', 'Tomorrow at 10:00 UTC'),
  ('erp-notif-1', '99999999-1111-4999-8999-999999999999', 'comp-acme-1',
   NULL, 'erp', 'stock.low', NULL, 'Low inventory', 'SKU-1 below reorder point');

-- 5. Video & Jobs tables in public / linear_job ----------------------------
INSERT INTO public.youtube_scripts (id, title, difficulty, is_bookmarked)
VALUES ('yt-script-1', 'Two Pointers Episode', 'Intermediate', true);

INSERT INTO public.youtube_studio_resources (id, name, url, lane, summary, sort_order)
VALUES ('yt-res-1', 'Visualgo', 'https://visualgo.net', 'ideas', 'Algorithm visualizations', 1);

INSERT INTO public.voice_profiles (id, owner_key, name, sample_path)
VALUES ('66666666-1111-4666-8666-111111111111', '22222222-2222-4222-8222-222222222222', 'Studio Voice', '/tmp/sample.wav');

INSERT INTO linear_job.resumes (id, owner_profile_id, title)
VALUES ('77777777-1111-4777-8777-111111111111', '22222222-2222-4222-8222-222222222222', 'Staff Engineer CV');

COMMIT;
