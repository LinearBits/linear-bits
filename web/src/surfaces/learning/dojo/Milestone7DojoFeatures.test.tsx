// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DUEL_ROUNDS } from './duel/duelQuestionBank';
import { EXTENDED_BLINDSPOT_QUESTIONS } from './quiz/blindspotQuestionBank';
import { BlindspotQuiz, BLINDSPOT_QUESTIONS } from './quiz/BlindspotQuiz';
import {
  DojoInterviewPills,
  filterDojoByInterviewLens,
  INTERVIEW_ESSENTIAL_15_IDS,
} from './DojoInterviewPills';

describe('Milestone 7 Dojo Duel, Blindspot Quiz, and Hub filters', () => {
  it('ships 36 unique interview duel rounds mapped to valid memory rooms', () => {
    expect(DUEL_ROUNDS.length).toBeGreaterThanOrEqual(36);
    const ids = new Set(DUEL_ROUNDS.map((r) => r.id));
    expect(ids.size).toBe(DUEL_ROUNDS.length);
    for (const round of DUEL_ROUNDS) {
      expect(round.roomName.length).toBeGreaterThan(0);
      expect(round.guide.length).toBeGreaterThan(0);
    }
  });

  it('expands Blindspot Quiz with 20 extended questions (=25 total) switchable via deck select', () => {
    expect(BLINDSPOT_QUESTIONS).toHaveLength(5);
    expect(EXTENDED_BLINDSPOT_QUESTIONS).toHaveLength(20);

    render(<BlindspotQuiz />);
    expect(screen.getByText('Question 1 of 5')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Quiz deck size'), { target: { value: 'full-25' } });
    expect(screen.getByText('Question 1 of 25')).toBeTruthy();
  });

  it('filters Dojo games down to Interview Essential 15 and unmastered weak spots', () => {
    expect(INTERVIEW_ESSENTIAL_15_IDS.size).toBe(15);
    const games = [
      { id: 'two-pointers', title: 'Two Pointers' } as never,
      { id: 'dp-coins', title: 'DP Coins' } as never,
      { id: 'vim', title: 'Vim Maze' } as never,
    ];
    const essential = filterDojoByInterviewLens(games, 'essential-15', () => ({
      completed: 0,
      total: 3,
      stars: 0,
      maxStars: 9,
      mastered: false,
    }));
    expect(essential).toHaveLength(2);

    const onChange = vi.fn();
    render(
      <DojoInterviewPills
        lens="all"
        essentialCount={15}
        unmasteredEssentialCount={8}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByTestId('dojo-essential-15-btn'));
    expect(onChange).toHaveBeenCalledWith('essential-15');
  });
});
