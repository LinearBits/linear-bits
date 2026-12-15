import { describe, expect, it } from 'vitest';
import type { StudioTab } from '@/lib/canvas/studioTabs';
import { studioTabAfter, studioTabBefore } from './studioArcNav';

const tabs = (ids: string[]): StudioTab[] =>
  ids.map((id) => ({
    id,
    label: id,
    icon: (() => null) as unknown as StudioTab['icon'],
    group: 'start',
    render: 'panel',
  }));

describe('studioArcNav', () => {
  it('studioTabAfter returns the following tab', () => {
    const order = tabs(['overview', 'quiz', 'recall', 'assemble']);
    expect(studioTabAfter(order, 'quiz')?.id).toBe('recall');
    expect(studioTabAfter(order, 'recall')?.id).toBe('assemble');
    expect(studioTabAfter(order, 'assemble')).toBeUndefined();
    expect(studioTabAfter(order, 'missing')).toBeUndefined();
  });

  it('studioTabBefore returns the preceding tab', () => {
    const order = tabs(['overview', 'run', 'quiz']);
    expect(studioTabBefore(order, 'run')?.id).toBe('overview');
    expect(studioTabBefore(order, 'quiz')?.id).toBe('run');
    expect(studioTabBefore(order, 'overview')).toBeUndefined();
    expect(studioTabBefore(order, 'missing')).toBeUndefined();
  });
});
