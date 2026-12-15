import { describe, expect, it } from 'vitest';
import { makeImportedPlugin } from './factory';
import { IMPORTED_DATA } from './manifest';
import { makePrepPlugin } from './prepFactory';
import { PREP_DATA } from './prepManifest';

const AUDITED_IDS = [
  'imp-69-longest-valid-parentheses',
  'prep-arrays-two-sum',
  'prep-database-department-top-three-salaries',
  'prep-design-design-an-expression-tree-with-evaluate-function',
  'prep-design-design-in-memory-file-system',
  'prep-design-design-parking-system',
  'prep-design-design-tic-tac-toe',
  'prep-design-detect-squares',
  'prep-design-dot-product-of-two-sparse-vectors',
  'prep-design-exclusive-time-of-functions',
  'prep-design-find-median-from-data-stream',
  'prep-design-guess-the-word',
  'prep-design-insert-delete-getrandom-o1',
  'prep-design-logger-rate-limiter',
  'prep-design-meeting-rooms-iii',
  'prep-design-my-calendar-i',
  'prep-design-random-pick-index',
  'prep-design-random-pick-with-weight',
  'prep-design-range-module',
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times',
  'prep-design-rle-iterator',
  'prep-design-sequentially-ordinal-rank-tracker',
  'prep-design-snapshot-array',
  'prep-design-stock-price-fluctuation',
  'prep-math-basic-calculator-ii',
  'prep-math-k-closest-points-to-origin',
  'prep-math-maximum-split-of-positive-even-integers',
  'prep-math-sum-of-digits',
  'prep-stacks-queues-simplify-path',
  'prep-strings-custom-sort-string',
  'prep-strings-find-and-replace-in-string',
  'prep-strings-minimum-add-to-make-parentheses-valid',
  'prep-trees-inorder-successor-in-bst',
  'prep-trees-print-all-root-to-leaf-paths',
  'prep-trees-sum-of-nodes',
] as const;

describe('audited problem summaries', () => {
  it('exposes a substantive, problem-specific summary from every affected plugin', async () => {
    const importedById = new Map(IMPORTED_DATA.map((problem) => [problem.id, problem]));
    const prepById = new Map(PREP_DATA.map((problem) => [problem.id, problem]));

    for (const id of AUDITED_IDS) {
      const imported = importedById.get(id);
      const prep = prepById.get(id);
      const plugin = imported
        ? await makeImportedPlugin(imported)
        : prep
          ? makePrepPlugin(prep)
          : undefined;
      const summary = plugin?.meta.summary?.trim() ?? '';
      const title = plugin?.meta.title.trim().toLowerCase() ?? '';

      expect(plugin, id).toBeDefined();
      expect(summary.length, id).toBeGreaterThanOrEqual(60);
      expect(summary.split(/\s+/).length, id).toBeGreaterThanOrEqual(9);
      expect(summary.toLowerCase(), id).not.toBe(title);
      expect(summary, id).not.toMatch(/^(design|stack|hash map|sort|counter|database)$/i);
    }
  });
});
