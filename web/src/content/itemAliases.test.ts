import { describe, expect, it } from 'vitest';
import { canonicalItemId, problemContentIdForItem } from '@/lib/content/itemAliases';

describe('canonicalItemId', () => {
  it('maps a legacy id to its curated twin and passes others through', () => {
    expect(canonicalItemId('imp-26-subsets')).toBe('subsets');
    expect(canonicalItemId('two-sum')).toBe('two-sum');
  });

  it('never resolves an Object.prototype member for a URL-supplied id', () => {
    for (const id of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(canonicalItemId(id)).toBe(id);
    }
  });
});

describe('problemContentIdForItem', () => {
  it('never resolves an Object.prototype member for an item id', () => {
    for (const id of ['constructor', 'toString', '__proto__']) {
      expect(problemContentIdForItem({ id })).toBe(id);
      expect(problemContentIdForItem({ id: 'x', pluginId: id })).toBe(id);
    }
  });
});
