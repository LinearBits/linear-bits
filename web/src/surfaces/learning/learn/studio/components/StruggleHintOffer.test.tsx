/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { StruggleSignal } from '@/domain/learn/struggleSignals';
import {
  buildHintLadder,
  resetRevealedHintsForTests,
} from '@/surfaces/learning/panels/reference/hintLadder';
import { StruggleHintOffer } from './StruggleHintOffer';

const signal = (over: Partial<StruggleSignal> = {}): StruggleSignal =>
  ({
    struggling: true,
    intervention: 'offer_hint',
    severity: 'low',
    reason: 'Two misses in a row — want a hint?',
    ...over,
  }) as StruggleSignal;

/** A problem with an authored ladder, so the assertions read against real copy. */
const ITEM = { id: 'prep-arrays-two-sum', summary: 'Return the two indexes.', tags: ['hash-map'] };

afterEach(() => {
  cleanup();
  resetRevealedHintsForTests();
});

describe('StruggleHintOffer', () => {
  it('shows an actual hint when the offer is taken', () => {
    const { hints } = buildHintLadder(ITEM);
    expect(hints.length).toBeGreaterThan(0);
    render(<StruggleHintOffer struggle={signal()} item={ITEM} />);

    expect(screen.queryByTestId('struggle-hints')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show a hint' }));

    expect(screen.getByTestId('struggle-hints').textContent).toContain(hints[0]);
  });

  it('reveals the ladder one step at a time', () => {
    const { hints } = buildHintLadder(ITEM);
    render(<StruggleHintOffer struggle={signal()} item={ITEM} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show a hint' }));

    expect(screen.getByTestId('struggle-hints').textContent).not.toContain(hints[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Reveal next' }));
    expect(screen.getByTestId('struggle-hints').textContent).toContain(hints[1]);
  });

  it('reports the reached tier so the detector can escalate past hints', () => {
    const onHintLevel = vi.fn();
    render(<StruggleHintOffer struggle={signal()} item={ITEM} onHintLevel={onHintLevel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show a hint' }));
    expect(onHintLevel).toHaveBeenLastCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: 'Reveal next' }));
    expect(onHintLevel).toHaveBeenLastCalledWith(2);
  });

  /**
   * The button is the promise; an empty ladder cannot keep it. A problem with no
   * summary and no pattern tags has nothing to reveal, so the nudge stays bare.
   */
  it('withholds the button when there is no hint to give', () => {
    const bare = { id: 'no-such-problem', tags: [] };
    expect(buildHintLadder(bare).hints).toEqual([]);
    render(<StruggleHintOffer struggle={signal()} item={bare} />);
    expect(screen.getByRole('status').textContent).toContain('want a hint?');
    expect(screen.queryByRole('button', { name: 'Show a hint' })).toBeNull();
  });

  it('renders nothing at all when the learner is not struggling', () => {
    const { container } = render(
      <StruggleHintOffer
        struggle={signal({ struggling: false, intervention: 'none' })}
        item={ITEM}
      />,
    );
    expect(container.textContent).toBe('');
  });
});
