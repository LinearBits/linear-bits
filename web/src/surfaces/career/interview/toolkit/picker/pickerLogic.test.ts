import { describe, expect, it } from 'vitest';
import type { ToolContext } from '../toolkitStore';
import { shuffle } from '@/lib/utils/shuffle';
import { drawWinner, eligible, initialPickerState, reducePicker } from './pickerLogic';

const host: ToolContext = { fromId: 'h', fromName: 'Host', role: 'host', now: 5 };
const ada: ToolContext = { fromId: 'a', fromName: 'Ada', role: 'player', now: 6 };
const roster = [
  { id: 'h', name: 'Host' },
  { id: 'a', name: 'Ada' },
];

describe('pickerLogic', () => {
  it('draws from roster plus extras, honouring exclusions and no-repeat', () => {
    let state = reducePicker(
      initialPickerState(),
      { type: 'addExtra', id: 'x', name: 'Zed' },
      host,
    );
    expect(eligible(state, roster).map((e) => e.id)).toEqual(['h', 'a', 'x']);
    state = reducePicker(state, { type: 'toggleExclude', id: 'h' }, host);
    state = reducePicker(
      state,
      { type: 'pick', winner: { id: 'a', name: 'Ada' }, spinUntil: 99 },
      host,
    );
    expect(state.current).toEqual({ id: 'a', name: 'Ada' });
    expect(state.picked).toEqual([{ id: 'a', name: 'Ada', at: 5 }]);
    expect(eligible(state, roster).map((e) => e.id)).toEqual(['x']);
    state = reducePicker(state, { type: 'setNoRepeat', noRepeat: false }, host);
    expect(eligible(state, roster).map((e) => e.id)).toEqual(['a', 'x']);
    state = reducePicker(state, { type: 'resetPicked' }, host);
    expect(state.picked).toEqual([]);
    expect(state.current).toBeNull();
  });

  it('guests cannot drive the picker', () => {
    const state = initialPickerState();
    expect(reducePicker(state, { type: 'addExtra', id: 'x', name: 'Zed' }, ada)).toBe(state);
    expect(
      reducePicker(state, { type: 'pick', winner: { id: 'a', name: 'Ada' }, spinUntil: 1 }, ada),
    ).toBe(state);
  });

  it('deterministic draws and shuffles with an injected rng', () => {
    expect(drawWinner(roster, () => 0.99)).toEqual({ id: 'a', name: 'Ada' });
    expect(drawWinner([], () => 0)).toBeNull();
    expect(shuffle([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
  });
});
