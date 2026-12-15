/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToolkitRoomScope } from '../toolkit/toolkitRoom';
import { TOOLKIT_TOOLS } from '../toolkit/toolkitRegistry';
import { ToolkitStoreScope } from '../toolkit/toolkitStore';
import { InterviewQuestionBank } from './InterviewQuestionBank';
import { InterviewRubricScorecard } from './InterviewRubricScorecard';
import { QUESTION_STARS_KEY, addCustomQuestion, removeCustomQuestion } from './questionBankPrefs';
import { readScorecardDraft } from './scorecardDraft';

function Toolkit({ children }: { children: ReactNode }) {
  return (
    <ToolkitRoomScope>
      <ToolkitStoreScope tools={TOOLKIT_TOOLS}>{children}</ToolkitStoreScope>
    </ToolkitRoomScope>
  );
}

afterEach(() => localStorage.clear());

// The Tools view keeps its tool mounted while the rail's panel shows the same
// tool: two copies at once must be one state, and neither may save over the other.
describe('a tool mounted twice', () => {
  it('shares one scorecard draft, and the stale copy never overwrites it', () => {
    const view = render(
      <Toolkit>
        <div data-testid="tools-view">
          <InterviewRubricScorecard />
        </div>
        <div data-testid="rail-panel">
          <InterviewRubricScorecard />
        </div>
      </Toolkit>,
    );
    const toolsView = within(screen.getByTestId('tools-view'));
    const railPanel = within(screen.getByTestId('rail-panel'));
    fireEvent.change(railPanel.getByLabelText('Candidate Name'), { target: { value: 'Alex' } });
    fireEvent.click(
      within(railPanel.getByRole('radiogroup', { name: 'Rating for Communication' })).getByRole(
        'radio',
        { name: /4 Exceptional/ },
      ),
    );
    expect((toolsView.getByLabelText('Candidate Name') as HTMLInputElement).value).toBe('Alex');
    expect(
      within(toolsView.getByRole('radiogroup', { name: 'Rating for Communication' }))
        .getByRole('radio', { name: /4 Exceptional/ })
        .getAttribute('aria-checked'),
    ).toBe('true');
    expect(readScorecardDraft()?.candidateName).toBe('Alex');

    // Both copies unmount (the second one last): the saved draft is the edited one.
    view.unmount();
    const saved = JSON.parse(localStorage.getItem('linear-pad:scorecard-draft') ?? 'null');
    expect(saved).toMatchObject({ candidateName: 'Alex', scores: { Communication: 4 } });
  });

  it('shares one set of stars between two question banks', () => {
    render(
      <Toolkit>
        <div data-testid="tools-view">
          <InterviewQuestionBank />
        </div>
        <div data-testid="rail-panel">
          <InterviewQuestionBank />
        </div>
      </Toolkit>,
    );
    const toolsView = within(screen.getByTestId('tools-view'));
    const railPanel = within(screen.getByTestId('rail-panel'));
    act(() => {
      fireEvent.click(railPanel.getByRole('button', { name: 'Star question two-sum-hashmap' }));
    });
    expect(
      toolsView
        .getByRole('button', { name: 'Unstar question two-sum-hashmap' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(JSON.parse(localStorage.getItem(QUESTION_STARS_KEY) ?? '[]')).toEqual([
      'two-sum-hashmap',
    ]);
  });
});

describe('the question bank', () => {
  it('asks twice before deleting your own question and names it by its text', () => {
    act(() =>
      addCustomQuestion({
        id: 'custom-q1',
        text: 'Walk me through a hard bug',
        category: 'behavioral',
        difficulty: 'medium',
        focus: 'behavioral',
        tags: [],
      }),
    );
    try {
      render(
        <Toolkit>
          <InterviewQuestionBank />
        </Toolkit>,
      );
      fireEvent.click(
        screen.getByRole('button', { name: 'Delete your question: Walk me through a hard bug' }),
      );
      expect(screen.getByText('Walk me through a hard bug')).toBeTruthy();
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm delete: Walk me through a hard bug' }),
      );
      expect(screen.queryByText('Walk me through a hard bug')).toBeNull();
    } finally {
      act(() => removeCustomQuestion('custom-q1'));
    }
  });

  it('says so when the copy fails', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('denied');
    });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(
      <Toolkit>
        <InterviewQuestionBank />
      </Toolkit>,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy question two-sum-hashmap' }));
    });
    expect(screen.getByRole('status').textContent).toBe('Could not copy');
  });

  it('keeps "Copied" for the full window after copying the same question again', async () => {
    vi.useFakeTimers();
    try {
      const writeText = vi.fn(async () => {});
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      render(
        <Toolkit>
          <InterviewQuestionBank />
        </Toolkit>,
      );
      const copy = () => screen.getByRole('button', { name: 'Copy question two-sum-hashmap' });
      await act(async () => fireEvent.click(copy()));
      await act(async () => vi.advanceTimersByTime(1500));
      await act(async () => fireEvent.click(copy()));
      await act(async () => vi.advanceTimersByTime(600));
      expect(copy().textContent).toContain('Copied');
    } finally {
      vi.useRealTimers();
    }
  });
});
