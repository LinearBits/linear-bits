/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { ToastContext } from '@linearbits/shared/ui/toast';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import { InterviewRubricScorecard } from '../board/InterviewRubricScorecard';
import { LivePolls } from '../toolkit/polls/LivePolls';
import { RetroTemplatePicker } from '../toolkit/retro/RetroTemplatePicker';
import { initialRetroState } from '../toolkit/retro/retroLogic';
import { TimerTemplatePicker } from '../toolkit/timer/TimerTemplatePicker';
import { initialTimerState } from '../toolkit/timer/timerLogic';

const tool = vi.hoisted(() => ({ dispatch: vi.fn() }));
vi.mock('../toolkit/toolkitStore', () => ({
  useToolkitTool: () => ({
    state: { polls: [], activeId: null, entries: {} },
    dispatch: tool.dispatch,
    room: { isHost: true, solo: true, live: false, selfId: 'me', peers: [] },
  }),
}));

const push = vi.fn();
const withToasts = (ui: ReactNode) =>
  render(<ToastContext.Provider value={{ push }}>{ui}</ToastContext.Provider>);
const undo = () => act(() => push.mock.calls.at(-1)![2].onClick());

afterEach(() => {
  localStorage.clear();
  resetTemplateLibrariesForTests();
  push.mockReset();
  tool.dispatch.mockReset();
});

describe('TimerTemplatePicker', () => {
  const custom = {
    ...initialTimerState(),
    templateId: 'custom',
    stages: [
      { id: 's1', name: 'Warm up', minutes: 5, description: '' },
      { id: 's2', name: 'Pair', minutes: 20, description: 'Swap at ten' },
    ],
  };

  it('saves the stages on screen, then offers them in the select', async () => {
    withToasts(<TimerTemplatePicker state={custom} dispatch={tool.dispatch} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save as template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save as template' });
    expect(within(dialog).getByText('25 minutes in total')).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'Pairing' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save template' }));

    const option = screen.getByRole<HTMLOptionElement>('option', { name: 'Pairing' });
    fireEvent.change(screen.getByLabelText('Schedule template'), {
      target: { value: option.value },
    });
    expect(tool.dispatch).toHaveBeenLastCalledWith({
      type: 'applyStages',
      templateId: option.value,
      stages: [
        { name: 'Warm up', minutes: 5, description: '' },
        { name: 'Pair', minutes: 20, description: 'Swap at ten' },
      ],
    });
    // The stages written by hand are gone from the clock, but not for good.
    undo();
    expect(tool.dispatch).toHaveBeenLastCalledWith({
      type: 'applyStages',
      templateId: 'custom',
      stages: custom.stages,
    });
  });

  it('starts a built-in schedule from the gallery', async () => {
    withToasts(<TimerTemplatePicker state={initialTimerState()} dispatch={tool.dispatch} />);
    fireEvent.click(screen.getByRole('button', { name: 'Browse schedules' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Panel debrief · 30 min' }));
    expect(tool.dispatch).toHaveBeenCalledWith({
      type: 'applyTemplate',
      templateId: 'panel-debrief-30',
    });
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('RetroTemplatePicker', () => {
  it('keeps a board’s own columns selected when this person has no such template', () => {
    const state = { ...initialRetroState(), templateId: 'my-someone-else' };
    withToasts(<RetroTemplatePicker state={state} dispatch={tool.dispatch} />);
    const select = screen.getByLabelText<HTMLSelectElement>('Retro template');
    expect(select.value).toBe('my-someone-else');
    fireEvent.change(select, { target: { value: 'sailboat' } });
    expect(tool.dispatch).toHaveBeenCalledWith({ type: 'setTemplate', templateId: 'sailboat' });
  });

  it('sends the columns of a saved template with it', async () => {
    const saved = templateLibrary('learn', 'interview-retros').save({
      title: 'Release retro',
      payload: { columns: [{ title: 'Shipped', hint: 'What went out' }] },
    });
    withToasts(<RetroTemplatePicker state={initialRetroState()} dispatch={tool.dispatch} />);
    fireEvent.click(screen.getByRole('button', { name: 'Browse retro templates' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Release retro' }));
    expect(tool.dispatch).toHaveBeenCalledWith({
      type: 'setColumns',
      templateId: saved.id,
      columns: [{ title: 'Shipped', hint: 'What went out' }],
    });
  });
});

describe('poll templates in the composer', () => {
  const question = () => screen.getByLabelText<HTMLInputElement>('Question').value;

  it('swaps an untouched template quietly, and gives typed words back', async () => {
    withToasts(<LivePolls />);
    fireEvent.click(screen.getByRole('radio', { name: 'Fist of five' }));
    expect(question()).toBe('How confident are you in this plan?');
    expect(push).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'Lunch at noon?' } });
    fireEvent.click(screen.getByRole('button', { name: 'More templates' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ship it?' }));
    expect(question()).toBe('Do we release this today?');
    undo();
    expect(question()).toBe('Lunch at noon?');
  });

  it('keeps a saved poll about a candidate private', async () => {
    withToasts(<LivePolls />);
    fireEvent.click(screen.getByRole('radio', { name: 'Hire call' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save as template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save as template' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'Our hire call' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save template' }));
    expect(templateLibrary('learn', 'interview-polls').getState().items[0]).toMatchObject({
      payload: { kind: 'hire', question: 'Initial hire call for this candidate?' },
    });
  });

  it('saves the poll being written with its settings', async () => {
    withToasts(<LivePolls />);
    fireEvent.change(screen.getByLabelText('Question'), { target: { value: 'Snacks?' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Anonymous' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save as template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save as template' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'Snack vote' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save template' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(templateLibrary('learn', 'interview-polls').getState().items[0]).toMatchObject({
      title: 'Snack vote',
      payload: {
        question: 'Snacks?',
        options: ['Yes', 'No', 'Unsure'],
        multi: false,
        anonymous: true,
      },
    });
  });
});

describe('answers in a board template nobody used yet', () => {
  it('stay on the way back to the list, and closing asks before dropping them', async () => {
    templateLibrary('learn', 'interview-polls').save({
      title: 'Where to eat',
      payload: { question: 'Lunch at {{place}}?', options: ['Yes', 'No'] },
      variables: [{ key: 'place', label: 'Place' }],
    });
    withToasts(<LivePolls />);
    const pick = async () =>
      fireEvent.click(await screen.findByRole('button', { name: 'Where to eat' }));
    const place = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Place' });
    const escape = () => fireEvent.keyDown(document, { key: 'Escape' });

    fireEvent.click(screen.getByRole('button', { name: 'More templates' }));
    await pick();
    fireEvent.change(place(), { target: { value: 'Noor' } });
    escape();
    await pick();
    expect(place().value).toBe('Noor');

    escape();
    escape();
    expect(screen.getByRole('alert').textContent).toContain('Your answers will be lost');
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    escape();
    fireEvent.click(screen.getByRole('button', { name: 'Discard answers' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('templates opened from a card on the board', () => {
  it.each([
    [
      'timer',
      () => <TimerTemplatePicker state={initialTimerState()} dispatch={tool.dispatch} />,
      'Browse schedules',
    ],
    [
      'retro',
      () => <RetroTemplatePicker state={initialRetroState()} dispatch={tool.dispatch} />,
      'Browse retro templates',
    ],
    ['polls', () => <LivePolls />, 'More templates'],
    ['scorecard', () => <InterviewRubricScorecard />, 'Browse and edit'],
  ])('%s: a press in the dialog never reaches the card', async (_tool, body, opener) => {
    const card = { onPointerDown: vi.fn(), onClick: vi.fn(), onKeyDown: vi.fn() };
    withToasts(<article {...card}>{body()}</article>);
    fireEvent.click(screen.getByRole('button', { name: opener }));
    const dialog = await screen.findByRole('dialog');
    card.onClick.mockClear();
    const heading = within(dialog).getAllByRole('heading')[0]!;
    fireEvent.pointerDown(heading);
    fireEvent.click(heading);
    fireEvent.keyDown(heading, { key: 'Delete' });
    for (const reached of Object.values(card)) expect(reached).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
