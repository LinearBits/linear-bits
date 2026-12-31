-- Synchronize sequence and identity watermarks after splitting schemas into
-- dedicated PostgreSQL 18 databases (`linear_learn`, `linear_erp`, `linear_jobs`).
--
-- Advances every sequence owned by a column (SERIAL or GENERATED ... AS IDENTITY)
-- inside the target schemas to match COALESCE(MAX(col), 0) so post-cutover inserts
-- never collide with migrated primary keys.

\set ON_ERROR_STOP on

DO $$
DECLARE
  rec record;
  max_val bigint;
BEGIN
  FOR rec IN
    SELECT
      sn.nspname AS seq_schema,
      seq.relname AS seq_name,
      tn.nspname AS tbl_schema,
      tbl.relname AS tbl_name,
      att.attname AS col_name
    FROM pg_class seq
    JOIN pg_namespace sn ON sn.oid = seq.relnamespace
    JOIN pg_depend dep ON dep.objid = seq.oid AND dep.classid = 'pg_class'::regclass AND dep.deptype IN ('a', 'i')
    JOIN pg_class tbl ON tbl.oid = dep.refobjid AND tbl.relkind IN ('r', 'p')
    JOIN pg_namespace tn ON tn.oid = tbl.relnamespace
    JOIN pg_attribute att ON att.attrelid = tbl.oid AND att.attnum = dep.refobjsubid AND NOT att.attisdropped
    WHERE seq.relkind = 'S'
      AND sn.nspname IN ('learn', 'erp', 'jobs')
      AND tn.nspname = sn.nspname
    ORDER BY sn.nspname, tbl.relname, seq.relname
  LOOP
    EXECUTE format(
      'SELECT COALESCE(MAX(%I), 0)::bigint FROM %I.%I',
      rec.col_name,
      rec.tbl_schema,
      rec.tbl_name
    ) INTO max_val;

    IF max_val > 0 THEN
      PERFORM setval(format('%I.%I', rec.seq_schema, rec.seq_name)::regclass, max_val, true);
    ELSE
      PERFORM setval(format('%I.%I', rec.seq_schema, rec.seq_name)::regclass, 1, false);
    END IF;
  END LOOP;
END $$;
