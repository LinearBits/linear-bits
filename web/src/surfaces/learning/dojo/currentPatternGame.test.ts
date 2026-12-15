import { describe, expect, it } from 'vitest';
import type { Catalog } from '@/content/catalog';
import { patternGameIdForItem } from './currentPatternGame';

const catalog = (items: Record<string, { id: string; pluginId?: string }>) =>
  ({ getItem: (id: string) => items[id] }) as unknown as Pick<Catalog, 'getItem'>;

describe('patternGameIdForItem', () => {
  it('maps the last problem to the hub game that drills its pattern', () => {
    expect(patternGameIdForItem(catalog({}), 'two-sum-sorted')).toBe('two-pointers');
  });

  it('resolves a catalog card id through its plugin id', () => {
    const items = { 'prep-two-sum-ii': { id: 'prep-two-sum-ii', pluginId: 'two-sum-sorted' } };
    expect(patternGameIdForItem(catalog(items), 'prep-two-sum-ii')).toBe('two-pointers');
  });

  it('has no current pattern for a guest with no history or an unknown id', () => {
    expect(patternGameIdForItem(catalog({}), '')).toBeNull();
    expect(patternGameIdForItem(catalog({}), null)).toBeNull();
    expect(patternGameIdForItem(catalog({}), 'not-a-problem')).toBeNull();
  });
});
