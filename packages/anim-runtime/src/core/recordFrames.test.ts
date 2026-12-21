import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRecorder } from '../shared/createRecorder';
import { MAX_ACTIVE_RECORDING_BYTES, recordBoundedFrames } from './recordFrames';
import { estimateRetainedBytes } from './retainedBytes';
import type { Frame, ProblemPlugin } from './types';

it('rejects another frame after the recording reaches the memory limit', () => {
  const frame: Frame<ArrayBuffer> = {
    move: { type: 'step', note: '', caption: '' },
    state: new ArrayBuffer(0),
  };
  const frames = [frame, { ...frame }];
  const frameOverhead = estimateRetainedBytes(frame, MAX_ACTIVE_RECORDING_BYTES);
  frame.state = new ArrayBuffer(MAX_ACTIVE_RECORDING_BYTES - frameOverhead - frames.length * 8);

  const plugin: ProblemPlugin<null, ArrayBuffer> = {
    meta: { id: 'recording', title: 'Recording', difficulty: 'Easy', summary: '', tags: [] },
    inputs: [],
    record: () => frames,
    View: () => null,
  };

  expect(() => recordBoundedFrames(plugin, null)).toThrow('exceeds the 64 MiB memory limit');
});

it('rejects a plugin whose record() does not return an array', () => {
  const plugin = {
    meta: { id: 'broken', title: 'Broken', difficulty: 'Easy', summary: '', tags: [] },
    inputs: [],
    record: () => ({ frames: [] }),
    View: () => null,
  } as unknown as ProblemPlugin<null, unknown>;

  expect(() => recordBoundedFrames(plugin, null)).toThrow(
    'record() must return an array of frames',
  );
});

it('detaches an empty recording and diagnoses a malformed step at the correct index', () => {
  const frames: unknown[] = [];
  const plugin = { record: () => frames } as unknown as ProblemPlugin<null, unknown>;
  const playback = recordBoundedFrames(plugin, null);
  frames.push({ move: { type: 'step' }, state: null }, { state: {} });
  expect(playback).toEqual([]);
  expect(() => recordBoundedFrames(plugin, null)).toThrow('invalid frame at index 1');
  frames.length = 3;
  frames[1] = frames[0];
  expect(() => recordBoundedFrames(plugin, null)).toThrow('invalid frame at index 2');
});

describe('playback of createRecorder frames', () => {
  type Live = { grid: number[][]; seen: Set<string>; done: boolean };
  const playbackOf = <S>(frames: Frame<S>[]) =>
    recordBoundedFrames({ record: () => frames } as unknown as ProblemPlugin<null, S>, null);
  const record = (live: Live) => {
    const recorder = createRecorder<Live>(() => live);
    for (const step of [1, 2, 3]) {
      live.grid[0]![0] = step;
      live.seen.add(`step ${step}`);
      recorder.emit('STEP', '', `Step ${step}`);
    }
    return recorder;
  };
  const liveState = (): Live => ({ grid: [[0]], seen: new Set(), done: false });
  const expectThreeSteps = (frames: Frame<Live>[]) => {
    expect(frames.map((frame) => frame.state.grid)).toEqual([[[1]], [[2]], [[3]]]);
    expect(frames.map((frame) => [...frame.state.seen].length)).toEqual([1, 2, 3]);
  };

  afterEach(() => vi.restoreAllMocks());

  it('copies each recorded state once and keeps every step apart from the live state', () => {
    const clone = vi.spyOn(globalThis, 'structuredClone');
    const live = liveState();
    const { frames, getState, setState, emit } = record(live);
    const playback = playbackOf(frames);
    expect(clone).toHaveBeenCalledTimes(3);
    expectThreeSteps(playback);

    live.grid[0]![0] = 99;
    live.grid.push([99]);
    live.seen.clear();
    getState().grid[0]![0] = 98;
    setState({ grid: [[97]], seen: new Set(), done: true });
    emit('LATE', '', 'Late');
    expectThreeSteps(playback);
    expect(playback).toHaveLength(3);
  });

  it('gives playback its own frame and move objects', () => {
    const { frames } = record(liveState());
    const playback = playbackOf(frames);
    frames[0]!.move.caption = 'Changed';
    frames[1]!.state = liveState();
    expect(playback[0]!.move.caption).toBe('Step 1');
    expectThreeSteps(playback);
  });

  it('still copies states that were built by hand or only copied shallowly', () => {
    const { frames } = record(liveState());
    const byHand = liveState();
    frames[1]!.state = byHand;
    frames.push({ move: { type: 'END', note: '', caption: '' }, state: byHand });
    const shallow = createRecorder(() => ({ rows: [1], draw: () => null }));
    shallow.emit('STEP', '', '');

    const playback = playbackOf(frames);
    byHand.grid[0]![0] = 99;
    expect(playback[1]!.state.grid).toEqual([[0]]);
    expect(playback[3]!.state.grid).toEqual([[0]]);
    expect(playback[3]!.state).not.toBe(playback[1]!.state);
    expect(playbackOf(shallow.frames)[0]!.state).not.toBe(shallow.frames[0]!.state);
  });

  it('counts recorded states toward the memory limit, once for each frame that shows them', () => {
    const recorder = createRecorder(() => ({ data: new ArrayBuffer(24 * 1024 * 1024) }));
    recorder.emit('STEP', '', '');
    recorder.emit('STEP', '', '');
    expect(playbackOf(recorder.frames)).toHaveLength(2);
    const [first] = recorder.frames;
    expect(() => playbackOf([...recorder.frames, first!])).toThrow('64 MiB memory limit');
    recorder.emit('STEP', '', '');
    expect(() => playbackOf(recorder.frames)).toThrow('64 MiB memory limit');
  });
});
