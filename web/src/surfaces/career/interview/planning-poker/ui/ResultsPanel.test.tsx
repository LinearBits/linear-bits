/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PokerStats } from '../logic';

vi.mock('../chrome', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../chrome')>()),
  playCue: vi.fn(),
}));

import { ResultsPanel } from './ResultsPanel';

const stats: PokerStats = {
  count: 2,
  numericCount: 2,
  average: 11.5,
  median: 11.5,
  min: 2,
  max: 21,
  p50: 11.5,
  p90: 21,
  spread: 19,
  stdDev: 9.5,
  tightness: 0.1,
  mode: ['2', '21'],
  distribution: [
    { face: '2', count: 1, special: false },
    { face: '21', count: 1, special: false },
  ],
  consensus: false,
  agreement: 0.5,
  suggested: '13',
  lowVoters: ['a'],
  highVoters: ['b'],
  outlierDebate: { lowFace: '2', highFace: '21', lowVoters: ['a'], highVoters: ['b'], spread: 19 },
  confidenceSummary: null,
};

describe('ResultsPanel outlier debate timer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('starts a fresh debate after the clock has run out', () => {
    render(
      <ResultsPanel
        stats={stats}
        numericDeck
        isHost
        finalEstimate={null}
        onAccept={vi.fn()}
        nextStoryId={null}
        onAcceptAndNext={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTitle('Start 60s debate timer'));
    act(() => vi.advanceTimersByTime(61_000));
    expect(screen.getByText('0s')).toBeTruthy();

    fireEvent.click(screen.getByTitle('Start 60s debate timer'));
    act(() => vi.advanceTimersByTime(1_000));
    expect(screen.getByText('59s')).toBeTruthy();
    expect(screen.getByTitle('Pause timer')).toBeTruthy();
  });
});
