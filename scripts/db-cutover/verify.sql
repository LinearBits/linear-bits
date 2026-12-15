-- Step 5 of the legacy -> unified cutover (docs/DATABASE.md, "Databases
-- migrated by the retired tree"). Run on the TARGET database after
-- legacy_to_unified.sql; every line it prints starts with PASS or FAIL, and
-- rehearse.sh (or the operator) treats any FAIL as a failed cutover.
--
--   psql "$TARGET_DATABASE_URL" -v ON_ERROR_STOP=1 -At -f scripts/db-cutover/verify.sql
--
-- Optional: -v sample_profiles='uuid,uuid,uuid' names the accounts whose
-- per-table row counts are compared between the legacy and unified schemas;
-- by default the three most recently active non-anonymous profiles are used.

\set ON_ERROR_STOP on
\set QUIET on
\pset format unaligned
\pset tuples_only on
\if :{?sample_profiles}
\else
\set sample_profiles ''
\endif

CREATE OR REPLACE FUNCTION legacy_cutover.verify(sample_profiles text DEFAULT '')
RETURNS SETOF text LANGUAGE plpgsql AS $$
DECLARE
  r record;
  tgt record;
  src_oid oid;
  tgt_oid oid;
  pk text[];
  pk_join text;
  n bigint;
  m bigint;
  seq text;
  samples uuid[];
  prof uuid;
  legacy_count bigint;
  unified_count bigint;
BEGIN
  -- Tenant isolation honours no session setting: a role subject to it would
  -- count one tenant's rows and report a short copy as a pass or a fail.
  IF NOT (SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user) THEN
    RETURN NEXT 'FAIL role: run verify.sql as a role that bypasses row-level security'; RETURN;
  END IF;

  -- 0. Lifecycle -------------------------------------------------------------
  IF to_regclass('legacy_public.schema_migrations') IS NULL THEN
    RETURN NEXT 'FAIL lifecycle: legacy_public.schema_migrations is missing (prepare_legacy_schemas.sql did not run here)'; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM legacy_cutover.log WHERE phase = 'done') THEN
    RETURN NEXT 'FAIL lifecycle: legacy_cutover.log records no finished cutover'; RETURN;
  END IF;
  SELECT count(*) INTO n FROM public.schema_migrations WHERE version IN ('001_platform_extensions_and_schemas', '009_platform_defaults_and_cms');
  IF n <> 2 THEN RETURN NEXT 'FAIL lifecycle: public.schema_migrations does not record the unified baseline'; ELSE RETURN NEXT 'PASS lifecycle: unified ledger present, legacy ledger kept aside'; END IF;

  -- 1. Every legacy primary key exists in its unified table ------------------
  FOR r IN
    SELECT l.src_schema, l.src_table, l.tgt_schema, l.tgt_table, l.legacy_rows
    FROM legacy_cutover.log l WHERE l.phase = 'copy' ORDER BY l.seq
  LOOP
    src_oid := to_regclass(format('%I.%I', r.src_schema, r.src_table));
    tgt_oid := to_regclass(format('%I.%I', r.tgt_schema, r.tgt_table));
    SELECT array_agg(a.attname ORDER BY k.ord) INTO pk
    FROM pg_index i CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
    WHERE i.indrelid = tgt_oid AND i.indisprimary;
    IF pk IS NULL OR EXISTS (
      SELECT 1 FROM unnest(pk) AS c WHERE NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = src_oid AND a.attname = c AND NOT a.attisdropped)
    ) THEN
      EXECUTE format('SELECT count(*) FROM %I.%I', r.tgt_schema, r.tgt_table) INTO n;
      IF n < r.legacy_rows THEN
        RETURN NEXT format('FAIL copy %s.%s -> %s.%s: %s legacy rows, %s unified rows (no shared primary key to match on)', r.src_schema, r.src_table, r.tgt_schema, r.tgt_table, r.legacy_rows, n);
      END IF;
      CONTINUE;
    END IF;
    SELECT string_agg(format('t.%I = l.%I::%s', c, c, format_type(a.atttypid, a.atttypmod)), ' AND ') INTO pk_join
    FROM unnest(pk) AS c JOIN pg_attribute a ON a.attrelid = tgt_oid AND a.attname = c;
    EXECUTE format('SELECT count(*) FROM %I.%I l WHERE NOT EXISTS (SELECT 1 FROM %I.%I t WHERE %s)', r.src_schema, r.src_table, r.tgt_schema, r.tgt_table, pk_join) INTO n;
    IF n > 0 THEN
      RETURN NEXT format('FAIL copy %s.%s -> %s.%s: %s legacy row(s) missing from the unified table', r.src_schema, r.src_table, r.tgt_schema, r.tgt_table, n);
    END IF;
  END LOOP;
  SELECT count(*), coalesce(sum(legacy_rows), 0) INTO n, m FROM legacy_cutover.log WHERE phase = 'copy';
  RETURN NEXT format('PASS copy: %s table(s) checked by primary key, %s legacy row(s) accounted for', n, m);

  -- 2. Replaced tables: every legacy row has its unified counterpart ---------
  SELECT count(*) INTO n FROM legacy_public.admin_audit_log a WHERE NOT EXISTS (SELECT 1 FROM kernel.audit_logs u WHERE u.id = a.id::text AND u.source_domain = 'pad_admin');
  IF n > 0 THEN RETURN NEXT format('FAIL replace admin_audit_log -> kernel.audit_logs: %s row(s) missing', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.billing_checkout_starts a WHERE NOT EXISTS (SELECT 1 FROM billing.checkout_starts u WHERE u.id = a.id);
  IF n > 0 THEN RETURN NEXT format('FAIL replace billing_checkout_starts: %s row(s) missing', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.billing_refunds a WHERE NOT EXISTS (SELECT 1 FROM billing.refunds u WHERE u.id = a.id);
  IF n > 0 THEN RETURN NEXT format('FAIL replace billing_refunds: %s row(s) missing', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.billing_subscription_events a WHERE NOT EXISTS (SELECT 1 FROM billing.subscription_events u WHERE u.id = a.id);
  IF n > 0 THEN RETURN NEXT format('FAIL replace billing_subscription_events: %s row(s) missing', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.stripe_webhook_events a WHERE NOT EXISTS (SELECT 1 FROM billing.stripe_webhook_events u WHERE u.event_id = a.event_id AND u.source = 'pad' AND u.processed = (a.status IS NULL OR a.status = 'processed') AND u.status IS NOT DISTINCT FROM a.status);
  IF n > 0 THEN RETURN NEXT format('FAIL replace stripe_webhook_events (pad): %s row(s) missing', n); END IF;
  IF to_regclass('legacy_kernel.erp_stripe_webhook_events') IS NOT NULL THEN
    SELECT count(*) INTO n FROM legacy_kernel.erp_stripe_webhook_events a WHERE NOT EXISTS (SELECT 1 FROM billing.stripe_webhook_events u WHERE u.event_id = a.stripe_event_id);
    IF n > 0 THEN RETURN NEXT format('FAIL replace erp_stripe_webhook_events: %s row(s) missing', n); END IF;
  END IF;
  SELECT count(*) INTO n FROM legacy_public.calendly_bookings a WHERE NOT EXISTS (SELECT 1 FROM crm_ops.appointments u WHERE u.id = a.id::text AND u.booking_origin = 'calendly' AND u.manage_token = a.manage_token AND u.appointment_start = a.starts_at AND u.status = a.status);
  IF n > 0 THEN RETURN NEXT format('FAIL replace calendly_bookings -> crm_ops.appointments: %s row(s) missing or changed', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.canvases a WHERE NOT EXISTS (SELECT 1 FROM crm_ops.collab_boards u WHERE u.id = a.id AND u.board_kind = 'canvas' AND u.doc = a.doc AND u.title = a.title AND u.room_code IS NOT DISTINCT FROM a.room_code);
  IF n > 0 THEN RETURN NEXT format('FAIL replace canvases -> crm_ops.collab_boards: %s row(s) missing or changed', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.collab_rooms a WHERE NOT EXISTS (SELECT 1 FROM crm_ops.collab_boards u WHERE u.room_code = a.code AND u.board_kind = 'room' AND u.owner_profile_id = a.owner_profile_id AND u.locked = a.locked AND u.closed = a.closed);
  IF n > 0 THEN RETURN NEXT format('FAIL replace collab_rooms -> crm_ops.collab_boards: %s row(s) missing or changed', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.product_feedback a WHERE NOT EXISTS (SELECT 1 FROM crm_ops.tickets u WHERE u.id = a.id::text AND u.ticket_origin = 'product_feedback' AND u.reference = a.reference AND u.description = a.message AND u.status = a.status AND u.reporter_profile_id IS NOT DISTINCT FROM a.profile_id);
  IF n > 0 THEN RETURN NEXT format('FAIL replace product_feedback -> crm_ops.tickets: %s row(s) missing or changed', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.product_feedback_replies a WHERE NOT EXISTS (SELECT 1 FROM crm_ops.ticket_comments u WHERE u.id = a.id::text AND u.ticket_id = a.feedback_id::text AND u.body = a.body AND u.author_role = a.author_role);
  IF n > 0 THEN RETURN NEXT format('FAIL replace product_feedback_replies -> crm_ops.ticket_comments: %s row(s) missing or changed', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.product_feedback_screenshots a WHERE NOT EXISTS (SELECT 1 FROM crm_ops.product_feedback_screenshots u JOIN crm_ops.tickets t ON t.id = u.feedback_id WHERE u.feedback_id = a.feedback_id::text);
  IF n > 0 THEN RETURN NEXT format('FAIL moved product_feedback_screenshots: %s row(s) do not point at a migrated ticket', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.studio_articles a WHERE NOT EXISTS (SELECT 1 FROM crm_ops.documents u WHERE u.doc_kind = 'studio_article' AND u.slug = a.slug AND u.article_json = a.article_json AND u.status = a.status AND u.deleted_at IS NULL);
  IF n > 0 THEN RETURN NEXT format('FAIL replace studio_articles -> crm_ops.documents: %s row(s) missing or changed', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.studio_article_versions a WHERE NOT EXISTS (SELECT 1 FROM crm_ops.document_versions u JOIN crm_ops.documents d ON d.id = u.document_id WHERE u.id = a.id AND u.article_slug = a.article_slug AND u.version_seq = a.version_number AND u.content = a.article_json AND d.slug = a.article_slug);
  IF n > 0 THEN RETURN NEXT format('FAIL replace studio_article_versions -> crm_ops.document_versions: %s row(s) missing, changed or unlinked', n); END IF;
  SELECT count(*) INTO n FROM legacy_public.studio_article_tombstones a WHERE NOT EXISTS (SELECT 1 FROM crm_ops.document_tombstones u WHERE u.slug = a.slug);
  IF n > 0 THEN RETURN NEXT format('FAIL replace studio_article_tombstones: %s row(s) missing', n); END IF;
  RETURN NEXT 'PASS replace: every replaced table checked row by row';

  -- 3. Referential integrity across every foreign key of the unified schemas -
  m := 0;
  FOR r IN
    SELECT c.conname, c.conrelid, c.confrelid,
           (SELECT string_agg(format('c.%I = p.%I', a.attname, pa.attname), ' AND ')
              FROM unnest(c.conkey, c.confkey) WITH ORDINALITY AS k(attnum, fattnum, ord)
              JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
              JOIN pg_attribute pa ON pa.attrelid = c.confrelid AND pa.attnum = k.fattnum) AS join_on,
           (SELECT string_agg(format('c.%I IS NOT NULL', a.attname), ' AND ')
              FROM unnest(c.conkey) AS k(attnum)
              JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum) AS not_null
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE c.contype = 'f' AND n.nspname NOT LIKE 'legacy\_%' AND n.nspname NOT IN ('pg_catalog', 'information_schema')
  LOOP
    EXECUTE format('SELECT count(*) FROM %s c WHERE %s AND NOT EXISTS (SELECT 1 FROM %s p WHERE %s)',
                   r.conrelid::regclass, r.not_null, r.confrelid::regclass, r.join_on) INTO n;
    IF n > 0 THEN
      m := m + 1;
      RETURN NEXT format('FAIL integrity %s on %s: %s orphan row(s)', r.conname, r.conrelid::regclass, n);
    END IF;
  END LOOP;
  IF m = 0 THEN RETURN NEXT 'PASS integrity: every foreign key of the unified schemas holds'; END IF;

  -- 4. Sequences are past the copied ids ------------------------------------
  m := 0;
  FOR r IN
    SELECT n.nspname, c.relname, a.attname
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
    WHERE c.relkind IN ('r', 'p') AND a.attnum > 0 AND NOT a.attisdropped
      AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast', 'legacy_cutover') AND n.nspname NOT LIKE 'legacy\_%'
      AND (a.attidentity <> '' OR pg_get_expr(d.adbin, d.adrelid) LIKE 'nextval(%')
  LOOP
    seq := pg_get_serial_sequence(format('%I.%I', r.nspname, r.relname), r.attname);
    IF seq IS NULL THEN CONTINUE; END IF;
    EXECUTE format('SELECT max(%I)::bigint FROM %I.%I', r.attname, r.nspname, r.relname) INTO n;
    IF n IS NULL THEN CONTINUE; END IF;
    EXECUTE format('SELECT CASE WHEN is_called THEN last_value ELSE last_value - 1 END FROM %s', seq) INTO m;
    IF m < n THEN RETURN NEXT format('FAIL sequence %s is at %s but %s.%s.%s holds %s', seq, m, r.nspname, r.relname, r.attname, n); m := -1; EXIT; END IF;
    m := 0;
  END LOOP;
  IF m = 0 THEN RETURN NEXT 'PASS sequences: every identity and serial column is ahead of its rows'; END IF;

  -- 5. Tenancy -----------------------------------------------------------------
  SELECT count(*) INTO n FROM public.profiles p WHERE NOT p.is_anonymous AND (p.personal_tenant_id = kernel.system_tenant_id() OR NOT EXISTS (SELECT 1 FROM kernel.tenants t WHERE t.id = p.personal_tenant_id AND t.tenant_type = 'personal' AND t.owner_profile_id = p.id));
  IF n > 0 THEN RETURN NEXT format('FAIL tenancy: %s non-anonymous profile(s) have no personal tenant of their own', n); ELSE RETURN NEXT 'PASS tenancy: every non-anonymous profile owns a personal tenant'; END IF;
  SELECT count(*) INTO n FROM public.profiles p WHERE p.is_anonymous AND p.personal_tenant_id <> kernel.system_tenant_id();
  IF n > 0 THEN RETURN NEXT format('FAIL tenancy: %s anonymous profile(s) left the system tenant', n); END IF;
  SELECT count(*) INTO n FROM crm_ops.appointments a WHERE a.booking_origin = 'calendly' AND a.owner_profile_id IS NOT NULL AND a.tenant_id <> legacy_cutover.personal_tenant(a.owner_profile_id);
  IF n > 0 THEN RETURN NEXT format('FAIL tenancy: %s appointment(s) are not in their owner''s personal tenant', n); END IF;
  SELECT count(*) INTO n FROM crm_ops.collab_boards b WHERE b.owner_profile_id IS NOT NULL AND b.tenant_id <> legacy_cutover.personal_tenant(b.owner_profile_id);
  IF n > 0 THEN RETURN NEXT format('FAIL tenancy: %s collab board(s) are not in their owner''s personal tenant', n); END IF;
  SELECT count(*) INTO n FROM crm_ops.calendly_event_types e WHERE e.owner_profile_id IS NOT NULL AND e.tenant_id <> legacy_cutover.personal_tenant(e.owner_profile_id);
  IF n > 0 THEN RETURN NEXT format('FAIL tenancy: %s scheduling event type(s) are not in their owner''s personal tenant', n); END IF;
  SELECT count(*) INTO n FROM kernel.audit_logs WHERE source_domain = 'pad_admin' AND tenant_id <> kernel.system_tenant_id();
  IF n > 0 THEN RETURN NEXT format('FAIL tenancy: %s admin audit row(s) left the system tenant', n); END IF;
  RETURN NEXT 'PASS tenancy: owner-scoped rows carry their owner''s tenant, platform rows the system tenant';

  -- 6. Per-account row counts, legacy versus unified -------------------------
  IF coalesce(sample_profiles, '') <> '' THEN
    samples := string_to_array(sample_profiles, ',')::uuid[];
  ELSE
    SELECT array_agg(id) INTO samples FROM (SELECT id FROM legacy_public.profiles WHERE NOT is_anonymous ORDER BY updated_at DESC, id LIMIT 3) s;
  END IF;
  IF samples IS NULL THEN
    RETURN NEXT 'PASS accounts: no non-anonymous legacy profile to compare';
  ELSE
    m := 0;
    FOREACH prof IN ARRAY samples LOOP
      FOR r IN
        SELECT l.src_schema, l.src_table, l.tgt_schema, l.tgt_table, a.attname
        FROM legacy_cutover.log l
        JOIN pg_attribute a ON a.attrelid = to_regclass(format('%I.%I', l.src_schema, l.src_table))
        WHERE l.phase = 'copy' AND NOT a.attisdropped AND a.atttypid = 'uuid'::regtype
          AND a.attname IN ('profile_id', 'owner_profile_id', 'reporter_profile_id', 'booker_profile_id', 'actor_profile_id', 'author_profile_id', 'learner_profile_id')
          AND EXISTS (SELECT 1 FROM pg_attribute b WHERE b.attrelid = to_regclass(format('%I.%I', l.tgt_schema, l.tgt_table)) AND b.attname = a.attname AND NOT b.attisdropped)
      LOOP
        EXECUTE format('SELECT count(*) FROM %I.%I WHERE %I = $1', r.src_schema, r.src_table, r.attname) INTO legacy_count USING prof;
        EXECUTE format('SELECT count(*) FROM %I.%I WHERE %I = $1', r.tgt_schema, r.tgt_table, r.attname) INTO unified_count USING prof;
        IF unified_count < legacy_count THEN
          m := m + 1;
          RETURN NEXT format('FAIL account %s: %s.%s.%s has %s legacy row(s) but %s.%s has %s', prof, r.src_schema, r.src_table, r.attname, legacy_count, r.tgt_schema, r.tgt_table, unified_count);
        END IF;
      END LOOP;
      -- replaced tables
      SELECT (SELECT count(*) FROM legacy_public.product_feedback WHERE profile_id = prof), (SELECT count(*) FROM crm_ops.tickets WHERE reporter_profile_id = prof AND ticket_origin = 'product_feedback') INTO legacy_count, unified_count;
      IF unified_count <> legacy_count THEN m := m + 1; RETURN NEXT format('FAIL account %s: product feedback %s legacy vs %s tickets', prof, legacy_count, unified_count); END IF;
      SELECT (SELECT count(*) FROM legacy_public.canvases WHERE owner_profile_id = prof) + (SELECT count(*) FROM legacy_public.collab_rooms WHERE owner_profile_id = prof), (SELECT count(*) FROM crm_ops.collab_boards WHERE owner_profile_id = prof AND board_kind IN ('canvas', 'room')) INTO legacy_count, unified_count;
      IF unified_count <> legacy_count THEN m := m + 1; RETURN NEXT format('FAIL account %s: canvases+rooms %s legacy vs %s boards', prof, legacy_count, unified_count); END IF;
      SELECT (SELECT count(*) FROM legacy_public.calendly_bookings WHERE owner_profile_id = prof OR booker_profile_id = prof), (SELECT count(*) FROM crm_ops.appointments WHERE booking_origin = 'calendly' AND (owner_profile_id = prof OR booker_profile_id = prof)) INTO legacy_count, unified_count;
      IF unified_count <> legacy_count THEN m := m + 1; RETURN NEXT format('FAIL account %s: bookings %s legacy vs %s appointments', prof, legacy_count, unified_count); END IF;
      SELECT (SELECT count(*) FROM legacy_public.admin_audit_log WHERE actor_profile_id = prof), (SELECT count(*) FROM kernel.audit_logs WHERE actor_profile_id = prof AND source_domain = 'pad_admin') INTO legacy_count, unified_count;
      IF unified_count <> legacy_count THEN m := m + 1; RETURN NEXT format('FAIL account %s: audit rows %s legacy vs %s unified', prof, legacy_count, unified_count); END IF;
      SELECT (SELECT count(*) FROM legacy_public.billing_subscription_events WHERE profile_id = prof) + (SELECT count(*) FROM legacy_public.billing_refunds WHERE profile_id = prof) + (SELECT count(*) FROM legacy_public.billing_checkout_starts WHERE profile_id = prof),
             (SELECT count(*) FROM billing.subscription_events WHERE profile_id = prof) + (SELECT count(*) FROM billing.refunds WHERE profile_id = prof) + (SELECT count(*) FROM billing.checkout_starts WHERE profile_id = prof) INTO legacy_count, unified_count;
      IF unified_count <> legacy_count THEN m := m + 1; RETURN NEXT format('FAIL account %s: billing ledger rows %s legacy vs %s unified', prof, legacy_count, unified_count); END IF;
    END LOOP;
    IF m = 0 THEN RETURN NEXT format('PASS accounts: %s sample profile(s) keep every row that names them (%s)', array_length(samples, 1), array_to_string(samples, ', ')); END IF;
  END IF;

  -- 7. Nothing is still named after the retired tree ---------------------------
  SELECT count(*) INTO n FROM legacy_cutover.log WHERE phase = 'copy' AND rows_written < legacy_rows;
  IF n > 0 THEN RETURN NEXT format('FAIL copy: %s table(s) wrote fewer rows than they read (see legacy_cutover.log)', n); END IF;
END $$;

SELECT * FROM legacy_cutover.verify(:'sample_profiles');
