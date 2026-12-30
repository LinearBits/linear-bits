/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BLINDSPOT_QUESTION_IDS, resetAnalyticsForTests } from '@/lib/analytics/track';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { memoryTopic } from '@/lib/memory/memoryLanguage';
import { BlindspotQuiz, BLINDSPOT_QUESTIONS } from './BlindspotQuiz';

describe('Algorithm Recall Quiz', () => {
  it('keeps equal temperatures pending until a warmer day arrives', () => {
    const question = BLINDSPOT_QUESTIONS.find((q) => q.id === 'monotonic-stack')!;
    expect(
      question.options.filter((option) => option.correct).map((option) => option.text),
    ).toEqual([
      'When the stack is empty or the temperature at the top is greater than or equal to T[i]',
    ]);
    expect(question.explanation).toContain('[70, 70, 71]');
  });
  it('renders initial question with 4 options and progress indicator', () => {
    render(<BlindspotQuiz />);

    expect(screen.getByText(/Algorithm Recall Quiz/i)).toBeTruthy();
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
        name: i + 1 < BLINDSPOT_QUESTIONS.length ? /Next Question/i : /View results/i,
      });
      fireEvent.click(nextBtn);
    }

    // Diagnostic report view
    expect(screen.getByText(/Quiz score/i)).toBeTruthy();
    expect(screen.getByText(/Results by topic/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Try the Two Sum room/i })).toBeTruthy();

    // Click retake
    const retakeBtn = screen.getByRole('button', { name: /Retake quiz/i });
    fireEvent.click(retakeBtn);

    // Back to question 1
    expect(screen.getByText(/Question 1 of 5/i)).toBeTruthy();
  });

  it('retries only missed questions, then restores the full quiz', () => {
    render(<BlindspotQuiz />);
    for (const [index, question] of BLINDSPOT_QUESTIONS.entries()) {
      const choice = question.options.findIndex((option) => option.correct !== (index === 0));
      fireEvent.click(screen.getAllByRole('button')[choice]!);
      fireEvent.click(screen.getByRole('button', { name: /next question|view results/i }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Retry missed (1)' }));
    expect(screen.getByText('Question 1 of 1')).toBeTruthy();
    expect(screen.getByText(BLINDSPOT_QUESTIONS[0]!.question)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button')[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'View results' }));
    expect(screen.getByText('You got 1 of 1 right')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retake full quiz' }));
    expect(screen.getByText('Question 1 of 5')).toBeTruthy();
  });

  it('keeps keyboard focus on the quiz as it answers, advances and finishes', () => {
    render(<BlindspotQuiz />);
    for (let i = 0; i < BLINDSPOT_QUESTIONS.length; i++) {
      fireEvent.click(screen.getAllByRole('button')[0]!);
      const next = screen.getByRole('button', { name: /next question|view results/i });
      expect(document.activeElement).toBe(next);
      fireEvent.click(next);
      if (i + 1 < BLINDSPOT_QUESTIONS.length) {
        expect(document.activeElement).toBe(screen.getAllByRole('button')[0]);
      }
    }
    expect(document.activeElement?.textContent).toMatch(/You got \d of 5 right/);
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
        fireEvent.click(screen.getByRole('button', { name: /next question|view results/i }));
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
