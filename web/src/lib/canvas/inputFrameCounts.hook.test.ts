/** @vitest-environment happy-dom */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { definePlugin } from '@/core/types';

const recordPluginFrames = vi.hoisted(() =>
  vi.fn(() => [{ move: { type: 'STEP', note: '', caption: '' }, state: {} }]),
);
const countPluginFrames = vi.hoisted(() => vi.fn((_plugin: unknown, input: number) => input));
vi.mock('./pluginRecordCache', () => ({ recordPluginFrames, countPluginFrames }));

import { useInputFrameCounts } from './inputFrameCounts';

const plugin = definePlugin({
  meta: { id: 'count-once', title: 'Count once', difficulty: 'Easy', tags: [], summary: '' },
  inputs: [
    { id: 'a', label: 'Active', value: 1 },
    { id: 'b', label: 'Remaining', value: 2 },
  ],
  record: () => [],
  View: () => null,
});

beforeEach(() => {
  recordPluginFrames.mockClear();
  countPluginFrames.mockClear();
});

afterEach(() => cleanup());

it('records the active sample once and counts only the remaining sample', async () => {
  const view = renderHook(
    ({ preferredId }: { preferredId: string }) => useInputFrameCounts(plugin, preferredId),
    { initialProps: { preferredId: 'a' } },
  );
  expect(recordPluginFrames).not.toHaveBeenCalled();

  await waitFor(() => expect(view.result.current.get('b')).toBe(2));
  expect(view.result.current.get('a')).toBe(1);
  expect(recordPluginFrames).toHaveBeenCalledTimes(1);
  expect(countPluginFrames).toHaveBeenCalledTimes(1);
  expect(countPluginFrames).toHaveBeenCalledWith(plugin, 2, expect.anything());

  view.rerender({ preferredId: 'b' });
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
  expect(recordPluginFrames).toHaveBeenCalledTimes(1);
  expect(countPluginFrames).toHaveBeenCalledTimes(1);
});
