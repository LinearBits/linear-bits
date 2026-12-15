import { describe, expect, it } from 'vitest';
import { isPrimaryChainVariant } from '@/domain/learn/codeVariants';
import { solutionComplexity } from './solutionComplexity';
import { loadRunnerCompatibilityPlugins } from '../../../../../scripts/runnerCompatibilityCorpus.mts';
import { SOLUTION_METHOD_GUIDES } from '../../../../../scripts/generators/solutionMethodGuides.mts';

describe('solutionComplexity', () => {
  const problem = { timeComplexity: ' O(n) ', spaceComplexity: ' O(1) ' };

  it('uses the reference claim for every primary language port', () => {
    expect(solutionComplexity({ lang: 'python', file: 'solution.py', text: '' }, problem)).toEqual({
      time: 'O(n)',
      space: 'O(1)',
    });
  });

  it('uses the selected alternative and never borrows reference complexity', () => {
    expect(
      solutionComplexity(
        {
          lang: 'python',
          file: 'variants/binary-search.py',
          text: '',
          methodTimeComplexity: ' O(n log n) ',
          methodSpaceComplexity: ' O(n) ',
        },
        problem,
      ),
    ).toEqual({ time: 'O(n log n)', space: 'O(n)' });
    expect(
      solutionComplexity({ lang: 'go', file: 'variants/other.go', text: '' }, problem),
    ).toEqual({
      time: undefined,
      space: undefined,
    });
  });

  it('prefers a language-specific claim when one is authored for a primary method', () => {
    expect(
      solutionComplexity(
        { lang: 'python', file: 'solution.py', text: '', methodSpaceComplexity: ' O(n) ' },
        problem,
      ),
    ).toEqual({ time: 'O(n)', space: 'O(n)' });
  });

  it('has both claims for every bundled solution and language port', async () => {
    const plugins = await loadRunnerCompatibilityPlugins();
    const seen = new Set<string>();
    const missing: string[] = [];
    let selectableSolutions = 0;
    for (const plugin of plugins) {
      const id = plugin.meta.id;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const code of [plugin.code, ...(plugin.extraCode ?? [])]) {
        if (!code) continue;
        if (code.lang === 'go' && code.file?.toLowerCase().endsWith('_test.go')) continue;
        selectableSolutions += 1;
        const guide = code.approachId ? SOLUTION_METHOD_GUIDES[id]?.[code.approachId] : undefined;
        const languageGuide = guide?.languages?.[code.lang ?? 'go'];
        const methodTimeComplexity = languageGuide?.time ?? guide?.time;
        const methodSpaceComplexity = languageGuide?.space ?? guide?.space;
        const { time, space } = solutionComplexity(
          {
            ...code,
            ...(methodTimeComplexity ? { methodTimeComplexity } : {}),
            ...(methodSpaceComplexity ? { methodSpaceComplexity } : {}),
          },
          isPrimaryChainVariant(code)
            ? {
                timeComplexity: plugin.meta.timeComplexity,
                spaceComplexity: plugin.meta.spaceComplexity,
              }
            : null,
        );
        if (!time || !space) missing.push(`${id}/${code.lang}/${code.file}`);
      }
    }
    expect(missing).toEqual([]);
    expect(seen.size).toBeGreaterThanOrEqual(381);
    expect(selectableSolutions).toBeGreaterThanOrEqual(2302);
  });
});
