import { describe, expect, it } from 'vitest';
import type { ProblemPlugin } from '@/core/types';
import { GROUP_LOADERS, PLUGIN_GROUPS } from '@/plugins';

/**
 * Every replay offers an example-input dropdown, and picking an entry must
 * change what the learner watches. This walks the real plugin groups (the
 * async loaders, so simulators are attached) and checks the inputs behind it.
 */
describe('animation example inputs', () => {
  it('gives every animation at least two distinct, replayable inputs', async () => {
    const plugins: ProblemPlugin<any, any>[] = [];
    for (const group of PLUGIN_GROUPS) plugins.push(...(await GROUP_LOADERS[group]()));
    expect(plugins.length).toBeGreaterThan(300);

    const problems: string[] = [];
    for (const plugin of plugins) {
      const id = plugin.meta.id;
      if (plugin.meta.static) continue;
      const inputs = plugin.inputs ?? [];
      if (inputs.length < 2) problems.push(`${id}: ${inputs.length} input(s)`);
      const ids = inputs.map((entry) => entry.id);
      if (new Set(ids).size !== ids.length) problems.push(`${id}: duplicate input ids`);
      const labels = inputs.map((entry) => entry.label?.trim() ?? '');
      if (labels.some((label) => !label)) problems.push(`${id}: blank input label`);
      if (new Set(labels).size !== labels.length) problems.push(`${id}: duplicate input labels`);

      const replays = new Set<string>();
      for (const entry of inputs) {
        try {
          const frames = plugin.record(entry.value);
          if (!frames.length) problems.push(`${id}/${entry.id}: no frames`);
          replays.add(
            JSON.stringify(
              frames.map((frame) => [frame.move.type, frame.move.caption, frame.state]),
            ),
          );
        } catch (error) {
          problems.push(`${id}/${entry.id}: record threw ${(error as Error).message}`);
        }
      }
      if (replays.size < inputs.length) problems.push(`${id}: two inputs replay identically`);
    }
    expect(problems).toEqual([]);
  }, 120_000);
});
