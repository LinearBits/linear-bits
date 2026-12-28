import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { definePlugin } from '@/core/types';
import { computeInputFrameCounts } from './inputFrameCounts';
import { MAX_EFFECT_FRAMES } from '@linear-anim/runtime/core/recordFrames';
import {
  MAX_ACTIVE_RECORDING_BYTES,
  MAX_CACHED_RECORDING_BYTES,
  countPluginFrames,
  peekPluginFrames,
  recordPluginFrames,
} from './pluginRecordCache';
import { recordWorkspaceFrames } from '@/hooks/useWorkspaceRuntime';

describe('recordPluginFrames', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    runtime = createTestRuntime();
  });
  it('records each sample once when counts and the player share a plugin', () => {
    const record = vi.fn((n: number) =>
      Array.from({ length: n }, (_, i) => ({
        move: { type: 'STEP', note: String(i), caption: `step ${i}` },
        state: { i },
      })),
    );
    const plugin = definePlugin({
      meta: {
        id: 'shared-record',
        title: 'Test',
        difficulty: 'Easy',
        tags: [],
        summary: 'shared recorder cache',
      },
      inputs: [
        { id: 'a', label: 'one step', value: 1 },
        { id: 'b', label: 'three steps', value: 3 },
      ],
      record,
      View: () => null,
    });

    // The player records (and caches) the sample it shows; counts reuse it.
    expect(recordWorkspaceFrames(plugin, 3, runtime).frames).toHaveLength(3);
    expect(record).toHaveBeenCalledTimes(1);

    const counts = computeInputFrameCounts(plugin, undefined, runtime);
    expect(counts.get('a')).toBe(1);
    expect(counts.get('b')).toBe(3);
    expect(record).toHaveBeenCalledTimes(2);

    expect(recordPluginFrames(plugin, 3, runtime)).toHaveLength(3);
    expect(record).toHaveBeenCalledTimes(2);
  });

  it('counts a sample without cloning or caching its recording', () => {
    const record = vi.fn((n: number) =>
      Array.from({ length: n }, (_, i) => ({
        move: { type: 'STEP', note: String(i), caption: `step ${i}` },
        state: { i },
      })),
    );
    const plugin = definePlugin({
      meta: {
        id: 'count-only',
        title: 'Test',
        difficulty: 'Easy',
        tags: [],
        summary: 'count-only recorder',
      },
      inputs: [{ id: 'a', label: 'two steps', value: 2 }],
      record,
      View: () => null,
    });
    const clone = vi.spyOn(globalThis, 'structuredClone');
    try {
      expect(countPluginFrames(plugin, 2, runtime)).toBe(2);
      expect(clone).not.toHaveBeenCalled();
      // Not cached: the player's first load still records (and clones) it.
      expect(recordPluginFrames(plugin, 2, runtime)).toHaveLength(2);
      expect(record).toHaveBeenCalledTimes(2);
      expect(countPluginFrames(plugin, 2, runtime)).toBe(2);
      expect(record).toHaveBeenCalledTimes(2);
    } finally {
      clone.mockRestore();
    }
  });

  it('keeps recordings for only the most recently used plugins', () => {
    const makePlugin = (id: string) => {
      const record = vi.fn((n: number) =>
        Array.from({ length: n }, (_, i) => ({
          move: { type: 'STEP', note: String(i), caption: `step ${i}` },
          state: { i },
        })),
      );
      const plugin = definePlugin({
        meta: { id, title: id, difficulty: 'Easy', tags: [], summary: 'lru' },
        inputs: [{ id: 'a', label: 'one step', value: 1 }],
        record,
        View: () => null,
      });
      return { plugin, record };
    };
    const first = makePlugin('lru-0');
    recordPluginFrames(first.plugin, 1, runtime);
    for (let i = 1; i <= 4; i += 1) recordPluginFrames(makePlugin(`lru-${i}`).plugin, 1, runtime);

    recordPluginFrames(first.plugin, 1, runtime);
    expect(first.record).toHaveBeenCalledTimes(2);

    // A recently used plugin stays cached.
    const recent = makePlugin('lru-recent');
    recordPluginFrames(recent.plugin, 1, runtime);
    recordPluginFrames(makePlugin('lru-other').plugin, 1);
    recordPluginFrames(recent.plugin, 1, runtime);
    expect(recent.record).toHaveBeenCalledTimes(1);
  });

  it('does not pin an empty recording after the recorder starts returning frames', () => {
    let frames: { move: { type: string; note: string; caption: string }; state: { i: number } }[] =
      [];
    const record = vi.fn(() => frames);
    const plugin = definePlugin({
      meta: {
        id: 'empty-then-frames',
        title: 'Test',
        difficulty: 'Easy',
        tags: [],
        summary: 'empty recording must not stick',
      },
      inputs: [{ id: 'a', label: 'sample', value: 1 }],
      record,
      View: () => null,
    });

    expect(recordWorkspaceFrames(plugin, 1, runtime)).toEqual({
      frames: [],
      runtimeError: 'The preview did not return any frames.',
    });

    frames = [{ move: { type: 'STEP', note: '0', caption: 'step 0' }, state: { i: 0 } }];
    expect(recordWorkspaceFrames(plugin, 1, runtime)).toEqual({
      frames,
      runtimeError: null,
    });
    expect(record).toHaveBeenCalledTimes(2);
  });

  it('caps a runaway recording so the player cannot hold an unbounded frame list', () => {
    const record = vi.fn(() =>
      Array.from({ length: MAX_EFFECT_FRAMES + 25 }, (_, i) => ({
        move: { type: 'STEP', note: String(i), caption: `step ${i}` },
        state: { i },
      })),
    );
    const plugin = definePlugin({
      meta: {
        id: 'runaway-record',
        title: 'Test',
        difficulty: 'Easy',
        tags: [],
        summary: 'frame cap',
      },
      inputs: [{ id: 'a', label: 'sample', value: 1 }],
      record,
      View: () => null,
    });

    expect(recordPluginFrames(plugin, 1, runtime)).toHaveLength(MAX_EFFECT_FRAMES);
    expect(recordWorkspaceFrames(plugin, 1, runtime).frames).toHaveLength(MAX_EFFECT_FRAMES);
    expect(record).toHaveBeenCalledTimes(1);
  });

  it('reports oversized active frames before cloning a repeated recorder buffer', () => {
    const sharedFrame = {
      move: { type: 'STEP', note: '', caption: 'large' },
      state: { values: 'x'.repeat(Math.ceil(MAX_ACTIVE_RECORDING_BYTES / MAX_EFFECT_FRAMES / 2)) },
    };
    const record = vi.fn(() => Array.from({ length: MAX_EFFECT_FRAMES }, () => sharedFrame));
    const plugin = definePlugin({
      meta: { id: 'huge-preview', title: 'Test', difficulty: 'Easy', tags: [], summary: 'large' },
      inputs: [{ id: 'a', label: 'large sample', value: 1 }],
      record,
      View: () => null,
    });
    const clone = vi.spyOn(globalThis, 'structuredClone');
    try {
      expect(recordWorkspaceFrames(plugin, 1, runtime)).toEqual({
        frames: [],
        runtimeError: 'The preview exceeds the 64 MiB memory limit. Reduce the input size.',
      });
      expect(clone).not.toHaveBeenCalled();
      expect(record).toHaveBeenCalledTimes(1);
    } finally {
      clone.mockRestore();
    }
  });

  it('counts the backing buffer retained by a narrow typed-array view', () => {
    const buffer = new ArrayBuffer(MAX_ACTIVE_RECORDING_BYTES + 1);
    const record = vi.fn(() => [
      {
        move: { type: 'STEP', note: '', caption: 'large view' },
        state: { view: new Uint8Array(buffer, 0, 1) },
      },
    ]);
    const plugin = definePlugin({
      meta: {
        id: 'large-view',
        title: 'Test',
        difficulty: 'Easy',
        tags: [],
        summary: 'large view',
      },
      inputs: [{ id: 'a', label: 'large view', value: 1 }],
      record,
      View: () => null,
    });
    const clone = vi.spyOn(globalThis, 'structuredClone');
    try {
      expect(recordWorkspaceFrames(plugin, 1, runtime)).toEqual({
        frames: [],
        runtimeError: 'The preview exceeds the 64 MiB memory limit. Reduce the input size.',
      });
      expect(clone).not.toHaveBeenCalled();
    } finally {
      clone.mockRestore();
    }
  });

  it('does not cache a narrow view that retains an oversized backing buffer', () => {
    const buffer = new ArrayBuffer(MAX_CACHED_RECORDING_BYTES + 1);
    const record = vi.fn(() => [
      {
        move: { type: 'STEP', note: '', caption: 'uncached view' },
        state: { view: new Uint8Array(buffer, 0, 1) },
      },
    ]);
    const plugin = definePlugin({
      meta: { id: 'uncached-view', title: 'Test', difficulty: 'Easy', tags: [], summary: 'view' },
      inputs: [{ id: 'a', label: 'view', value: 1 }],
      record,
      View: () => null,
    });

    recordPluginFrames(plugin, 1, runtime);
    recordPluginFrames(plugin, 1, runtime);
    expect(record).toHaveBeenCalledTimes(2);
  });

  it('keeps an earlier sample when the recorder reuses its frame buffer', () => {
    const buffer: {
      move: { type: string; note: string; caption: string };
      state: { i: number };
    }[] = [];
    const record = vi.fn((n: number) => {
      buffer.length = 0;
      for (let i = 0; i < n; i += 1) {
        buffer.push({
          move: { type: 'STEP', note: String(i), caption: `step ${i}` },
          state: { i },
        });
      }
      return buffer;
    });
    const plugin = definePlugin({
      meta: {
        id: 'reused-buffer',
        title: 'Test',
        difficulty: 'Easy',
        tags: [],
        summary: 'recorder buffer must not rewrite the cache',
      },
      inputs: [
        { id: 'a', label: 'one step', value: 1 },
        { id: 'b', label: 'three steps', value: 3 },
      ],
      record,
      View: () => null,
    });

    const first = recordPluginFrames(plugin, 1, runtime);
    expect(first).toHaveLength(1);
    expect(recordPluginFrames(plugin, 3, runtime)).toHaveLength(3);
    expect(first).toHaveLength(1);
    expect(recordPluginFrames(plugin, 1, runtime)).toHaveLength(1);
  });

  it('keeps an earlier sample when the recorder reuses its frame object', () => {
    const frame = {
      move: { type: 'STEP', note: '1', caption: 'step 1' },
      state: { i: 1 },
    };
    const record = vi.fn((n: number) => {
      frame.move.note = String(n);
      frame.move.caption = `step ${n}`;
      frame.state.i = n;
      return [frame];
    });
    const plugin = definePlugin({
      meta: {
        id: 'reused-frame',
        title: 'Test',
        difficulty: 'Easy',
        tags: [],
        summary: 'one frame object must not rewrite the cache',
      },
      inputs: [
        { id: 'a', label: 'one', value: 1 },
        { id: 'b', label: 'three', value: 3 },
      ],
      record,
      View: () => null,
    });

    const first = recordPluginFrames(plugin, 1, runtime);
    expect(first[0]?.state).toEqual({ i: 1 });
    expect(recordPluginFrames(plugin, 3, runtime)[0]?.state).toEqual({ i: 3 });
    expect(first[0]?.state).toEqual({ i: 1 });
    expect(first[0]?.move.note).toBe('1');
  });

  it('keeps an earlier sample when the recorder mutates an array inside the frame', () => {
    const frame = {
      move: { type: 'STEP', note: '1', caption: 'step 1' },
      state: { values: [1] },
    };
    const record = vi.fn((n: number) => {
      frame.state.values[0] = n;
      return [frame];
    });
    const plugin = definePlugin({
      meta: {
        id: 'reused-values',
        title: 'Test',
        difficulty: 'Easy',
        tags: [],
        summary: 'nested frame state must not rewrite the cache',
      },
      inputs: [
        { id: 'a', label: 'one', value: 1 },
        { id: 'b', label: 'three', value: 3 },
      ],
      record,
      View: () => null,
    });

    const first = recordPluginFrames(plugin, 1, runtime);
    expect(first[0]?.state).toEqual({ values: [1] });
    expect(recordPluginFrames(plugin, 3, runtime)[0]?.state).toEqual({ values: [3] });
    expect(first[0]?.state).toEqual({ values: [1] });
  });
  it('peeks a recording for a one-off read without cloning or caching it', () => {
    const record = vi.fn((n: number) =>
      Array.from({ length: n }, (_, i) => ({
        move: { type: 'STEP', note: String(i), caption: `step ${i}` },
        state: { i },
      })),
    );
    const plugin = definePlugin({
      meta: { id: 'peek-only', title: 'Test', difficulty: 'Easy', tags: [], summary: 'peek' },
      inputs: [{ id: 'a', label: 'two steps', value: 2 }],
      record,
      View: () => null,
    });
    const clone = vi.spyOn(globalThis, 'structuredClone');
    try {
      expect(peekPluginFrames(plugin, 2, runtime)).toHaveLength(2);
      expect(clone).not.toHaveBeenCalled();
      expect(record).toHaveBeenCalledTimes(1);
      // Not cached by the peek; once the player caches it, peeks reuse that.
      const cached = recordPluginFrames(plugin, 2, runtime);
      expect(record).toHaveBeenCalledTimes(2);
      expect(peekPluginFrames(plugin, 2, runtime)).toBe(cached);
      expect(record).toHaveBeenCalledTimes(2);
    } finally {
      clone.mockRestore();
    }
  });

  it('keeps only the most recently used samples of a plugin', () => {
    const record = vi.fn((n: number) => [
      { move: { type: 'STEP', note: String(n), caption: `step ${n}` }, state: { n } },
    ]);
    const inputs = Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, label: `s${i}`, value: i }));
    const plugin = definePlugin({
      meta: { id: 'sample-lru', title: 'Test', difficulty: 'Easy', tags: [], summary: 'lru' },
      inputs,
      record,
      View: () => null,
    });
    for (const input of inputs) recordPluginFrames(plugin, input.value, runtime);
    expect(record).toHaveBeenCalledTimes(9);

    // s0 was evicted by the ninth sample; s8 is still cached.
    recordPluginFrames(plugin, 8, runtime);
    expect(record).toHaveBeenCalledTimes(9);
    recordPluginFrames(plugin, 0, runtime);
    expect(record).toHaveBeenCalledTimes(10);
  });

  it('returns an oversized recording without retaining it in the cache', () => {
    const text = 'x'.repeat(Math.floor(MAX_CACHED_RECORDING_BYTES / 2) + 1);
    const record = vi.fn(() => [
      { move: { type: 'STEP', note: '', caption: 'large' }, state: { text } },
    ]);
    const plugin = definePlugin({
      meta: { id: 'large-record', title: 'Test', difficulty: 'Easy', tags: [], summary: 'large' },
      inputs: [{ id: 'a', label: 'large sample', value: 1 }],
      record,
      View: () => null,
    });

    expect(recordPluginFrames(plugin, 1, runtime)[0]?.state.text).toHaveLength(text.length);
    expect(recordPluginFrames(plugin, 1, runtime)[0]?.state.text).toHaveLength(text.length);
    expect(record).toHaveBeenCalledTimes(2);
  });

  it('evicts older samples when their combined recordings exceed the byte budget', () => {
    const text = 'x'.repeat(3 * 1024 * 1024);
    const record = vi.fn((n: number) => [
      { move: { type: 'STEP', note: '', caption: String(n) }, state: { text: `${n}:${text}` } },
    ]);
    const inputs = Array.from({ length: 5 }, (_, i) => ({
      id: `large-${i}`,
      label: `large-${i}`,
      value: i,
    }));
    const plugin = definePlugin({
      meta: { id: 'byte-budget', title: 'Test', difficulty: 'Easy', tags: [], summary: 'large' },
      inputs,
      record,
      View: () => null,
    });

    for (const input of inputs) recordPluginFrames(plugin, input.value, runtime);
    recordPluginFrames(plugin, 4, runtime);
    expect(record).toHaveBeenCalledTimes(5);
    recordPluginFrames(plugin, 0, runtime);
    expect(record).toHaveBeenCalledTimes(6);
  });
});
