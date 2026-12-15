/** @vitest-environment happy-dom */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ToolkitRoomScope } from '../toolkit/toolkitRoom';
import { TOOLKIT_TOOLS } from '../toolkit/toolkitRegistry';
import { ToolkitStoreScope } from '../toolkit/toolkitStore';
import { InterviewRubricScorecard } from './InterviewRubricScorecard';
import { resetScorecardDraft } from './scorecardDraft';

afterEach(() => {
  resetScorecardDraft();
  localStorage.clear();
});

describe('InterviewRubricScorecard', () => {
  it('scores what was rated, not unrated criteria as zeros', () => {
    const { container } = render(
      <ToolkitRoomScope>
        <ToolkitStoreScope tools={TOOLKIT_TOOLS}>
          <InterviewRubricScorecard />
        </ToolkitStoreScope>
      </ToolkitRoomScope>,
    );
    fireEvent.click(
      within(screen.getByRole('radiogroup', { name: 'Rating for Communication' })).getByRole(
        'radio',
        { name: /4 Exceptional/ },
      ),
    );
    expect(container.querySelector('.interview-rubric-scorecard__score-number')?.textContent).toBe(
      '100%',
    );
    expect(
      container.querySelector('.interview-rubric-scorecard__recommendation-badge')?.textContent,
    ).toBe('Strong Hire');
  });

  it('asks once more before a reset wipes the evaluation, and offers no dead share link', () => {
    render(
      <ToolkitRoomScope>
        <ToolkitStoreScope tools={TOOLKIT_TOOLS}>
          <InterviewRubricScorecard />
        </ToolkitStoreScope>
      </ToolkitRoomScope>,
    );
    const communication = () =>
      within(screen.getByRole('radiogroup', { name: 'Rating for Communication' })).getByRole(
        'radio',
        { name: /3 Solid/ },
      );
    fireEvent.click(communication());
    const reset = screen.getByRole('button', { name: /Reset/ });
    fireEvent.click(reset);
    expect(communication().getAttribute('aria-checked')).toBe('true');
    expect(reset.textContent).toContain('Reset all scores?');
    fireEvent.click(reset);
    expect(communication().getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('button', { name: /shareable evaluation link/ })).toBeNull();
  });
});
