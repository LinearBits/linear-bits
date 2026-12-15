import { describe, expect, it } from 'vitest';
import type { ToolContext } from '../toolkitStore';
import { ICEBREAKERS, randomIcebreaker } from './icebreakers';
import {
  adoptPulse,
  energyLabel,
  initialPulseState,
  pulseAverage,
  reclaimPulse,
  reducePulse,
} from './pulseLogic';

const host: ToolContext = { fromId: 'h', fromName: 'Host', role: 'host', now: 1 };
const ada: ToolContext = { fromId: 'a', fromName: 'Ada', role: 'player', now: 2 };

describe('pulseLogic', () => {
  it('check-ins are keyed by peer, clamped, and averaged', () => {
    let state = reducePulse(initialPulseState(), { type: 'checkin', mood: 9, word: 'ready' }, ada);
    state = reducePulse(state, { type: 'checkin', mood: 2, word: '' }, host);
    expect(state.checkins.a).toMatchObject({ mood: 5, word: 'ready', name: 'Ada' });
    expect(pulseAverage(state.checkins)).toEqual({ avg: 3.5, count: 2 });
    expect(energyLabel(3.5)).toBe('Good energy');
    state = reducePulse(state, { type: 'retract' }, ada);
    expect(Object.keys(state.checkins)).toEqual(['h']);
  });

  it('only the host sets prompts (and only real ones) and archives rounds', () => {
    const id = ICEBREAKERS[3]!.id;
    expect(
      reducePulse(initialPulseState(), { type: 'setPrompt', promptId: id }, ada).promptId,
    ).toBeNull();
    expect(
      reducePulse(initialPulseState(), { type: 'setPrompt', promptId: 'nope' }, host).promptId,
    ).toBeNull();
    let state = reducePulse(initialPulseState(), { type: 'setPrompt', promptId: id }, host);
    state = reducePulse(state, { type: 'checkin', mood: 4, word: '' }, ada);
    state = reducePulse(state, { type: 'newRound' }, host);
    expect(state.round).toBe(2);
    expect(state.checkins).toEqual({});
    expect(state.history).toEqual([{ round: 1, promptId: id, avg: 4, count: 1, endedAt: 1 }]);
    expect(reducePulse(state, { type: 'newRound' }, host).history).toHaveLength(1);
  });

  it('drops peer-keyed check-ins when adopted and shuffles within a category', () => {
    const state = reducePulse(initialPulseState(), { type: 'checkin', mood: 3, word: '' }, ada);
    expect(adoptPulse(state).checkins).toEqual({});
    const pick = randomIcebreaker('fun', null, () => 0.999);
    expect(pick.category).toBe('fun');
    expect(randomIcebreaker('fun', pick.id, () => 0.999).id).not.toBe(pick.id);
  });

  it('a host taking over archives an anonymous round instead of double counting it', () => {
    const shown = {
      ...initialPulseState(),
      anonymous: true,
      checkins: { 'anon-1': { mood: 4 as const, word: '', name: '', at: 1 } },
    };
    const taken = reclaimPulse(shown, 50);
    expect(taken.round).toBe(2);
    expect(taken.checkins).toEqual({});
    expect(taken.history).toEqual([{ round: 1, promptId: null, avg: 4, count: 1, endedAt: 50 }]);
    // Named check-ins carry real ids: the round carries on.
    const named = reducePulse(initialPulseState(), { type: 'checkin', mood: 3, word: '' }, ada);
    expect(reclaimPulse(named, 50)).toBe(named);
  });
});
