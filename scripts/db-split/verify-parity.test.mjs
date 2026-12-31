import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildErpStripeWebhookExpectedSQL,
  buildMigrationCountSQL,
  buildSequenceWatermarksSQL,
  buildTableCountsSQL,
  compareSchemaParity,
  parseSequenceWatermarks,
  parseTabSeparatedCounts,
} from './verify-parity.mjs';

test('parseTabSeparatedCounts parses schema counts and rejects malformed input', () => {
  const counts = parseTabSeparatedCounts('learn.courses\t7\nlearn.problems\t142\n');
  assert.equal(counts.get('learn.courses'), 7n);
  assert.equal(counts.get('learn.problems'), 142n);
  assert.throws(() => parseTabSeparatedCounts('learn.courses\tabc'), /Non-integer count/);
  assert.throws(() => parseTabSeparatedCounts('learn.courses'), /Invalid row count/);
});

test('compareSchemaParity accepts matching counts, ERP webhook override, and synced sequences', () => {
  const coreCounts = new Map([
    ['erp.tenants', 3n],
    ['erp.sales', 120n],
    ['erp.stripe_webhook_events', 10n],
  ]);
  const targetCounts = new Map([
    ['erp.tenants', 3n],
    ['erp.sales', 120n],
    ['erp.stripe_webhook_events', 15n],
  ]);
  const sequences = parseSequenceWatermarks(
    'erp.sales_seq\terp.sales\tseq\t120\t120\nerp.empty_seq\terp.empty\tid\t0\t\n',
  );
  const res = compareSchemaParity({
    schema: 'erp',
    coreCounts,
    targetCounts,
    overrides: { 'erp.stripe_webhook_events': 15n },
    coreMigrationCount: 27n,
    targetMigrationCount: 27n,
    sequences,
  });
  assert.equal(res.ok, true, res.discrepancies.join('; '));
  assert.equal(res.totalTables, 3);
  assert.equal(res.totalRows, 138n);
});

test('compareSchemaParity detects row mismatches, missing tables, migration drift, and lagged sequences', () => {
  const res = compareSchemaParity({
    schema: 'learn',
    coreCounts: new Map([
      ['learn.courses', 7n],
      ['learn.problems', 50n],
    ]),
    targetCounts: new Map([
      ['learn.courses', 6n],
      ['learn.extra', 1n],
    ]),
    coreMigrationCount: 10n,
    targetMigrationCount: 8n,
    sequences: [{ seqName: 'learn.items_id_seq', tableName: 'learn.items', colName: 'id', maxVal: 42n, lastVal: 41n }],
  });
  assert.equal(res.ok, false);
  assert.match(res.discrepancies.join('\n'), /row count mismatch on learn\.courses \(expected 7, target 6\)/);
  assert.match(res.discrepancies.join('\n'), /missing target table present in core: learn\.problems/);
  assert.match(res.discrepancies.join('\n'), /unexpected target table missing from core: learn\.extra/);
  assert.match(res.discrepancies.join('\n'), /schema_migrations ledger short/);
  assert.match(res.discrepancies.join('\n'), /sequence learn\.items_id_seq .* behind max id/);
});

test('SQL generators validate identifiers and include Stripe webhook split merge', () => {
  assert.match(buildTableCountsSQL('learn'), /schemaname = 'learn'/);
  assert.match(buildSequenceWatermarksSQL('jobs'), /sn\.nspname = 'jobs'/);
  assert.match(buildErpStripeWebhookExpectedSQL(), /billing\.stripe_webhook_events WHERE source = 'erp'/);
  assert.match(buildMigrationCountSQL(['learn/', 'study_journal/']), /version LIKE 'study_journal\/%'/);
  assert.throws(() => buildTableCountsSQL('learn; DROP TABLE users'), /Unsafe SQL identifier/);
  assert.throws(() => buildMigrationCountSQL(["erp/'"]), /Unsafe migration prefix/);
});
