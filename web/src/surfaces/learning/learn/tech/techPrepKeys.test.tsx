/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { TECH_SKILLS } from '@/content/techSkills.data';

const evaluateTechSkillAnswer = vi.hoisted(() => vi.fn());
vi.mock('@/platform/api/techPrepApi', async (original) => ({
  ...(await original<typeof import('@/platform/api/techPrepApi')>()),
  evaluateTechSkillAnswer,
}));

import { TechInterviewBank } from './TechInterviewBank';
import { TechQuizAndFlashcardsPanel } from './TechQuizAndFlashcardsPanel';
import { TechTimedDrill } from './TechTimedDrill';
import type { TechPrepController } from './useTechPrepController';

const react = TECH_SKILLS.find((skill) => skill.id === 'react')!;

function controllerStub(over: Partial<TechPrepController> = {}): TechPrepController {
  return {
    statsBySkill: {},
    skillStateById: new Map(),
    studyPackItems: [],
    canProDrills: true,
    proDrillsLocked: false,
    signedIn: true,
    isQuestionPracticed: () => false,
    toggleQuestionPracticed: vi.fn(),
    toggleStudyPackItem: vi.fn(),
    logDrillAttempt: vi.fn(),
    ...over,
  } as unknown as TechPrepController;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  evaluateTechSkillAnswer.mockReset();
});

describe('Encyclopedia practice keys', () => {
  it('leaves browser chords alone during the quiz', () => {
    render(
      <TechQuizAndFlashcardsPanel
        skill={react}
        allSkills={TECH_SKILLS}
        controller={controllerStub()}
      />,
    );
    fireEvent.keyDown(window, { key: 'd', metaKey: true });
    fireEvent.keyDown(window, { key: '1', ctrlKey: true });
    expect(screen.queryByRole('button', { name: /Next question|See score/ })).toBeNull();
    fireEvent.keyDown(window, { key: 'd' });
    expect(screen.getByRole('button', { name: /Next question|See score/ })).toBeTruthy();
  });

  it('gives Space and Enter to the card or quiz while its own tab holds focus', () => {
    render(
      <TechQuizAndFlashcardsPanel
        skill={react}
        allSkills={TECH_SKILLS}
        controller={controllerStub()}
      />,
    );
    const quizTab = screen.getByRole('tab', { name: /Keyboard Quiz/ });
    quizTab.focus();
    fireEvent.keyDown(quizTab, { key: 'd' });
    expect(fireEvent.keyDown(quizTab, { key: 'Enter' })).toBe(false);
    expect(screen.queryByRole('button', { name: /Next question|See score/ })).toBeNull();

    // Another tab is a real press.
    const cardsTab = screen.getByRole('tab', { name: /Flashcards \(/ });
    expect(fireEvent.keyDown(cardsTab, { key: ' ', code: 'Space' })).toBe(true);
    fireEvent.click(cardsTab);
    cardsTab.focus();
    expect(screen.queryByRole('button', { name: 'Good' })).toBeNull();
    fireEvent.keyDown(cardsTab, { key: ' ', code: 'Space' });
    expect(screen.getByRole('button', { name: 'Good' })).toBeTruthy();
  });

  it('lets Space press a focused flashcard rating', () => {
    render(
      <TechQuizAndFlashcardsPanel
        skill={react}
        allSkills={TECH_SKILLS}
        controller={controllerStub()}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: /Flashcards \(/ }));
    fireEvent.keyDown(document.body, { code: 'Space' });
    const good = screen.getByRole('button', { name: 'Good' });
    // `false` means the page cancelled the key, which stops the browser's click.
    expect(fireEvent.keyDown(good, { code: 'Space' })).toBe(true);
    expect(screen.getByRole('button', { name: 'Good' })).toBeTruthy();
  });
});

describe('Timed drill', () => {
  it('logs the time spent on the drill that ran, once per grade', () => {
    vi.useFakeTimers();
    const controller = controllerStub();
    render(
      <TechTimedDrill
        skill={react}
        questions={[{ id: 'q', question: 'Why keys?', answer: 'Identity.' } as never]}
        controller={controller}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start timed drill' }));
    act(() => vi.advanceTimersByTime(20_000));
    fireEvent.click(screen.getByRole('button', { name: '10 minutes' }));
    fireEvent.click(screen.getByRole('button', { name: /Finish/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Strong' }));
    fireEvent.click(screen.getByRole('button', { name: 'Strong' }));
    expect(controller.logDrillAttempt).toHaveBeenCalledTimes(1);
    expect(controller.logDrillAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ durationSeconds: 20 }),
    );
  });
});

describe('Question bank', () => {
  const renderBank = (controller = controllerStub(), onGrade = vi.fn()) =>
    render(
      <TechInterviewBank
        skills={TECH_SKILLS.slice(0, 4)}
        controller={controller}
        resumeMatches={new Map()}
        cards={{}}
        onGrade={onGrade}
        onSelectSkill={vi.fn()}
      />,
    );
  const selected = () =>
    within(screen.getByRole('listbox', { name: 'Interview questions' }))
      .getAllByRole('option')
      .findIndex((row) => row.getAttribute('aria-selected') === 'true');

  it('moves on J but not on a browser or app chord', () => {
    renderBank();
    fireEvent.keyDown(window, { key: 'j', metaKey: true });
    expect(selected()).toBe(0);
    fireEvent.keyDown(window, { key: 'j' });
    expect(selected()).toBe(1);
  });

  it('keeps a draft and reveal private to one viewer and schedules only once', () => {
    const grade = vi.fn();
    const first = controllerStub({ viewerScope: 'practice-a' });
    const view = renderBank(first, grade);
    expect(screen.queryByRole('group', { name: 'Rate your recall' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Your practice answer' }), {
      target: { value: 'Private draft' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
    view.unmount();
    const resumed = renderBank(first, grade);
    expect(screen.getByDisplayValue('Private draft')).toBeTruthy();
    const good = screen.getByRole('button', { name: /Good/ });
    fireEvent.click(good);
    fireEvent.click(good);
    expect(grade).toHaveBeenCalledTimes(1);
    resumed.unmount();
    renderBank(controllerStub({ viewerScope: 'practice-b' }), grade);
    expect(screen.queryByDisplayValue('Private draft')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Rate your recall' })).toBeNull();
  });

  it('gives Space to the answer while the selected row holds focus', () => {
    renderBank();
    const list = screen.getByRole('listbox', { name: 'Interview questions' });
    const rows = within(list).getAllByRole('option');
    rows[0]!.focus();
    expect(fireEvent.keyDown(rows[0]!, { key: ' ', code: 'Space' })).toBe(false);
    expect(fireEvent.keyDown(rows[1]!, { key: ' ', code: 'Space' })).toBe(true);
  });

  it('drops a grade that arrives after the learner moved on', async () => {
    let finish: (value: unknown) => void = () => {};
    evaluateTechSkillAnswer.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderBank();
    fireEvent.change(screen.getByRole('textbox', { name: 'Your practice answer' }), {
      target: { value: 'It depends.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Evaluate answer' }));
    fireEvent.keyDown(window, { key: 'j' });
    await act(async () =>
      finish({ ok: true, data: { score: 91, verdict: 'strong', feedback: '', missedPoints: [] } }),
    );
    expect(screen.queryByText('91/100')).toBeNull();
  });
});
