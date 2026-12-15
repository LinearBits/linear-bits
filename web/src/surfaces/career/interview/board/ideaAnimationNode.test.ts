import { describe, expect, it, vi } from 'vitest';
import {
  animationPreset,
  animationTitle,
  nextAnimationId,
  resolveAnimationId,
  stepToFollow,
} from './ideaAnimationNode';

vi.mock('@/content/problemAnimations', () => ({
  listProblemAnimations: (item: { id: string }) =>
    item.id === 'two-sum'
      ? [
          { id: 'two-sum', title: 'Two Sum' },
          { id: 'two-sum-sorted', title: 'Two Sum', variant: 'Sorted' },
        ]
      : [],
}));

const ANIMATIONS = [
  { id: 'two-sum', title: 'Two Sum' },
  { id: 'two-sum-sorted', title: 'Two Sum', variant: 'Sorted' },
];

describe('ideaAnimationNode', () => {
  it('names the card after the problem, or its variant', () => {
    expect(animationTitle('Two Sum')).toBe('Two Sum · replay');
    expect(animationTitle('Two Sum', ANIMATIONS[1])).toBe('Two Sum · Sorted');
  });

  it('builds the card: default replay carries no variant, a known variant is kept', () => {
    const item = { id: 'two-sum', title: 'Two Sum' };
    expect(animationPreset('two-sum', item)).toEqual({
      kind: 'animation',
      title: 'Two Sum · replay',
      referenceId: 'two-sum',
      color: 'lavender',
    });
    expect(animationPreset('two-sum', item, 'two-sum-sorted')).toMatchObject({
      title: 'Two Sum · Sorted',
      meta: { animation: 'two-sum-sorted' },
    });
    // An unknown variant on a known problem falls back to the default replay.
    expect(animationPreset('two-sum', item, 'nope')?.meta).toBeUndefined();
    // No catalog item yet (offline, early): keep the asked variant for later.
    expect(animationPreset('later', undefined, 'later-v2')).toMatchObject({
      title: 'Later · replay',
      meta: { animation: 'later-v2' },
    });
    expect(animationPreset('', item)).toBeNull();
  });

  it('resolves the replay a card plays and cycles variants', () => {
    expect(resolveAnimationId({ meta: {} }, ANIMATIONS)).toBe('two-sum');
    expect(resolveAnimationId({ meta: { animation: 'two-sum-sorted' } }, ANIMATIONS)).toBe(
      'two-sum-sorted',
    );
    expect(resolveAnimationId({ meta: { animation: 'gone' } }, ANIMATIONS)).toBe('two-sum');
    expect(resolveAnimationId({ meta: {} }, [])).toBeNull();
    expect(nextAnimationId('two-sum', ANIMATIONS)).toBe('two-sum-sorted');
    expect(nextAnimationId('two-sum-sorted', ANIMATIONS)).toBe('two-sum');
    expect(nextAnimationId('two-sum', ANIMATIONS.slice(0, 1))).toBeNull();
  });

  it('follows a shared step only when someone else chose it', () => {
    expect(stepToFollow(4, 0, 8, null)).toBe(4);
    // Our own frame, or our own write echoing back: stay.
    expect(stepToFollow(4, 4, 8, null)).toBeNull();
    expect(stepToFollow(4, 5, 8, 4)).toBeNull();
    // Clamped into the walk, ignored without one.
    expect(stepToFollow(40, 0, 8, null)).toBe(7);
    expect(stepToFollow(-3, 2, 8, null)).toBe(0);
    expect(stepToFollow(4, 0, 0, null)).toBeNull();
    expect(stepToFollow('4', 0, 8, null)).toBeNull();
  });
});
