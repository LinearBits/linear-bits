import { describe, expect, it } from 'vitest';
import type { ToolContext } from '../toolkitStore';
import {
  TIMER_TOOL,
  adoptTimer,
  initialTimerState,
  isTimerState,
  localizeTimer,
  reduceTimer,
  remainingMs,
  templateStages,
  tickTimer,
} from './timerLogic';

const host = (now = 1_000_000): ToolContext => ({
  fromId: 'h',
  fromName: 'Host',
  role: 'host',
  now,
});
const guest = (now = 1_000_000): ToolContext => ({
  fromId: 'g',
  fromName: 'Guest',
  role: 'player',
  now,
});

describe('timerLogic', () => {
  it('starts on the wall clock and pauses with the remaining time frozen', () => {
    const started = reduceTimer(initialTimerState(), { type: 'start' }, host(1000));
    expect(started.running).toBe(true);
    expect(started.endsAt).toBe(1000 + 5 * 60_000);
    expect(remainingMs(started, 61_000)).toBe(4 * 60_000);
    const paused = reduceTimer(started, { type: 'pause' }, host(61_000));
    expect(paused.running).toBe(false);
    expect(paused.remainingMs).toBe(4 * 60_000);
    expect(paused.stageElapsedMs).toBe(60_000);
  });

  it('runs a schedule only the host has, trimmed to what the timer allows', () => {
    const stages = [
      { name: 'Read', minutes: 7.4, description: 'Quietly' },
      { name: '   ', minutes: 5, description: '' },
      { name: 'Talk', minutes: 999, description: '' },
    ];
    const action = { type: 'applyStages', templateId: 'my-1', stages } as const;
    const state = reduceTimer(initialTimerState(), action, host());
    expect(state.templateId).toBe('my-1');
    expect(state.stages.map(({ id, name, minutes }) => [id, name, minutes])).toEqual([
      ['my-1-0', 'Read', 7],
      ['my-1-1', 'Talk', 180],
    ]);
    expect(isTimerState(state)).toBe(true);
    expect(TIMER_TOOL.isAction(action)).toBe(true);
    expect(TIMER_TOOL.isAction({ ...action, stages: [{ name: 'x' }] })).toBe(false);
    expect(reduceTimer(state, { ...action, stages: [] }, host())).toBe(state);
    expect(reduceTimer(state, action, guest())).toBe(state);
  });

  it('ignores guests entirely', () => {
    const state = initialTimerState();
    expect(reduceTimer(state, { type: 'start' }, guest())).toBe(state);
    expect(reduceTimer(state, { type: 'next' }, guest())).toBe(state);
  });

  it('ticks into the next stage when time runs out and logs the actual duration', () => {
    const started = reduceTimer(initialTimerState(), { type: 'start' }, host(0));
    expect(tickTimer(started, 1000)).toBeNull();
    const next = tickTimer(started, 5 * 60_000 + 10)!;
    expect(next.idx).toBe(1);
    expect(next.running).toBe(true);
    expect(next.endsAt).toBe(5 * 60_000 + 10 * 60_000);
    expect(next.log).toEqual([
      {
        stageId: 'technical-60-0',
        name: 'Introduction & Warmup',
        plannedMs: 300_000,
        actualMs: 300_000,
      },
    ]);
  });

  it('finishes after the last stage instead of wrapping', () => {
    let state = reduceTimer(initialTimerState(), { type: 'select', idx: 4 }, host(0));
    state = reduceTimer(state, { type: 'start' }, host(0));
    const done = tickTimer(state, 5 * 60_000)!;
    expect(done.finished).toBe(true);
    expect(done.running).toBe(false);
    expect(done.remainingMs).toBe(0);
  });

  it('adds minutes to a running clock and to a paused one', () => {
    const running = reduceTimer(initialTimerState(), { type: 'start' }, host(0));
    expect(reduceTimer(running, { type: 'addMinutes', minutes: 5 }, host(0)).endsAt).toBe(
      10 * 60_000,
    );
    const paused = initialTimerState();
    expect(reduceTimer(paused, { type: 'addMinutes', minutes: -1 }, host()).remainingMs).toBe(
      4 * 60_000,
    );
  });

  it('edits stages, marks the schedule custom, and keeps the current index stable on moves', () => {
    let state = initialTimerState();
    state = reduceTimer(
      state,
      { type: 'addStage', id: 'x', name: 'Pairing', minutes: 999 },
      host(),
    );
    expect(state.stages.at(-1)).toMatchObject({ id: 'x', name: 'Pairing', minutes: 180 });
    expect(state.templateId).toBe('custom');
    state = reduceTimer(state, { type: 'select', idx: 1 }, host());
    state = reduceTimer(
      state,
      { type: 'moveStage', id: state.stages[1]!.id, direction: 'down' },
      host(),
    );
    expect(state.idx).toBe(2);
    state = reduceTimer(state, { type: 'removeStage', id: state.stages[0]!.id }, host());
    expect(state.idx).toBe(1);
    state = reduceTimer(
      state,
      { type: 'updateStage', id: state.stages[state.idx]!.id, minutes: 7 },
      host(),
    );
    expect(state.remainingMs).toBe(7 * 60_000);
  });

  it('applies templates and validates snapshots', () => {
    const state = reduceTimer(
      initialTimerState(),
      { type: 'applyTemplate', templateId: 'behavioral-30' },
      host(),
    );
    expect(state.stages).toEqual(templateStages('behavioral-30'));
    expect(isTimerState(state)).toBe(true);
    expect(isTimerState({ ...state, stages: [] })).toBe(false);
    expect(isTimerState(null)).toBe(false);
  });

  it('freezes a running clock when adopted into a solo session', () => {
    const running = reduceTimer(initialTimerState(), { type: 'start' }, host(Date.now()));
    const adopted = adoptTimer(running);
    expect(adopted.running).toBe(false);
    expect(adopted.endsAt).toBeNull();
    expect(adopted.remainingMs).toBeLessThanOrEqual(5 * 60_000);
  });

  it("ends a stage at the same moment on a guest whose clock disagrees with the host's", () => {
    // Host clock 30s behind the server; guest clock in step with it.
    const started = reduceTimer(
      initialTimerState(),
      { type: 'start' },
      { ...host(1_000_000), serverOffset: 30_000 },
    );
    expect(started.hostClockOffset).toBe(30_000);
    const onGuest = localizeTimer(started, 0);
    expect(onGuest.endsAt).toBe(started.endsAt! + 30_000);
    expect(onGuest.stageStartedAt).toBe(1_030_000);
    // Re-localizing on the same device is a no-op.
    expect(localizeTimer(onGuest, 0)).toBe(onGuest);
    // An older host's snapshot, or an unknown local offset, keeps its instants.
    expect(localizeTimer({ ...started, hostClockOffset: null }, 0).endsAt).toBe(started.endsAt);
    expect(localizeTimer(started, null)).toBe(started);
  });
});
