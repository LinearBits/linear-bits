// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appendToTagList, autotagDocument, pickAutotagTags } from '@/lib/content/autotag';

type State = { status: string; data: unknown; reason: string | null };

const IDLE: State = { status: 'idle', data: null, reason: null };

const { autotag, gate, payloads } = vi.hoisted(() => ({
  autotag: { current: { status: 'idle', data: null, reason: null } as State },
  gate: { current: 'open' as string },
  payloads: [] as unknown[],
}));

vi.mock('@/hooks/useMlInsight', () => ({
  useMlGate: () => ({ gate: gate.current, owner: gate.current === 'open' ? 'u1' : null }),
  useMlTool: (_module: string, payload: unknown) => {
    payloads.push(payload);
    return payload ? autotag.current : IDLE;
  },
}));

import { useAutotagSuggestions, useTagFieldSuggestions } from './useAutotagSuggestions';

const ready = (hits: string[]): State => ({
  status: 'ready',
  data: { tags: hits.map((tag) => ({ tag, p: 0.9 })), threshold_hits: hits },
  reason: null,
});

const DOC = autotagDocument('Container With Most Water', [
  'Two pointers walk inward from both ends.',
])!;

describe('useAutotagSuggestions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    payloads.length = 0;
    gate.current = 'open';
    autotag.current = ready(['two-pointers', 'array', 'greedy', 'sorting']);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks with the document and offers at most three confident tags not already held', () => {
    const { result } = renderHook(() => useAutotagSuggestions(DOC, { exclude: ['array'] }));
    expect(payloads.at(-1)).toEqual({ ...DOC, top_k: 8 });
    expect(result.current).toEqual(['two-pointers', 'greedy', 'sorting']);
  });

  it('asks once per settled document and keeps the last answer up while typing', () => {
    const { result, rerender } = renderHook(({ doc }) => useAutotagSuggestions(doc), {
      initialProps: { doc: DOC },
    });
    expect(result.current).toEqual(['two-pointers', 'array', 'greedy']);
    payloads.length = 0;

    const edited = { ...DOC, body: `${DOC.body} Sorted input.` };
    rerender({ doc: edited });
    rerender({ doc: { ...edited, body: `${edited.body} More` } });
    expect(payloads.filter(Boolean)).toEqual([]);
    // Chips do not blink while the next edit settles.
    expect(result.current).toEqual(['two-pointers', 'array', 'greedy']);

    autotag.current = ready(['sorting']);
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(new Set(payloads.filter(Boolean).map((p) => JSON.stringify(p))).size).toBe(1);
    expect(result.current).toEqual(['sorting']);
  });

  it('shows nothing for no document, a closed gate, or a refusal', () => {
    expect(renderHook(() => useAutotagSuggestions(null)).result.current).toEqual([]);
    gate.current = 'closed';
    expect(renderHook(() => useAutotagSuggestions(DOC)).result.current).toEqual([]);
    gate.current = 'open';
    autotag.current = { status: 'unavailable', data: null, reason: 'model not trained yet' };
    expect(renderHook(() => useAutotagSuggestions(DOC)).result.current).toEqual([]);
  });

  it('normalises tags the caller’s way before excluding them', () => {
    autotag.current = ready(['Two-Pointers', '#Array']);
    const { result } = renderHook(() =>
      useAutotagSuggestions(DOC, {
        exclude: ['array'],
        normalize: (tag) => tag.replace(/^#/, '').toLowerCase(),
      }),
    );
    expect(result.current).toEqual(['two-pointers']);
  });
});

describe('useTagFieldSuggestions', () => {
  beforeEach(() => {
    payloads.length = 0;
    gate.current = 'open';
    autotag.current = ready(['two-pointers', 'hash-map']);
  });

  it('excludes tags already typed in the field and appends a picked one', () => {
    const { result } = renderHook(() =>
      useTagFieldSuggestions('Two Sum', ['Find the complement with a hash map.'], 'hash-map, '),
    );
    expect(result.current.tags).toEqual(['two-pointers']);
    expect(result.current.append('two-pointers')).toBe('hash-map, two-pointers');
  });
});

describe('autotag helpers', () => {
  it('needs enough prose, and folds whitespace-only edits into one document', () => {
    expect(autotagDocument('Hi', [''])).toBeNull();
    expect(autotagDocument(' Two  Sum ', ['Find  a pair\nthat sums.'])).toEqual(
      autotagDocument('Two Sum', ['Find a pair that sums.']),
    );
  });

  it('reads only past-threshold tags and tolerates malformed answers', () => {
    expect(pickAutotagTags({ tags: [{ tag: 'dfs', p: 0.2 }], threshold_hits: [] })).toEqual([]);
    expect(pickAutotagTags(null)).toEqual([]);
    expect(pickAutotagTags({ threshold_hits: [1, 'bfs', 'bfs'] })).toEqual(['bfs']);
  });

  it('appends to a typed field without doubling commas', () => {
    expect(appendToTagList('', 'bfs')).toBe('bfs');
    expect(appendToTagList('graphs, ', 'bfs')).toBe('graphs, bfs');
  });
});
