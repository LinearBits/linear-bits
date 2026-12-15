import { describe, expect, it } from 'vitest';
import type { ToolContext } from './toolkitStore';
import {
  initialCalibrationState,
  reclaimCalibration,
  reduceCalibration,
} from './calibration/calibrationLogic';
import { initialNotesState, reduceNotes } from './notes/notesLogic';
import { initialPollsState, reducePolls } from './polls/pollsLogic';
import { initialRetroState, reduceRetro } from './retro/retroLogic';
import { TIMER_TOOL } from './timer/timerLogic';
import { isInterviewerResult, pollResultCard, resultNotes, toolResults } from './toolkitResults';

const host: ToolContext = { fromId: 'h', fromName: 'Host', role: 'host', now: 10 };
const ada: ToolContext = { fromId: 'a', fromName: 'Ada', role: 'player', now: 20 };

describe('toolResults', () => {
  it('turns a poll into a tally card with the leader', () => {
    let polls = reducePolls(
      initialPollsState(),
      {
        type: 'create',
        id: 'p1',
        kind: 'yesno',
        question: 'Ship Friday?',
        options: ['Yes', 'No'],
        multi: false,
        anonymous: false,
      },
      host,
    );
    polls = reducePolls(polls, { type: 'vote', pollId: 'p1', optionIds: ['p1-0'] }, ada);
    const { cards } = toolResults('polls', { polls });
    expect(cards).toHaveLength(1);
    expect(cards[0]!.title).toBe('Poll: Ship Friday?');
    expect(cards[0]!.body).toContain('• Yes: 1 (100%) — Ada');
    expect(cards[0]!.body).toContain('Leading: Yes');
    // A poll's own "to board" button puts up the same card.
    expect(pollResultCard(polls.polls[0]!)).toEqual(cards[0]);
  });

  it('marks a hire call and panel calibration as interviewer-only results', () => {
    const hire = reducePolls(
      initialPollsState(),
      {
        type: 'create',
        id: 'p1',
        kind: 'hire',
        question: 'Hire call',
        options: ['Strong yes', 'No'],
        multi: false,
        anonymous: false,
      },
      host,
    );
    expect(isInterviewerResult(pollResultCard(hire.polls[0]!).tags)).toBe(true);
    expect(isInterviewerResult(['poll', 'results'])).toBe(false);
    let calibration = reduceCalibration(
      initialCalibrationState(),
      { type: 'submit', pct: 80, label: 'Hire', templateId: 'balanced' },
      ada,
    );
    calibration = reduceCalibration(calibration, { type: 'setRevealed', revealed: true }, host);
    const [card] = resultNotes('rubric', toolResults('rubric', { calibration }));
    expect(isInterviewerResult(card?.tags)).toBe(true);
  });

  it('says why there is nothing to drop', () => {
    expect(toolResults('polls', { polls: initialPollsState() })).toEqual({
      cards: [],
      empty: 'No poll has votes yet.',
    });
  });

  it('never drops blind retro cards, and drops action items once writing ends', () => {
    let retro = reduceRetro(initialRetroState(), { type: 'setBlind', blind: true }, host);
    retro = reduceRetro(
      retro,
      { type: 'addCard', id: 'c1', columnId: retro.columns[0]!.id, text: 'Secret' },
      ada,
    );
    retro = reduceRetro(
      retro,
      { type: 'addAction', id: 'a1', text: 'Fix CI', ownerName: 'Ada' },
      ada,
    );
    expect(toolResults('retro', { retro }).cards).toEqual([]);
    retro = reduceRetro(retro, { type: 'setPhase', phase: 'vote' }, host);
    retro = reduceRetro(retro, { type: 'vote', cardId: 'c1' }, ada);
    const { cards } = toolResults('retro', { retro });
    expect(cards.map((card) => card.title)).toEqual([
      'Team retro: action items',
      'Team retro: top voted',
    ]);
    expect(cards[0]!.body).toBe('☐ Fix CI — @Ada');
  });

  it('lists decisions and owned action items from Session Notes', () => {
    let notes = reduceNotes(
      initialNotesState(),
      { type: 'add', list: 'decisions', id: 'd1', text: 'Use Postgres', ownerName: '' },
      host,
    );
    notes = reduceNotes(
      notes,
      { type: 'add', list: 'actions', id: 'x1', text: 'Write ADR', ownerName: 'Ada' },
      host,
    );
    const titles = toolResults('notes', { notes }).cards.map((card) => card.title);
    expect(titles).toEqual(['Decisions', 'Action items']);
  });

  it('reports planned against actual time from the timer log', () => {
    let timer = TIMER_TOOL.initial();
    timer = TIMER_TOOL.reduce(timer, { type: 'start' }, { ...host, now: 0 });
    timer = TIMER_TOOL.reduce(timer, { type: 'next' }, { ...host, now: 7 * 60_000 });
    const [card] = toolResults('timer', { timer }).cards;
    expect(card!.title).toBe('Session timing');
    expect(card!.body).toContain(`${timer.stages[0]!.name}: 7 min`);
  });

  it('shares calibration only after the reveal', () => {
    let calibration = reduceCalibration(
      initialCalibrationState(),
      { type: 'submit', pct: 70, label: 'Hire', templateId: 'balanced' },
      ada,
    );
    expect(toolResults('rubric', { calibration }).cards).toEqual([]);
    calibration = reduceCalibration(calibration, { type: 'setRevealed', revealed: true }, host);
    expect(toolResults('rubric', { calibration }).cards[0]!.body).toContain('Ada: 70% — Hire');
  });

  it('never writes a score a new host did not receive as 0%', () => {
    const bea: ToolContext = { fromId: 'b', fromName: 'Bea', role: 'player', now: 30 };
    let calibration = reduceCalibration(
      initialCalibrationState(),
      { type: 'submit', pct: 70, label: 'Hire', templateId: 'balanced' },
      ada,
    );
    // The host left before the reveal: the new host holds Ada's shell, then Bea scores.
    calibration = reclaimCalibration(calibration);
    calibration = reduceCalibration(
      calibration,
      { type: 'submit', pct: 60, label: 'Lean hire', templateId: 'balanced' },
      bea,
    );
    calibration = reduceCalibration(calibration, { type: 'setRevealed', revealed: true }, host);
    const body = toolResults('rubric', { calibration }).cards[0]!.body;
    expect(body).toContain('Ada: score not received');
    expect(body).not.toContain('Ada: 0%');
    expect(body).toContain('Bea: 60% — Lean hire');
  });
});
