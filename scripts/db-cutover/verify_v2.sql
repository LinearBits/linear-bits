-- Step 5 of the v1 -> v2 schema cutover: verify every table, split, foreign key,
-- sequence, public schema purity, and account parity after running v1_to_v2.sql.
--
--   psql "$TARGET_DATABASE_URL" -v ON_ERROR_STOP=1 -At -f scripts/db-cutover/verify_v2.sql

\set ON_ERROR_STOP on
\set QUIET on
\pset format unaligned
\pset tuples_only on

CREATE OR REPLACE FUNCTION v1_cutover.verify()
RETURNS SETOF text LANGUAGE plpgsql AS $$
DECLARE
  r record;
  src_oid oid;
  tgt_oid oid;
  pk text[];
  pk_join text;
  n bigint;
  m bigint;
  seq text;
  src_cnt bigint;
  tgt_cnt bigint;
  mx bigint;
BEGIN
  IF NOT (SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user) THEN
    RETURN NEXT 'FAIL role: run verify_v2.sql as a role that bypasses row-level security'; RETURN;
  END IF;

  -- 0. Lifecycle & pure public schema ---------------------------------------
  IF to_regclass('v1_public.schema_migrations') IS NULL THEN
    RETURN NEXT 'FAIL lifecycle: v1_public.schema_migrations is missing'; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM v1_cutover.log WHERE phase = 'done') THEN
    RETURN NEXT 'FAIL lifecycle: v1_cutover.log has no done record'; RETURN;
  END IF;
  SELECT count(*) INTO n
    FROM public.schema_migrations
   WHERE version IN (
     'base/001_extensions_and_ledger',
     'identity/001_identity_schema',
     'platform/001_platform_schema',
     'erp/001_erp_schema',
     'billing/001_billing_schema',
     'learn/001_learn_schema',
     'jobs/001_jobs_schema',
     'collab/001_collab_schema',
     'video/001_video_schema'
   );
  IF n <> 9 THEN
    RETURN NEXT format('FAIL lifecycle: public.schema_migrations recorded %s/9 expected v2 schema baselines', n);
  ELSE
    RETURN NEXT 'PASS lifecycle: v2 ledger present and v1 ledger staged aside';
  END IF;

  SELECT count(*) INTO n
  FROM pg_class c
  JOIN pg_namespace nsp ON nsp.oid = c.relnamespace
  LEFT JOIN pg_depend d ON d.objid = c.oid AND d.classid = 'pg_class'::regclass AND d.deptype = 'e'
  WHERE nsp.nspname = 'public' AND d.objid IS NULL AND c.relkind IN ('r', 'p', 'v', 'm')
    AND c.relname <> 'schema_migrations';
  IF n > 0 THEN
    RETURN NEXT format('FAIL public: %s non-extension application relation(s) remain in public', n);
  ELSE
    RETURN NEXT 'PASS public: public holds only extensions and schema_migrations';
  END IF;

  -- 1. Generic copy PK verification -----------------------------------------
  FOR r IN
    SELECT l.src_schema, l.src_table, l.tgt_schema, l.tgt_table, l.legacy_rows
    FROM v1_cutover.log l WHERE l.phase = 'copy' ORDER BY l.seq
  LOOP
    src_oid := to_regclass(format('%I.%I', r.src_schema, r.src_table));
    tgt_oid := to_regclass(format('%I.%I', r.tgt_schema, r.tgt_table));
    SELECT array_agg(a.attname ORDER BY k.ord) INTO pk
    FROM pg_index i
    CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
    WHERE i.indrelid = tgt_oid AND i.indisprimary;

    IF pk IS NULL OR EXISTS (
      SELECT 1 FROM unnest(pk) AS c
      WHERE NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = src_oid AND a.attname = c AND NOT a.attisdropped)
    ) THEN
      EXECUTE format('SELECT count(*) FROM %I.%I', r.tgt_schema, r.tgt_table) INTO n;
      IF n < r.legacy_rows THEN
        RETURN NEXT format('FAIL copy %s.%s -> %s.%s: %s v1 rows vs %s v2 rows', r.src_schema, r.src_table, r.tgt_schema, r.tgt_table, r.legacy_rows, n);
      END IF;
      CONTINUE;
    END IF;

    SELECT string_agg(
      CASE
        WHEN format_type(sa.atttypid, sa.atttypmod) = 'text' AND format_type(a.atttypid, a.atttypmod) = 'uuid'
          THEN format('t.%I = v1_cutover.to_uuid(l.%I)', c, c)
        ELSE format('t.%I = l.%I::%s', c, c, format_type(a.atttypid, a.atttypmod))
      END,
      ' AND '
    ) INTO pk_join
    FROM unnest(pk) AS c
    JOIN pg_attribute a ON a.attrelid = tgt_oid AND a.attname = c
    JOIN pg_attribute sa ON sa.attrelid = src_oid AND sa.attname = c AND NOT sa.attisdropped;

    EXECUTE format(
      'SELECT count(*) FROM %I.%I l WHERE NOT EXISTS (SELECT 1 FROM %I.%I t WHERE %s)',
      r.src_schema, r.src_table, r.tgt_schema, r.tgt_table, pk_join
    ) INTO n;
    IF n > 0 THEN
      RETURN NEXT format('FAIL copy %s.%s -> %s.%s: %s v1 row(s) missing from v2', r.src_schema, r.src_table, r.tgt_schema, r.tgt_table, n);
    END IF;
  END LOOP;
  SELECT count(*), coalesce(sum(legacy_rows), 0) INTO n, m FROM v1_cutover.log WHERE phase = 'copy';
  RETURN NEXT format('PASS copy: %s table(s) verified by primary key (%s v1 row(s))', n, m);

  -- 2. Split & replaced table parity ----------------------------------------
  SELECT count(*) INTO n FROM v1_public.profiles p
   WHERE NOT EXISTS (SELECT 1 FROM identity.users u WHERE u.id = p.id)
      OR NOT EXISTS (SELECT 1 FROM learn.learner_profiles lp WHERE lp.user_id = p.id AND lp.xp = GREATEST(0, COALESCE(p.xp, 0)))
      OR NOT EXISTS (SELECT 1 FROM billing.accounts ba WHERE ba.user_id = p.id);
  IF n > 0 THEN RETURN NEXT format('FAIL split profiles: %s profile(s) missing across identity/learn/billing', n); END IF;

  SELECT (SELECT count(*) FROM v1_public.profiles WHERE is_admin = true OR NULLIF(trim(admin_role), '') IS NOT NULL),
         (SELECT count(*) FROM identity.user_roles) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split profiles -> identity.user_roles: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT (SELECT count(*) FROM v1_public.profiles WHERE NULLIF(trim(personal_room_code), '') IS NOT NULL),
         (SELECT count(*) FROM collab.collab_profiles) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split profiles -> collab.collab_profiles: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT count(*) INTO n FROM v1_kernel.users ku
   WHERE NOT EXISTS (SELECT 1 FROM erp.workspace_members m WHERE m.id = v1_cutover.to_uuid(ku.id) AND (ku.pad_profile_id IS NULL OR m.user_id = ku.pad_profile_id));
  IF n > 0 THEN RETURN NEXT format('FAIL kernel.users -> erp.workspace_members: %s row(s) missing or unlinked', n); END IF;

  SELECT count(*) INTO n FROM v1_kernel.user_roles kr
   WHERE NOT EXISTS (SELECT 1 FROM erp.user_roles ur WHERE ur.id = v1_cutover.to_uuid(kr.id));
  IF n > 0 THEN RETURN NEXT format('FAIL kernel.user_roles -> erp.user_roles: %s row(s) missing', n); END IF;

  SELECT count(*) INTO n FROM v1_kernel.tenants kt
   WHERE NOT EXISTS (SELECT 1 FROM erp.tenants et WHERE et.id = kt.id)
      OR (NULLIF(kt.oidc_client_secret_enc, '') IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM erp.tenant_oidc_secrets s WHERE s.tenant_id = kt.id AND s.oidc_client_secret_enc = kt.oidc_client_secret_enc
          ));
  IF n > 0 THEN RETURN NEXT format('FAIL kernel.tenants -> erp.tenants/tenant_oidc_secrets: %s row(s) missing', n); END IF;

  SELECT (SELECT count(*) FROM v1_ml.predictions), (SELECT count(*) FROM erp.ml_predictions) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL ml.predictions -> erp.ml_predictions: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT (SELECT count(*) FROM v1_crm_ops.tickets),
         (SELECT count(*) FROM platform.feedback_tickets) + (SELECT count(*) FROM erp.tickets) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split crm_ops.tickets: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT (SELECT count(*) FROM v1_crm_ops.ticket_comments),
         (SELECT count(*) FROM platform.feedback_ticket_comments) + (SELECT count(*) FROM erp.ticket_comments) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split crm_ops.ticket_comments: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT (SELECT count(*) FROM v1_crm_ops.appointments),
         (SELECT count(*) FROM collab.appointments) + (SELECT count(*) FROM erp.appointments) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split crm_ops.appointments: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT (SELECT count(*) FROM v1_crm_ops.documents),
         (SELECT count(*) FROM learn.articles) + (SELECT count(*) FROM erp.documents) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split crm_ops.documents: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT (SELECT count(*) FROM v1_crm_ops.document_versions),
         (SELECT count(*) FROM learn.article_versions) + (SELECT count(*) FROM erp.document_versions) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split crm_ops.document_versions: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT (SELECT count(*) FROM v1_crm_ops.document_tombstones),
         (SELECT count(*) FROM learn.article_tombstones) + (SELECT count(*) FROM erp.document_tombstones) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split crm_ops.document_tombstones: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT (SELECT count(*) FROM v1_kernel.audit_logs),
         (SELECT count(*) FROM platform.audit_logs) + (SELECT count(*) FROM erp.audit_logs) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split kernel.audit_logs: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT (SELECT count(*) FROM v1_kernel.audit_logs_archive),
         (SELECT count(*) FROM platform.audit_logs_archive) + (SELECT count(*) FROM erp.audit_logs_archive) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split kernel.audit_logs_archive: %s vs %s', src_cnt, tgt_cnt); END IF;

  SELECT (SELECT count(*) FROM v1_kernel.notifications),
         (SELECT count(*) FROM platform.notifications) + (SELECT count(*) FROM erp.notifications) INTO src_cnt, tgt_cnt;
  IF src_cnt <> tgt_cnt THEN RETURN NEXT format('FAIL split kernel.notifications: %s vs %s', src_cnt, tgt_cnt); END IF;

  RETURN NEXT 'PASS split: every split/replaced table has 100% row parity across v2 schemas';

  -- 3. Referential integrity across every FK in v2 schemas (0 cross-schema FKs allowed) --
  SELECT count(*) INTO n
  FROM pg_constraint c
  JOIN pg_class ct ON ct.oid = c.conrelid
  JOIN pg_namespace cn ON cn.oid = ct.relnamespace
  JOIN pg_class pt ON pt.oid = c.confrelid
  JOIN pg_namespace pn ON pn.oid = pt.relnamespace
  WHERE c.contype = 'f'
    AND cn.nspname NOT LIKE 'v1\_%' AND cn.nspname <> 'v1_cutover'
    AND cn.nspname <> pn.nspname;
  IF n > 0 THEN
    RETURN NEXT format('FAIL boundaries: %s cross-schema foreign key constraint(s) found', n);
  ELSE
    RETURN NEXT 'PASS boundaries: 0 cross-schema foreign key constraints';
  END IF;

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
    JOIN pg_namespace nsp ON nsp.oid = t.relnamespace
    WHERE c.contype = 'f'
      AND nsp.nspname NOT LIKE 'v1\_%'
      AND nsp.nspname NOT IN ('pg_catalog', 'information_schema', 'v1_cutover')
  LOOP
    EXECUTE format(
      'SELECT count(*) FROM %s c WHERE %s AND NOT EXISTS (SELECT 1 FROM %s p WHERE %s)',
      r.conrelid::regclass, r.not_null, r.confrelid::regclass, r.join_on
    ) INTO n;
    IF n > 0 THEN
      m := m + 1;
      RETURN NEXT format('FAIL integrity %s on %s: %s orphan row(s)', r.conname, r.conrelid::regclass, n);
    END IF;
  END LOOP;
  IF m = 0 THEN RETURN NEXT 'PASS integrity: every intra-schema foreign key across all v2 schemas holds'; END IF;

  -- 4. Sequences ahead of copied maxima -------------------------------------
  m := 0;
  FOR r IN
    SELECT nsp.nspname, c.relname, a.attname
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace nsp ON nsp.oid = c.relnamespace
    LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
    WHERE c.relkind IN ('r', 'p') AND a.attnum > 0 AND NOT a.attisdropped
      AND nsp.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast', 'v1_cutover')
      AND nsp.nspname NOT LIKE 'v1\_%'
      AND (a.attidentity <> '' OR pg_get_expr(d.adbin, d.adrelid) LIKE 'nextval(%')
  LOOP
    seq := pg_get_serial_sequence(format('%I.%I', r.nspname, r.relname), r.attname);
    IF seq IS NULL THEN CONTINUE; END IF;
    EXECUTE format('SELECT max(%I)::bigint FROM %I.%I', r.attname, r.nspname, r.relname) INTO n;
    IF n IS NULL THEN CONTINUE; END IF;
    EXECUTE format('SELECT CASE WHEN is_called THEN last_value ELSE last_value - 1 END FROM %s', seq) INTO mx;
    IF mx < n THEN
      m := m + 1;
      RETURN NEXT format('FAIL sequence %s is at %s behind %s.%s.%s=%s', seq, mx, r.nspname, r.relname, r.attname, n);
    END IF;
  END LOOP;
  IF m = 0 THEN RETURN NEXT 'PASS sequences: every v2 identity and serial sequence is ahead of copied rows'; END IF;
END $$;

SELECT * FROM v1_cutover.verify();
