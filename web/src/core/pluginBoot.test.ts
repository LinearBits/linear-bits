import { describe, expect, it } from 'vitest';
import { PACK_PROBLEM_SUMMARY, PLUGIN_MANIFEST_NUMBERS } from '@/lib/_generated/catalogBoot';
import { hasPluginMeta } from './pluginBoot';
import { PLUGIN_META_SUMMARY } from './pluginMetaSummary';

describe('plugin boot index', () => {
  it('preserves every manifest number and unnumbered ID in lookup order', () => {
    expect(Object.entries(PLUGIN_MANIFEST_NUMBERS)).toEqual(
      Object.entries(PLUGIN_META_SUMMARY).map(([id, entry]) => [id, entry.n ?? null]),
    );
  });

  it('recognizes built-in and installed IDs without matching prototype properties', () => {
    for (const id of [...Object.keys(PLUGIN_META_SUMMARY), ...Object.keys(PACK_PROBLEM_SUMMARY)]) {
      expect(hasPluginMeta(` ${id.toUpperCase()} `)).toBe(true);
    }
    expect(hasPluginMeta('constructor')).toBe(false);
    expect(hasPluginMeta('__proto__')).toBe(false);
  });
});
