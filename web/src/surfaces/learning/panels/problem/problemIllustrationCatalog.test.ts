import { describe, expect, it } from 'vitest';
import { loadPlugin } from '@/core';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { buildProblemIllustration } from './problemIllustrationModel';

describe('problem illustration catalog contract', () => {
  it('builds a visual model for every algorithm problem', async () => {
    const problems = authoringCatalog.items.filter(
      (item) => item.kind === 'problem' && Boolean(item.pluginId),
    );
    const gaps: string[] = [];

    await Promise.all(
      problems.map(async (item) => {
        try {
          const plugin = await loadPlugin(item.pluginId!);
          if (!plugin) {
            gaps.push(`${item.id}: plugin did not resolve`);
            return;
          }
          const model = buildProblemIllustration({
            id: item.pluginId!,
            title: item.title,
            tags: item.tags,
            input: plugin.inputs[0]?.value,
          });
          if (!model.label || !model.detail) gaps.push(`${item.id}: missing visual description`);
          if (model.hints.length !== 3 || model.hints.some((hint) => !hint.trim())) {
            gaps.push(`${item.id}: missing teaching hints`);
          }
        } catch (error) {
          gaps.push(`${item.id}: ${String(error)}`);
        }
      }),
    );

    expect(problems.length).toBeGreaterThanOrEqual(350);
    expect(gaps, `Problem illustration gaps:\n${gaps.join('\n')}`).toEqual([]);
  }, 90_000);
});
