/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { TECH_SKILLS } from '@/content/techSkills.data';
import { PrepHome } from './PrepHome';
import type { PrepQuestion } from './prepQuestions';
import type { PrepRun } from './prepRoute';
import { PrepSession } from './PrepSession';
import { gradeTopicCard, type TopicReviewCards } from './topicReviewCards';

const skillById = new Map(TECH_SKILLS.map((skill) => [skill.id, skill]));
const reactSet: PrepRun = { kind: 'set', skillIds: ['react'], length: 5, level: 'core' };

function Session({
  run,
  initial = {},
  onGrade,
  onExit = () => {},
  onOpenConcept = () => {},
}: {
  run: PrepRun;
  initial?: TopicReviewCards;
  onGrade?: (question: PrepQuestion, rating: number) => void;
  onExit?: () => void;
  onOpenConcept?: (skillId: string, conceptId: string) => void;
}) {
  const [cards, setCards] = useState(initial);
  return (
    <PrepSession
      run={run}
      skillById={skillById}
      cards={cards}
      settled
      onGrade={(question, rating) => {
        onGrade?.(question, rating);
        setCards((now) => ({
          ...now,
          [question.id]: gradeTopicCard(question, now[question.id], rating),
        }));
      }}
      onExit={onExit}
      onOpenConcept={onOpenConcept}
    />
  );
}

afterEach(cleanup);

describe('PrepSession', () => {
  it('hides the answer until asked, then grades from the keyboard', async () => {
    const onGrade = vi.fn();
    render(<Session run={reactSet} onGrade={onGrade} />);
    const first = await screen.findByRole('heading', { level: 3 });
    expect(document.activeElement).toBe(first);
    expect(screen.getByText('1 of 5')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'How well did you know it?' })).toBeNull();

    fireEvent.keyDown(document.body, { key: '3' });
    expect(onGrade).not.toHaveBeenCalled();
    const draft = screen.getByRole('textbox', { name: 'Your answer (optional)' });
    fireEvent.change(draft, { target: { value: 'State, parent or context' } });
    fireEvent.keyDown(draft, { key: ' ' });
    expect(screen.queryByText('You wrote')).toBeNull();
    fireEvent.keyDown(draft, { key: 'Enter', metaKey: true });
    expect(screen.getByText('State, parent or context')).toBeTruthy();

    const asked = first.textContent;
    fireEvent.keyDown(document.body, { key: '3' });
    expect(onGrade).toHaveBeenCalledTimes(1);
    expect(onGrade.mock.calls[0]![1]).toBe(3);
    expect(screen.getByRole('heading', { level: 3 }).textContent).not.toBe(asked);
    expect(screen.getByText('2 of 5')).toBeTruthy();
  });

  it('pauses grading and restores deferred drafts without recording a grade', async () => {
    const onGrade = vi.fn();
    render(<Session run={reactSet} onGrade={onGrade} />);
    const first = (await screen.findByRole('heading', { level: 3 })).textContent;
    const draft = screen.getByRole('textbox', { name: 'Your answer (optional)' });
    fireEvent.change(draft, { target: { value: 'My draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.keyDown(document.body, { key: ' ' });
    fireEvent.keyDown(document.body, { key: '3' });
    expect(onGrade).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    fireEvent.click(screen.getByRole('button', { name: 'Answer later' }));
    expect(onGrade).not.toHaveBeenCalled();
    expect(screen.getByText('1 of 5')).toBeTruthy();
    for (let i = 0; i < 4; i++) {
      fireEvent.keyDown(document.body, { key: ' ' });
      fireEvent.keyDown(document.body, { key: '3' });
    }
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(first);
    expect(screen.getByDisplayValue('My draft')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Answer later' })).toBeNull();
  });

  it('suggests a grade from the points ticked', async () => {
    render(<Session run={reactSet} />);
    await screen.findByRole('heading', { level: 3 });
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    const points = within(screen.getByRole('group', { name: /Which of these did you say/ }));
    const boxes = points.getAllByRole('checkbox');
    const grades = within(screen.getByRole('group', { name: 'How well did you know it?' }));
    const suggested = () =>
      grades.getAllByRole('button').find((button) => button.className.includes('is-suggested'))
        ?.textContent;
    expect(suggested()).toBeUndefined();
    fireEvent.click(boxes[0]!);
    expect(suggested()).toMatch(/^(Again|Hard)/);
    for (const box of boxes.slice(1)) fireEvent.click(box);
    expect(suggested()).toMatch(/^Good/);
  });

  it('asks a missed question again and ends with what to reread', async () => {
    const onOpenConcept = vi.fn();
    const onExit = vi.fn();
    render(<Session run={reactSet} onOpenConcept={onOpenConcept} onExit={onExit} />);
    const missed = (await screen.findByRole('heading', { level: 3 })).textContent!;
    const asked: string[] = [];
    for (let turn = 0; turn < 6; turn += 1) {
      asked.push(screen.getByRole('heading', { level: 3 }).textContent!);
      fireEvent.keyDown(document.body, { key: ' ' });
      fireEvent.keyDown(document.body, { key: turn === 0 ? '1' : '3' });
    }
    expect(asked.filter((question) => question === missed)).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'You knew 4 of 5' })).toBeTruthy();
    const again = within(screen.getByRole('region', { name: 'Read these again' }));
    expect(again.getByText(missed)).toBeTruthy();
    fireEvent.click(again.getByRole('button', { name: /^React: / }));
    expect(onOpenConcept).toHaveBeenCalledWith('react', expect.any(String));
    fireEvent.click(screen.getByRole('button', { name: 'Practice missed questions' }));
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(missed);
    expect(screen.getByText('1 of 1')).toBeTruthy();
    fireEvent.keyDown(document.body, { key: ' ' });
    fireEvent.keyDown(document.body, { key: '3' });
    expect(screen.getByRole('heading', { name: 'You knew 1 of 1' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onExit).toHaveBeenCalled();
  });

  it('reviews only what is due, and says so when nothing is', async () => {
    const due = {
      ...gradeTopicCard({ id: 'react-guide-index-key-bug', skillId: 'react' }, undefined, 3),
      due: Date.now() - 1000,
    };
    render(<Session run={{ kind: 'due' }} initial={{ [due.questionId]: due }} />);
    expect(await screen.findByText('1 of 1')).toBeTruthy();
    cleanup();
    render(<Session run={{ kind: 'due' }} />);
    expect(await screen.findByRole('heading', { name: 'Nothing is due' })).toBeTruthy();
  });
});

describe('PrepHome', () => {
  function home(props: Partial<Parameters<typeof PrepHome>[0]> = {}) {
    const onStart = vi.fn();
    render(
      <PrepHome
        skills={TECH_SKILLS}
        skillById={skillById}
        cards={{}}
        settled
        initialSkillIds={[]}
        resumeSkillIds={new Set()}
        onStart={onStart}
        onOpenSkill={() => {}}
        {...props}
      />,
    );
    return onStart;
  }

  it('starts a set over the chosen topics, level and length', () => {
    const onStart = home({ initialSkillIds: ['react', 'not-a-topic'] });
    const topics = () =>
      within(screen.getByRole('list', { name: 'Topics in this set' }))
        .getAllByRole('button', { name: /^Remove / })
        .map((button) => button.getAttribute('aria-label'));
    expect(topics()).toEqual(['Remove React']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Add a topic' }), {
      target: { value: 'redis' },
    });
    expect(topics()).toEqual(['Remove React', 'Remove Redis']);
    fireEvent.click(screen.getByRole('radio', { name: 'Core' }));
    fireEvent.click(screen.getByRole('radio', { name: '5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start practice' }));
    expect(onStart).toHaveBeenCalledWith({
      kind: 'set',
      skillIds: ['react', 'redis'],
      length: 5,
      level: 'core',
    });
  });

  it('offers the resume topics first and the review when something is due', () => {
    const card = gradeTopicCard({ id: 'x', skillId: 'react' }, undefined, 3);
    const onStart = home({
      resumeSkillIds: new Set(['redis']),
      cards: { x: { ...card, due: Date.now() - 1 } },
    });
    expect(screen.getByRole('button', { name: 'My resume' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('heading', { name: '1 question due' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review now' }));
    expect(onStart).toHaveBeenCalledWith({ kind: 'due' });
  });
});
