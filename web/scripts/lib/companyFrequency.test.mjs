import assert from 'node:assert/strict';
import test from 'node:test';
import { companyFrequency } from './companyFrequency.mts';

const report = (companyId, reportedAt, catalogIds = [1]) => ({
  sourceId: `${companyId}-${reportedAt}`,
  companyId,
  label: companyId,
  catalogIds,
  ...(reportedAt ? { reportedAt } : {}),
});

test('scores breadth and matching reports only', () => {
  const problem = { catalogId: 1, companyIds: ['a', 'b', 'c', 'd', 'e'] };
  const result = companyFrequency(
    problem,
    [report('a', '2019'), report('b', '2025-11-07'), report('z', '2026'), report('c', '2026', [2])],
    14,
  );
  assert.equal(result.reportCount, 2);
  assert.equal(result.score, 40);
  assert.equal(result.tier, 'high');
  assert.equal(result.latestReportedAt, '2025-11-07');
  assert.equal(result.recency, 'recent');
  assert.ok(!('catalogIds' in result.reports[0]));
});

test('keeps a floor, a tier and no date without reports', () => {
  const result = companyFrequency({ catalogId: 1, companyIds: ['a'] }, [], 14);
  assert.equal(result.score, 8);
  assert.equal(result.tier, 'low');
  assert.equal(result.recency, 'classic');
  assert.ok(!('latestReportedAt' in result));
  assert.equal(
    companyFrequency({ catalogId: 1, companyIds: ['a', 'b', 'c'] }, [], 14).tier,
    'medium',
  );
});
