/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DojoPlayBrief } from './DojoPlayBrief';

describe('DojoPlayBrief', () => {
  it('makes the rest of a lesson available without hover or duplicate copy', () => {
    render(
      <DojoPlayBrief
        levelNum={1}
        levelCount={5}
        title="First entries"
        objective="Move the cache node."
        lesson="Find the node in the map. Move it to the front when it is used."
      />,
    );

    expect(screen.getByText('Find the node in the map.')).toBeTruthy();
    const disclosure = screen.getByText('Read full lesson').closest('details');
    expect(disclosure?.open).toBe(false);

    fireEvent.click(screen.getByText('Read full lesson'));

    expect(disclosure?.open).toBe(true);
    expect(screen.getByText('Move it to the front when it is used.')).toBeTruthy();
  });

  it('names level, challenge, goal, rule clauses, and par as columns', () => {
    render(
      <DojoPlayBrief
        levelNum={1}
        levelCount={5}
        title="Two pointers, one pass"
        objective="Find the shortest window whose sum reaches 7."
        par={12}
        detail={[
          'Sum < 7 → Grow — still short of the target',
          'Sum ≥ 7 → Shrink — hunt a shorter window',
          'Best → Recorded automatically',
        ].join('\n')}
        lesson="Both edges of the window only ever move right."
      />,
    );

    expect(screen.getByText('Level')).toBeTruthy();
    expect(screen.getByText('Challenge')).toBeTruthy();
    expect(screen.getByText('Goal')).toBeTruthy();
    expect(screen.getByText('Par')).toBeTruthy();
    expect(screen.getByText('1 / 5')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('actions')).toBeTruthy();
    expect(screen.getByText('Sum < 7')).toBeTruthy();
    expect(screen.getByText('Grow — still short of the target')).toBeTruthy();
    expect(screen.getByText('Sum ≥ 7')).toBeTruthy();
    expect(screen.getByText('Best')).toBeTruthy();
    expect(screen.getByText('Recorded automatically')).toBeTruthy();
  });
});
