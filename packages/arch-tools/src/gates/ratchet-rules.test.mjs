import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareBaselines,
  countDiagnosticsByRule,
  lowerBaselines,
} from './ratchet-rules.mjs';

test('countDiagnosticsByRule counts only tracked rules', () => {
  const counts = countDiagnosticsByRule(
    [
      { code: 'linearbits(no-re-export-all)' },
      { code: 'linearbits(no-re-export-all)' },
      { code: 'linearbits(lucide-icon-imports)' },
      { code: 'other-rule' },
    ],
    ['linearbits(no-re-export-all)', 'linearbits(require-explicit-tabindex)'],
  );
  assert.deepEqual(counts, {
    'linearbits(no-re-export-all)': 2,
    'linearbits(require-explicit-tabindex)': 0,
  });
});

test('compareBaselines and lowerBaselines enforce shrink-only direction', () => {
  const result = compareBaselines(
    { a: 3, b: 1, c: 2 },
    { a: 2, b: 4, c: 2 },
  );
  assert.deepEqual(result.regressions, [{ rule: 'a', baseline: 2, current: 3 }]);
  assert.deepEqual(result.improvements, [{ rule: 'b', baseline: 4, current: 1 }]);
  assert.deepEqual(lowerBaselines({ a: 2, b: 4, c: 2 }, { a: 3, b: 1, c: 2 }), {
    a: 2,
    b: 1,
    c: 2,
  });
});
