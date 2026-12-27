/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { ToastContext } from '@linearbits/shared/ui/toast';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import { StudyBoardOverview } from './StudyBoardOverview';
import { addStudyAgendaItem, readStudyBoard, updateStudyBrief } from './studyBoardDocument';
import type { StudyBoardApi } from './useStudyBoardDocument';
import { STUDY_PLAN_TEMPLATES, readPlanSteps } from './studyPlanTemplates';

const push = vi.fn();

function boardOf(snapshot: Partial<StudyBoardApi>) {
  const board = {
    brief: '',
    agenda: [],
    problems: [],
    cards: [],
    posts: [],
    focusId: '',
    reactions: [],
    canEdit: true,
    updateBrief: vi.fn(),
    addAgendaItem: vi.fn(),
    addAgendaItems: vi.fn((steps: readonly string[]) => steps.map((_, index) => `new-${index}`)),
    setAgendaDone: vi.fn(),
    removeAgendaItem: vi.fn(),
    ...snapshot,
  };
  return board as unknown as StudyBoardApi & typeof board;
}

const tree = (board: StudyBoardApi) => (
  <ToastContext.Provider value={{ push }}>
    <StudyBoardOverview board={board} />
  </ToastContext.Provider>
);

afterEach(() => {
  localStorage.clear();
  resetTemplateLibrariesForTests();
  push.mockReset();
});

async function openWorkshop() {
  fireEvent.click(screen.getByRole('button', { name: 'Start from a plan' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Behavioral story workshop' }));
}

describe('StudyBoardOverview plans', () => {
  const workshop = STUDY_PLAN_TEMPLATES.find((item) => item.id === 'story-workshop')!;
  const goal = workshop.payload['goal']!;

  it('adds the goal under what is written and the steps after the agenda', async () => {
    const board = boardOf({ brief: 'Bring coffee.' });
    const view = render(tree(board));
    await openWorkshop();
    const written = `Bring coffee.\n\n${goal}`;
    expect(board.updateBrief).toHaveBeenCalledWith(written);
    expect(board.addAgendaItems).toHaveBeenCalledWith(readPlanSteps(workshop.payload['steps']));

    // Undo takes back the steps, and the goal only while nobody has built on it.
    const later = boardOf({ brief: `${written} Yes!` });
    view.rerender(tree(later));
    act(() => push.mock.calls[0]![2].onClick());
    expect(later.removeAgendaItem).toHaveBeenCalledTimes(5);
    expect(later.updateBrief).not.toHaveBeenCalled();
  });

  it('says what did not fit', async () => {
    const full = boardOf({
      brief: 'x'.repeat(1999),
      addAgendaItems: vi.fn(() => ['new-0', 'new-1']),
    });
    const view = render(tree(full));
    await openWorkshop();
    expect(full.updateBrief).not.toHaveBeenCalled();
    expect(push.mock.calls[0]![0]).toBe(
      'Added 2 of 5 steps from “Behavioral story workshop”. The brief has no room for its goal.',
    );

    // Nothing landed at all: no "Added", and nothing to undo.
    push.mockReset();
    view.rerender(tree(boardOf({ brief: 'x'.repeat(1999), addAgendaItems: vi.fn(() => []) })));
    await openWorkshop();
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0]![0]).toMatch(/^Did not add/);
    expect(push.mock.calls[0]![2]).toBeUndefined();
  });

  it('puts the brief back when it is untouched', async () => {
    const board = boardOf({});
    const view = render(tree(board));
    await openWorkshop();
    const later = boardOf({ brief: goal });
    view.rerender(tree(later));
    act(() => push.mock.calls[0]![2].onClick());
    expect(later.updateBrief).toHaveBeenCalledWith('');
  });

  it('saves the board’s goal and steps as a plan', async () => {
    const agenda = ['Warm up', 'Two problems'].map((text, index) => ({
      id: `a${index}`,
      text,
      done: false,
      author: 'Me',
      createdAt: index,
    }));
    render(tree(boardOf({ brief: 'Trees by Friday\nBring notes', agenda })));
    fireEvent.click(screen.getByRole('button', { name: 'Save this plan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save as template' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'Tree night' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Save/ }));
    await act(async () => undefined);
    expect(templateLibrary('learn', 'study-plans').getState().items[0]).toMatchObject({
      title: 'Tree night',
      payload: { goal: 'Trees by Friday\nBring notes', steps: 'Warm up\nTwo problems' },
    });
  });

  it('offers no plan to someone who may only look', () => {
    render(tree(boardOf({ canEdit: false })));
    expect(screen.queryByRole('button', { name: 'Start from a plan' })).toBeNull();
  });
});

describe('agenda order', () => {
  it('keeps steps added together in the order they were given', () => {
    const doc = new Y.Doc();
    updateStudyBrief(doc, '');
    const steps = Array.from({ length: 12 }, (_, index) => `Step ${index}`);
    const at = Date.now();
    steps.forEach((step, index) => addStudyAgendaItem(doc, step, 'Me', at + index));
    expect(readStudyBoard(doc).agenda.map((item) => item.text)).toEqual(steps);
  });
});
