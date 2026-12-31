#!/usr/bin/env node
/**
 * Verifies 100% schema/row-count, migration ledger, ERP Stripe webhook split, and
 * sequence watermark parity between CORE_DATABASE_URL (`linear_core`) and the
 * split product databases (`LEARN_DATABASE_URL`, `ERP_DATABASE_URL`, `JOBS_DATABASE_URL`).
 *
 * Usage:
 *   node scripts/db-split/verify-parity.mjs \
 *     --core "$CORE_DATABASE_URL" \
 *     --learn "$LEARN_DATABASE_URL" \
 *     --erp "$ERP_DATABASE_URL" \
 *     --jobs "$JOBS_DATABASE_URL"
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const SPLIT_SPECS = Object.freeze([
  {
    key: 'learn',
    schema: 'learn',
    migrationPrefixes: ['learn/', 'study_journal/', 'ext_study_journal/'],
  },
  {
    key: 'erp',
    schema: 'erp',
    migrationPrefixes: ['erp/'],
  },
  {
    key: 'jobs',
    schema: 'jobs',
    migrationPrefixes: ['jobs/'],
  },
]);

function assertSafeIdentifier(value, label) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(value)) {
    throw new Error(`Unsafe SQL identifier for ${label}: ${value}`);
  }
  return value;
}

export function buildTableCountsSQL(schema) {
  const s = assertSafeIdentifier(schema, 'schema');
  return `
CREATE FUNCTION pg_temp.lb_table_counts()
RETURNS TABLE(table_name text, row_count bigint)
LANGUAGE plpgsql AS $$
DECLARE
  r record;
  cnt bigint;
BEGIN
  FOR r IN
    SELECT schemaname, tablename
    FROM pg_tables
    WHERE schemaname = '${s}'
    ORDER BY tablename
  LOOP
    EXECUTE format('SELECT count(*)::bigint FROM %I.%I', r.schemaname, r.tablename) INTO cnt;
    table_name := r.schemaname || '.' || r.tablename;
    row_count := cnt;
    RETURN NEXT;
  END LOOP;
END $$;
SELECT table_name, row_count FROM pg_temp.lb_table_counts() ORDER BY table_name;
`.trim();
}

export function buildErpStripeWebhookExpectedSQL() {
  return `
SELECT count(DISTINCT event_id)::bigint
FROM (
  SELECT event_id FROM erp.stripe_webhook_events
  UNION ALL
  SELECT event_id FROM billing.stripe_webhook_events WHERE source = 'erp'
) merged;
`.trim();
}

export function buildMigrationCountSQL(prefixes) {
  const clauses = prefixes.map((prefix) => {
    if (!/^[a-z0-9_/-]+$/i.test(prefix)) {
      throw new Error(`Unsafe migration prefix: ${prefix}`);
    }
    return `version LIKE '${prefix}%'`;
  });
  return `SELECT count(*)::bigint FROM public.schema_migrations WHERE ${clauses.join(' OR ')};`;
}

export function buildSequenceWatermarksSQL(schema) {
  const s = assertSafeIdentifier(schema, 'schema');
  return `
CREATE FUNCTION pg_temp.lb_seq_watermarks()
RETURNS TABLE(seq_name text, table_name text, col_name text, max_val bigint, seq_last_val bigint)
LANGUAGE plpgsql AS $$
DECLARE
  r record;
  mx bigint;
BEGIN
  FOR r IN
    SELECT
      sn.nspname || '.' || seq.relname AS seq_name,
      tn.nspname AS tbl_schema,
      tbl.relname AS tbl_name,
      att.attname AS col_name,
      ps.last_value AS seq_last_val
    FROM pg_class seq
    JOIN pg_namespace sn ON sn.oid = seq.relnamespace
    JOIN pg_depend dep ON dep.objid = seq.oid AND dep.classid = 'pg_class'::regclass AND dep.deptype IN ('a', 'i')
    JOIN pg_class tbl ON tbl.oid = dep.refobjid AND tbl.relkind IN ('r', 'p')
    JOIN pg_namespace tn ON tn.oid = tbl.relnamespace
    JOIN pg_attribute att ON att.attrelid = tbl.oid AND att.attnum = dep.refobjsubid AND NOT att.attisdropped
    JOIN pg_sequences ps ON ps.schemaname = sn.nspname AND ps.sequencename = seq.relname
    WHERE seq.relkind = 'S'
      AND sn.nspname = '${s}'
      AND tn.nspname = sn.nspname
    ORDER BY tbl.relname, seq.relname
  LOOP
    EXECUTE format('SELECT COALESCE(MAX(%I), 0)::bigint FROM %I.%I', r.col_name, r.tbl_schema, r.tbl_name) INTO mx;
    seq_name := r.seq_name;
    table_name := r.tbl_schema || '.' || r.tbl_name;
    col_name := r.col_name;
    max_val := mx;
    seq_last_val := r.seq_last_val;
    RETURN NEXT;
  END LOOP;
END $$;
SELECT seq_name, table_name, col_name, max_val, seq_last_val FROM pg_temp.lb_seq_watermarks() ORDER BY seq_name;
`.trim();
}

export function parseTabSeparatedCounts(raw) {
  const map = new Map();
  for (const line of String(raw ?? '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [name, countText, ...rest] = trimmed.split('\t');
    if (!name || countText === undefined || rest.length > 0) {
      throw new Error(`Invalid row count output line: ${line}`);
    }
    if (!/^\d+$/.test(countText)) {
      throw new Error(`Non-integer count for ${name}: ${countText}`);
    }
    map.set(name, BigInt(countText));
  }
  return map;
}

export function parseSequenceWatermarks(raw) {
  const out = [];
  for (const line of String(raw ?? '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [seqName, tableName, colName, maxValText, lastValText] = trimmed.split('\t');
    if (!seqName || !tableName || !colName || maxValText === undefined) {
      throw new Error(`Invalid sequence watermark output line: ${line}`);
    }
    out.push({
      seqName,
      tableName,
      colName,
      maxVal: BigInt(maxValText),
      lastVal: lastValText === undefined || lastValText === '' ? null : BigInt(lastValText),
    });
  }
  return out;
}

export function compareSchemaParity({
  schema,
  coreCounts,
  targetCounts,
  overrides = {},
  coreMigrationCount = null,
  targetMigrationCount = null,
  sequences = [],
}) {
  const discrepancies = [];
  const allTables = [...new Set([...coreCounts.keys(), ...targetCounts.keys()])].sort();

  for (const table of allTables) {
    const hasCore = coreCounts.has(table);
    const hasTarget = targetCounts.has(table);
    if (!hasCore) {
      discrepancies.push(`${schema}: unexpected target table missing from core: ${table}`);
      continue;
    }
    if (!hasTarget) {
      discrepancies.push(`${schema}: missing target table present in core: ${table}`);
      continue;
    }
    const expected = Object.hasOwn(overrides, table)
      ? BigInt(overrides[table])
      : coreCounts.get(table);
    const actual = targetCounts.get(table);
    if (actual !== expected) {
      discrepancies.push(
        `${schema}: row count mismatch on ${table} (expected ${expected}, target ${actual})`,
      );
    }
  }

  if (coreMigrationCount !== null && targetMigrationCount !== null) {
    if (BigInt(targetMigrationCount) < BigInt(coreMigrationCount)) {
      discrepancies.push(
        `${schema}: schema_migrations ledger short (core ${coreMigrationCount}, target ${targetMigrationCount})`,
      );
    }
  }

  for (const seq of sequences) {
    if (seq.maxVal > 0n && (seq.lastVal === null || seq.lastVal < seq.maxVal)) {
      discrepancies.push(
        `${schema}: sequence ${seq.seqName} (${seq.table_name ?? seq.tableName}.${seq.colName}) behind max id (last_val=${seq.lastVal}, max=${seq.maxVal})`,
      );
    }
  }

  let totalRows = 0n;
  for (const count of targetCounts.values()) totalRows += count;

  return {
    schema,
    ok: discrepancies.length === 0,
    totalTables: targetCounts.size,
    totalRows,
    discrepancies,
  };
}

function psql(dbUrl, sql) {
  return execFileSync(
    'psql',
    ['-X', '-w', '-v', 'ON_ERROR_STOP=1', '-At', '-F', '\t', dbUrl, '-c', sql],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  ).trim();
}

export function verifySplitParity({ coreUrl, targets }) {
  const reports = [];
  let allOk = true;

  for (const spec of SPLIT_SPECS) {
    const targetUrl = targets[spec.key];
    if (!targetUrl) continue;

    const coreCounts = parseTabSeparatedCounts(psql(coreUrl, buildTableCountsSQL(spec.schema)));
    const targetCounts = parseTabSeparatedCounts(psql(targetUrl, buildTableCountsSQL(spec.schema)));

    const overrides = {};
    if (spec.key === 'erp' && coreCounts.has('erp.stripe_webhook_events')) {
      const mergedStr = psql(coreUrl, buildErpStripeWebhookExpectedSQL());
      overrides['erp.stripe_webhook_events'] = BigInt(mergedStr);
    }

    const migrationSQL = buildMigrationCountSQL(spec.migrationPrefixes);
    const coreMigrationCount = BigInt(psql(coreUrl, migrationSQL));
    const targetMigrationCount = BigInt(psql(targetUrl, migrationSQL));
    const sequences = parseSequenceWatermarks(psql(targetUrl, buildSequenceWatermarksSQL(spec.schema)));

    const report = compareSchemaParity({
      schema: spec.schema,
      coreCounts,
      targetCounts,
      overrides,
      coreMigrationCount,
      targetMigrationCount,
      sequences,
    });
    if (!report.ok) allOk = false;
    reports.push(report);
  }

  return { ok: allOk, reports };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: {
      core: { type: 'string' },
      learn: { type: 'string' },
      erp: { type: 'string' },
      jobs: { type: 'string' },
    },
    strict: true,
  });

  if (!values.core) {
    console.error('--core CORE_DATABASE_URL is required');
    process.exit(2);
  }
  const targets = {
    learn: values.learn || '',
    erp: values.erp || '',
    jobs: values.jobs || '',
  };
  if (!targets.learn && !targets.erp && !targets.jobs) {
    console.error('At least one target (--learn, --erp, --jobs) must be specified');
    process.exit(2);
  }

  const { ok, reports } = verifySplitParity({ coreUrl: values.core, targets });
  for (const r of reports) {
    if (r.ok) {
      console.log(`PASS ${r.schema}: ${r.totalTables} tables, ${r.totalRows} rows verified.`);
    } else {
      console.error(`FAIL ${r.schema}:`);
      for (const issue of r.discrepancies) console.error(`  - ${issue}`);
    }
  }
  if (!ok) process.exit(1);
}
