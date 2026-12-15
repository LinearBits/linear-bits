/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const pullContentPatternQuests = vi.hoisted(() => vi.fn());

vi.mock('@/platform/api/contentApi', () => ({ pullContentPatternQuests }));
vi.mock('@/store/persistence/assessments', () => ({
  assessmentFor: () => null,
  useAssessments: () => ({ results: {} }),
}));

import { PatternQuestPicker } from './PatternQuestPicker';

describe('PatternQuestPicker public metadata boundary', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows a retry state instead of falling back to authored banks', async () => {
    pullContentPatternQuests.mockResolvedValue(null);

    render(<PatternQuestPicker onPick={vi.fn()} onBack={vi.fn()} />);

    expect((await screen.findByRole('alert')).textContent).toContain('could not be loaded');
    expect(screen.queryByText('Graphs Pattern Quest')).toBeNull();
  });

  it('selects the route topic from the checkpoint id when the catalog topic is synthetic', async () => {
    const onPick = vi.fn();
    pullContentPatternQuests.mockResolvedValue([
      {
        id: 'graphs-pattern-quest',
        topicId: 'graphs-pattern-quest-topic',
        title: 'Graphs Pattern Quest',
        summary: 'Summary only.',
        passPct: 100,
        drawCount: 10,
        questionCount: 48,
      },
    ]);

    render(<PatternQuestPicker onPick={onPick} onBack={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: /Graphs Pattern Quest/i }));
    expect(onPick).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'graphs-pattern-quest', topicId: 'graphs', questionCount: 48 }),
    );
    expect(onPick.mock.calls[0]?.[0]).not.toHaveProperty('questions');
  });
});
