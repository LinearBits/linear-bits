// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const clipboard = vi.hoisted(() => ({ copyText: vi.fn() }));
vi.mock('@/platform/clipboard', () => ({ copyText: clipboard.copyText }));

import { useCopyFeedback, useKeyedCopyFeedback } from './useCopyFeedback';

afterEach(() => {
  vi.useRealTimers();
  clipboard.copyText.mockReset();
});

describe('useCopyFeedback', () => {
  it('cancels pending feedback timers when the owner unmounts', () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() => useCopyFeedback(1_600));

    act(() => result.current.markCopied());
    expect(result.current.copied).toBe(true);
    expect(vi.getTimerCount()).toBe(1);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not schedule feedback when an awaited copy settles after unmount', async () => {
    vi.useFakeTimers();
    let resolveCopy!: (value: boolean) => void;
    const copyResult = new Promise<boolean>((resolve) => {
      resolveCopy = resolve;
    });
    const { result, unmount } = renderHook(() => useCopyFeedback(1_600));
    clipboard.copyText.mockReturnValue(copyResult);
    const pending = result.current.copy('private text');

    unmount();
    resolveCopy(true);
    await expect(pending).resolves.toBe(true);

    expect(vi.getTimerCount()).toBe(0);
  });

  it('reset clears a pending feedback timer', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useCopyFeedback(1_600));

    act(() => result.current.markCopied());
    act(() => result.current.reset());

    expect(result.current.copied).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('tracks the copied key and lets a later copy outlive an earlier timer', async () => {
    vi.useFakeTimers();
    clipboard.copyText.mockResolvedValue(true);
    const { result } = renderHook(() => useKeyedCopyFeedback<string>(1_800));

    await act(async () => {
      await result.current.copy('email', 'a@example.com');
    });
    expect(result.current.copiedKey).toBe('email');

    act(() => vi.advanceTimersByTime(1_000));
    await act(async () => {
      await result.current.copy('email', 'a@example.com');
    });
    act(() => vi.advanceTimersByTime(1_000));
    expect(result.current.copiedKey).toBe('email');

    await act(async () => {
      await result.current.copy('phone', '555');
    });
    expect(result.current.copiedKey).toBe('phone');
    act(() => vi.advanceTimersByTime(1_800));
    expect(result.current.copiedKey).toBeNull();
  });

  it('leaves the keyed state alone when the clipboard write fails', async () => {
    clipboard.copyText.mockResolvedValue(false);
    const { result } = renderHook(() => useKeyedCopyFeedback<string>());

    let ok = true;
    await act(async () => {
      ok = await result.current.copy('link', 'https://example.com');
    });
    expect(ok).toBe(false);
    expect(result.current.copiedKey).toBeNull();
  });
});
