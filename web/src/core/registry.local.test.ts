import { describe, expect, it } from 'vitest';
import { loadPlugin } from './registry';

describe('in-repo animation loading', () => {
  it.each(['binary-search', 'prep-arrays-two-sum'])(
    'loads %s through the Learn registry',
    async (id) => {
      const plugin = await loadPlugin(id);
      expect(plugin?.meta.id).toBe(id);
      expect(plugin?.View).toBeTypeOf('function');
    },
  );
});
