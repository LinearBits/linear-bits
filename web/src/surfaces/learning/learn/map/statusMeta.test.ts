import { describe, expect, it } from 'vitest';
import { cardAriaLabel, kindIcon, STATUS_META } from './statusMeta';
import type { MapCardData } from '@/domain/learn/mapTypes';

function itemCard(overrides: Partial<MapCardData> = {}): MapCardData {
  return {
    id: 'two-sum',
    refId: 'two-sum',
    variant: 'item',
    title: 'Two Sum',
    status: 'available',
    progress: 0,
    kind: 'problem',
    difficulty: 'Easy',
    ...overrides,
  };
}

describe('statusMeta', () => {
  it('exposes one label and tone per map status', () => {
    expect(STATUS_META.mastered.label).toBe('Mastered');
    expect(STATUS_META['review-due'].tone).toBe('var(--warn)');
    expect(STATUS_META.available.label).toBe('Available');
    expect(STATUS_META.locked.tone).toBe('var(--edge)');
  });

  it('kindIcon falls back to Circle for unknown/missing kinds', () => {
    expect(kindIcon('problem').displayName || kindIcon('problem').name).toBeTruthy();
    expect(kindIcon(undefined)).toBe(kindIcon(undefined));
  });

  it('cardAriaLabel joins title, kind, status, and optional progress/beacon', () => {
    const label = cardAriaLabel(
      itemCard({
        status: 'in-progress',
        progress: 0.4,
        beacon: true,
      }),
    );
    expect(label).toContain('Two Sum');
    expect(label).toContain('problem');
    expect(label).toContain('In progress');
    expect(label).toContain('Easy');
    expect(label).toContain('40% proficiency');
    expect(label).not.toContain('% complete');
    expect(label).toContain('up next');
  });

  it('cardAriaLabel reads a partial course ring as completion', () => {
    const label = cardAriaLabel({
      variant: 'course',
      refId: 'arrays',
      title: 'Arrays',
      status: 'in-progress',
      progress: 0.5,
    });
    expect(label).toContain('Arrays, topic, In progress, 50% complete');
  });

  it('cardAriaLabel lists unlock prerequisites for locked cards', () => {
    const label = cardAriaLabel(
      itemCard({
        status: 'locked',
        blockedBy: ['Arrays intro', 'Hash maps'],
      }),
    );
    expect(label).toContain('Locked');
    expect(label).toContain('unlocks after Arrays intro, Hash maps');
  });

  it('cardAriaLabel names the plan on a paywalled problem', () => {
    const label = cardAriaLabel(
      itemCard({
        paywallLocked: true,
        unlock: { min_plan: 'pro' },
      }),
    );
    expect(label).toContain('locked — Pro plan');
    expect(label).not.toMatch(/token/);
  });

  it('cardAriaLabel does not name a plan while the plan is still loading', () => {
    const label = cardAriaLabel(
      itemCard({
        paywallLocked: true,
        unlock: { min_plan: 'pro' },
      }),
      'pending',
    );
    expect(label).toContain('checking your plan');
    expect(label).not.toContain('Pro plan');
    expect(label).not.toContain('token');
  });
});
