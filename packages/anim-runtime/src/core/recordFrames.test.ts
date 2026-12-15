import { expect, it } from 'vitest';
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
