/**
 * What the host publishes to the room (`ToolDef.publish`) and the reducer
 * guards a hand-built guest frame meets.
 */
import { describe, expect, it } from 'vitest';
import { clampInt, isId } from './shared';
import type { ToolContext } from './toolkitStore';
import {
  CALIBRATION_TOOL,
  reduceCalibration,
  initialCalibrationState,
} from './calibration/calibrationLogic';
import { NOTES_TOOL, initialNotesState, reduceNotes } from './notes/notesLogic';
import { PICKER_TOOL, initialPickerState, tickPicker } from './picker/pickerLogic';
import { POLLS_TOOL, initialPollsState, reducePolls, tallyPoll } from './polls/pollsLogic';
import { PULSE_TOOL, initialPulseState, reducePulse } from './pulse/pulseLogic';
import { RETRO_TOOL, initialRetroState, reduceRetro } from './retro/retroLogic';
import { TIMER_TOOL } from './timer/timerLogic';

const host: ToolContext = { fromId: 'h', fromName: 'Host', role: 'host', now: 10 };
const ada: ToolContext = { fromId: 'ada-1', fromName: 'Ada', role: 'player', now: 20 };
const bea: ToolContext = { fromId: 'bea-2', fromName: 'Bea', role: 'player', now: 30 };

describe('published projections', () => {
  it('an anonymous poll reaches the room as counts with no voter ids or names', () => {
    let state = reducePolls(
      initialPollsState(),
      {
        type: 'create',
        id: 'p1',
        kind: 'yesno',
        question: 'Hire?',
        options: ['Yes', 'No'],
        multi: false,
        anonymous: true,
      },
      host,
    );
    state = reducePolls(state, { type: 'vote', pollId: 'p1', optionIds: ['p1-0'] }, ada);
    state = reducePolls(state, { type: 'vote', pollId: 'p1', optionIds: ['p1-1'] }, bea);
    const published = POLLS_TOOL.publish!(state);
    const wire = JSON.stringify(published);
    expect(wire).not.toContain('ada-1');
    expect(wire).not.toContain('bea-2');
    expect(wire).not.toContain('Ada');
    expect(tallyPoll(published.polls[0]!).rows.map((row) => row.count)).toEqual([1, 1]);
    // The host still folds by the real ids.
    expect(Object.keys(state.polls[0]!.votes).sort()).toEqual(['ada-1', 'bea-2']);
  });

  it('a named poll is published as is', () => {
    const state = reducePolls(
      initialPollsState(),
      {
        type: 'create',
        id: 'p1',
        kind: 'yesno',
        question: 'Ship?',
        options: ['Yes', 'No'],
        multi: false,
        anonymous: false,
      },
      host,
    );
    expect(POLLS_TOOL.publish!(state)).toBe(state);
  });

  it('blind retro writing publishes card shells without their words', () => {
    let state = reduceRetro(initialRetroState(), { type: 'setBlind', blind: true }, host);
    const col = state.columns[0]!.id;
    state = reduceRetro(
      state,
      { type: 'addCard', id: 'c1', columnId: col, text: 'Secret gripe' },
      ada,
    );
    const published = RETRO_TOOL.publish!(state);
    expect(JSON.stringify(published)).not.toContain('Secret gripe');
    expect(published.cards[0]).toMatchObject({ id: 'c1', authorId: 'ada-1', text: '' });
    const voting = reduceRetro(state, { type: 'setPhase', phase: 'vote' }, host);
    expect(RETRO_TOOL.publish!(voting).cards[0]!.text).toBe('Secret gripe');
  });

  it('calibration scores stay on the host until it reveals them', () => {
    let state = reduceCalibration(
      initialCalibrationState(),
      { type: 'submit', pct: 82, label: 'Hire', templateId: 'balanced' },
      ada,
    );
    const hidden = CALIBRATION_TOOL.publish!(state);
    expect(hidden.entries['ada-1']).toMatchObject({ name: 'Ada', pct: 0, label: '' });
    expect(JSON.stringify(hidden)).not.toContain('82');
    state = reduceCalibration(state, { type: 'setRevealed', revealed: true }, host);
    expect(CALIBRATION_TOOL.publish!(state).entries['ada-1']!.pct).toBe(82);
  });

  it('an anonymous pulse round stores no names and publishes stand-in keys', () => {
    let state = reducePulse(initialPulseState(), { type: 'setAnonymous', anonymous: true }, host);
    state = reducePulse(state, { type: 'checkin', mood: 2, word: 'tired' }, ada);
    expect(state.checkins['ada-1']!.name).toBe('');
    // Turning anonymity off later does not unmask the earlier check-in.
    const named = reducePulse(state, { type: 'setAnonymous', anonymous: false }, host);
    expect(named.checkins['ada-1']!.name).toBe('');
    const wire = JSON.stringify(PULSE_TOOL.publish!(state));
    expect(wire).not.toContain('ada-1');
    expect(wire).toContain('tired');
    // Nor does its key: the room maps a peer id straight back to a name.
    const later = reducePulse(named, { type: 'checkin', mood: 4, word: 'fine' }, host);
    const namedWire = PULSE_TOOL.publish!(later);
    expect(JSON.stringify(namedWire)).not.toContain('ada-1');
    expect(Object.values(namedWire.checkins).map((c) => c.word)).toEqual(['tired', 'fine']);
    expect(namedWire.checkins[host.fromId]!.name).toBe(host.fromName);
  });
});

describe('frame guards', () => {
  it('ids are plain short strings and never prototype keys', () => {
    expect(isId('abc-123_x')).toBe(true);
    expect(isId('__proto__')).toBe(false);
    expect(isId('constructor')).toBe(false);
    expect(isId('a b')).toBe(false);
    expect(isId('x'.repeat(65))).toBe(false);
  });

  it('a retro card id of __proto__ is refused', () => {
    const state = initialRetroState();
    expect(
      RETRO_TOOL.isAction({
        type: 'addCard',
        id: '__proto__',
        columnId: state.columns[0]!.id,
        text: 'x',
      }),
    ).toBe(false);
  });

  it('clampInt never returns NaN', () => {
    expect(clampInt(Number.NaN, 1, 5)).toBe(1);
    expect(clampInt(Number.POSITIVE_INFINITY, 1, 5)).toBe(1);
  });

  it('an oversized question id cannot bloat the published tree', () => {
    expect(
      NOTES_TOOL.isAction({ type: 'ask', id: 'q1', questionId: 'x'.repeat(5000), text: 'Hi' }),
    ).toBe(false);
    const state = reduceNotes(
      initialNotesState(),
      { type: 'ask', id: 'q1', questionId: 'two-sum', text: 'Hi' },
      ada,
    );
    expect(state.asked[0]!.byId).toBe('ada-1');
  });

  it('a fractional pulse mood from storage is not a valid state', () => {
    expect(
      PULSE_TOOL.isState({
        ...initialPulseState(),
        checkins: { a: { mood: 2.5, word: '', name: '', at: 1 } },
      }),
    ).toBe(false);
  });

  it('retro guests cannot add cards outside the writing phase, or reword voted cards', () => {
    let state = initialRetroState();
    const col = state.columns[0]!.id;
    state = reduceRetro(state, { type: 'addCard', id: 'c1', columnId: col, text: 'Idea' }, ada);
    state = reduceRetro(state, { type: 'setPhase', phase: 'vote' }, host);
    expect(
      reduceRetro(state, { type: 'addCard', id: 'c2', columnId: col, text: 'Late' }, bea),
    ).toBe(state);
    state = reduceRetro(state, { type: 'vote', cardId: 'c1' }, bea);
    expect(reduceRetro(state, { type: 'editCard', id: 'c1', text: 'Reworded' }, ada)).toBe(state);
    expect(
      reduceRetro(state, { type: 'editCard', id: 'c1', text: 'Reworded' }, host).cards[0]!.text,
    ).toBe('Reworded');
  });
});

describe('clocks', () => {
  it('the host clears a finished picker spin', () => {
    const spinning = { ...initialPickerState(), spinUntil: 1_000 };
    expect(tickPicker(spinning, 900)).toBeNull();
    expect(tickPicker(spinning, 1_400)!.spinUntil).toBeNull();
    expect(PICKER_TOOL.tick).toBe(tickPicker);
  });

  it('the timer log keeps time spent on a stage across back-and-forth visits', () => {
    let state = TIMER_TOOL.initial();
    const at = (now: number): ToolContext => ({ ...host, now });
    state = TIMER_TOOL.reduce(state, { type: 'start' }, at(0));
    state = TIMER_TOOL.reduce(state, { type: 'select', idx: 1 }, at(60_000));
    state = TIMER_TOOL.reduce(state, { type: 'prev' }, at(90_000));
    state = TIMER_TOOL.reduce(state, { type: 'next' }, at(150_000));
    const first = state.stages[0]!.id;
    const second = state.stages[1]!.id;
    const byStage = Object.fromEntries(state.log.map((entry) => [entry.stageId, entry.actualMs]));
    expect(byStage[first]).toBe(120_000);
    expect(byStage[second]).toBe(30_000);
  });
});
