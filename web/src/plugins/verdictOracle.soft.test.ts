/**
 * Soft gate: curated plugins that declare a verdict must produce frames and a
 * defined verdict for their first sample input. Intentionally curated-only so
 * the full prep library (271+) does not fail the suite when some sims lag.
 */
import { describe, expect, it } from 'vitest';
import { listCurated } from '@linear-anim/animations/authoring';

describe('verdict oracle (soft)', () => {
  const withVerdict = listCurated().filter((p) => typeof p.verdict === 'function');

  it('samples curated plugins that declare verdict', () => {
    expect(withVerdict.length).toBeGreaterThan(0);
  });

  it.each(withVerdict.map((p) => [p.meta.id, p] as const))(
    '%s: record() yields frames and verdict is defined',
    (_id, plugin) => {
      const input = plugin.inputs[0]?.value;
      expect(input, `${plugin.meta.id} missing sample input`).toBeDefined();
      const frames = plugin.record(input);
      expect(frames.length).toBeGreaterThan(0);
      const verdict = plugin.verdict?.(frames);
      expect(verdict).toBeDefined();
      expect(typeof verdict?.ok).toBe('boolean');
      expect(typeof verdict?.label).toBe('string');
    },
  );
});
