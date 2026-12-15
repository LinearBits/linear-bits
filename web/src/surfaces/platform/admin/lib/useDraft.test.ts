/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useDraft } from './useDraft';

afterEach(() => cleanup());

describe('useDraft', () => {
  it('reads dirty by value against the committed baseline', () => {
    const { result } = renderHook(() => useDraft({ title: 'A', tags: ['x'] }));
    expect(result.current.dirty).toBe(false);

    act(() => result.current.setDraft((prev) => ({ ...prev, title: 'B' })));
    expect(result.current.dirty).toBe(true);

    act(() => result.current.setDraft({ title: 'A', tags: ['x'] }));
    expect(result.current.dirty).toBe(false);
  });

  it('commit moves the baseline and reset returns to it', () => {
    const { result } = renderHook(() => useDraft(() => ({ title: 'A' })));
    act(() => result.current.commit({ title: 'Saved' }));
    expect(result.current.draft).toEqual({ title: 'Saved' });
    expect(result.current.dirty).toBe(false);

    act(() => result.current.setDraft({ title: 'Edited' }));
    expect(result.current.dirty).toBe(true);

    act(() => result.current.reset());
    expect(result.current.draft).toEqual({ title: 'Saved' });
    expect(result.current.dirty).toBe(false);
  });
});
