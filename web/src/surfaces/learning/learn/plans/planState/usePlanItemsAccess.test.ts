import { describe, expect, it } from 'vitest';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import type { Item } from '@/content/types';
import { planItemsAccessFor } from './usePlanItemsAccess';

const problem = (id: string, accessTier: 'free' | 'pro'): Item =>
  ({ id, kind: 'problem', title: id, accessTier }) as unknown as Item;

const items = new Map<string, Item>([
  ['free-open', problem('free-open', 'free')],
  ['free-gated', problem('free-gated', 'free')],
  ['pro-only', problem('pro-only', 'pro')],
]);
const catalog = { getItem: (id: string) => items.get(id) };

/** A guest: the free step past the taste window and the Pro step both ask for sign-in. */
const guestVerdict = (id: string): CatalogAccessVerdict =>
  id === 'free-open'
    ? { locked: false, read: true, practice: true }
    : { locked: true, read: true, practice: false, reason: 'sign-in' };

describe('planItemsAccessFor', () => {
  it('promises a free account only when an account opens every locked step', () => {
    expect(planItemsAccessFor(['free-open', 'free-gated'], catalog, guestVerdict)).toEqual({
      openCount: 1,
      lockedCount: 1,
      firstLockedId: 'free-gated',
      signInUnlocks: true,
    });
  });

  it('does not sell a free account for a Pro-library step a guest sees as sign-in', () => {
    const access = planItemsAccessFor(
      ['free-open', 'free-gated', 'pro-only'],
      catalog,
      guestVerdict,
    );
    expect(access.lockedCount).toBe(2);
    expect(access.signInUnlocks).toBe(false);
  });
});
