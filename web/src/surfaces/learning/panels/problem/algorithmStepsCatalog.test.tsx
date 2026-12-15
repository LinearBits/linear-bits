import { createElement, isValidElement } from 'react';
import { describe, expect, it } from 'vitest';
import { loadPlugin } from '@/core';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';

describe('AlgorithmStepsCanvas catalog contract', () => {
  it('resolves and records every problem with renderable step contracts', async () => {
    const problems = authoringCatalog.items.filter(
      (item) => item.kind === 'problem' && Boolean(item.pluginId),
    );
    const pluginIds = problems.map((item) => item.pluginId!);

    expect(problems).toHaveLength(391);
    expect(new Set(pluginIds).size).toBe(391);

    const gaps: string[] = [];
    const resolved = await Promise.all(
      pluginIds.map(async (pluginId) => {
        try {
          return await loadPlugin(pluginId);
        } catch (error) {
          gaps.push(`${pluginId}: loader threw ${String(error)}`);
          return undefined;
        }
      }),
    );

    for (let problemIndex = 0; problemIndex < problems.length; problemIndex += 1) {
      const item = problems[problemIndex]!;
      const pluginId = pluginIds[problemIndex]!;
      const plugin = resolved[problemIndex];
      if (!plugin) {
        gaps.push(`${pluginId}: plugin did not resolve`);
        continue;
      }

      if (plugin.meta.id !== pluginId) {
        gaps.push(`${pluginId}: resolved meta.id ${plugin.meta.id}`);
      }
      if (typeof plugin.View !== 'function') {
        gaps.push(`${pluginId}: View is missing`);
      }

      const sample = plugin.inputs[0];
      if (!sample) {
        gaps.push(`${pluginId}: no sample input`);
        continue;
      }

      let frames;
      try {
        frames = plugin.record(sample.value);
      } catch (error) {
        gaps.push(`${pluginId}: first sample ${sample.id} threw ${String(error)}`);
        continue;
      }

      if (!Array.isArray(frames) || frames.length === 0) {
        gaps.push(`${pluginId}: first sample ${sample.id} recorded no frames`);
        continue;
      }

      for (let frameIndex = 0; frameIndex < frames.length; frameIndex += 1) {
        const move = frames[frameIndex]?.move;
        if (
          !move ||
          typeof move.type !== 'string' ||
          typeof move.note !== 'string' ||
          typeof move.caption !== 'string'
        ) {
          gaps.push(`${pluginId}: frame ${frameIndex + 1} has an invalid move contract`);
          break;
        }
      }

      const frame = frames[0]!;
      if (
        typeof plugin.View === 'function' &&
        !isValidElement(createElement(plugin.View, { frame, selectedNode: null, changedKeys: [] }))
      ) {
        gaps.push(`${pluginId}: View does not accept the frozen-step gallery props`);
      }

      if (item.pluginId !== plugin.meta.id) {
        gaps.push(`${pluginId}: catalog and plugin ids diverge`);
      }
    }

    expect(gaps, `Steps render-contract gaps:\n${gaps.join('\n')}`).toEqual([]);
  }, 90_000);
});
