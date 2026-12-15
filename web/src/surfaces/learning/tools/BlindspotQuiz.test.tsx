/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BLINDSPOT_QUESTION_IDS, resetAnalyticsForTests } from '@/lib/analytics/track';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { memoryTopic } from '@/lib/memory/memoryLanguage';
import { BlindspotQuiz, BLINDSPOT_QUESTIONS } from './BlindspotQuiz';

describe('BlindspotQuiz Diagnostic Tool', () => {
  it('renders initial question with 4 options and progress indicator', () => {
    render(<BlindspotQuiz />);

    expect(screen.getByText(/Algorithm Recall Blindspot Diagnostic/i)).toBeTruthy();
    expect(screen.getByText(/Question 1 of 5/i)).toBeTruthy();
    expect(screen.getByText(BLINDSPOT_QUESTIONS[0]!.question)).toBeTruthy();

    const options = screen.getAllByRole('button');
    expect(options.length).toBe(4);
  });

  it('selects option, shows spatial memory cue, and advances to next question', () => {
    render(<BlindspotQuiz />);

    // Select the correct option for question 1 (A)
    const optA = screen.getByText(/right-- \(decrement right pointer/i);
    fireEvent.click(optA);

    // Feedback displayed
    expect(screen.getByText(/Two Pointers Hall Memory Cue:/i)).toBeTruthy();
    // The cue describes Two Sum II's room as drawn: Leo, the rod rack and the caliper.
    expect(
      screen.getByText(/Two Sum II room — Leo, sorted rod rack \+ brass caliper/),
    ).toBeTruthy();
    expect(screen.queryByText(/Balance Scale|Ness stands/i)).toBeNull();

    // Next button appears
    const nextBtn = screen.getByRole('button', { name: /Next Question/i });
    expect(nextBtn).toBeTruthy();
    fireEvent.click(nextBtn);

    // Now question 2
    expect(screen.getByText(/Question 2 of 5/i)).toBeTruthy();
    expect(screen.getByText(BLINDSPOT_QUESTIONS[1]!.question)).toBeTruthy();
  });

  it('completes all 5 questions and displays diagnostic report with retake capability', () => {
    render(<BlindspotQuiz />);

    // Answer all 5 questions
    for (let i = 0; i < BLINDSPOT_QUESTIONS.length; i++) {
      // Pick first option
      const options = screen.getAllByRole('button');
      const firstOption = options[0];
      if (firstOption) fireEvent.click(firstOption);

      const nextBtn = screen.getByRole('button', {
        name:
          i + 1 < BLINDSPOT_QUESTIONS.length ? /Next Question/i : /View Recall Diagnostic Report/i,
      });
      fireEvent.click(nextBtn);
    }

    // Diagnostic report view
    expect(screen.getByText(/Retention Score/i)).toBeTruthy();
    expect(screen.getByText(/Pattern Diagnostic Breakdown/i)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /Start 14-Day Sprint with Memory Rooms/i }),
    ).toBeTruthy();

    // Click retake
    const retakeBtn = screen.getByRole('button', { name: /Retake Diagnostic/i });
    fireEvent.click(retakeBtn);

    // Back to question 1
    expect(screen.getByText(/Question 1 of 5/i)).toBeTruthy();
  });

  it('keeps keyboard focus on the quiz as it answers, advances and finishes', () => {
    render(<BlindspotQuiz />);
    for (let i = 0; i < BLINDSPOT_QUESTIONS.length; i++) {
      fireEvent.click(screen.getAllByRole('button')[0]!);
      const next = screen.getByRole('button', { name: /next question|view recall/i });
      expect(document.activeElement).toBe(next);
      fireEvent.click(next);
      if (i + 1 < BLINDSPOT_QUESTIONS.length) {
        expect(document.activeElement).toBe(screen.getAllByRole('button')[0]);
      }
    }
    expect(document.activeElement?.textContent).toMatch(/Spatial|Decay|Risk/);
  });

  it('reports each question and the final score to analytics', () => {
    expect(BLINDSPOT_QUESTIONS.map((question) => question.id)).toEqual([...BLINDSPOT_QUESTION_IDS]);
    const target = window as Window & { dataLayer?: Record<string, unknown>[] };
    target.dataLayer = [];
    resetAnalyticsForTests();
    resetConsentForTests();
    setConsent(true);
    try {
      render(<BlindspotQuiz />);
      for (let i = 0; i < BLINDSPOT_QUESTIONS.length; i++) {
        const question = BLINDSPOT_QUESTIONS[i]!;
        // The correct option on the first question, the first option after it.
        const pick = i === 0 ? question.options.findIndex((option) => option.correct) : 0;
        fireEvent.click(screen.getAllByRole('button')[pick]!);
        fireEvent.click(screen.getByRole('button', { name: /next question|view recall/i }));
      }
      const events = (target.dataLayer ?? []).filter((entry) =>
        String(entry.event).startsWith('blindspot_quiz_'),
      );
      const answers = events.filter((entry) => entry.event === 'blindspot_quiz_answer');
      expect(answers.map((entry) => entry.question)).toEqual([...BLINDSPOT_QUESTION_IDS]);
      expect(answers[0]?.outcome).toBe('correct');
      const correct = BLINDSPOT_QUESTIONS.filter((question, i) =>
        i === 0 ? true : Boolean(question.options[0]?.correct),
      ).length;
      const complete = events.find((entry) => entry.event === 'blindspot_quiz_complete');
      expect(complete?.score).toBe(String(correct));
    } finally {
      resetConsentForTests();
      target.dataLayer = [];
    }
  });

  it('takes every hall and cue from the memory-language registry', () => {
    for (const q of BLINDSPOT_QUESTIONS) {
      expect(q.roomName, q.id).toBe(memoryTopic(q.topicId)!.hall);
      expect(q.spatialCue, q.id).not.toMatch(/Milo|Aria|Kael|Vaughn|Balance Scale/);
    }
    // No room of its own: the topic's district guide carries the cue.
    expect(BLINDSPOT_QUESTIONS.find((q) => q.id === 'monotonic-stack')?.spatialCue).toMatch(
      /^Tya · Stack Tower\./,
    );
  });
});
