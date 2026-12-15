/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useBoardMode } from './useBoardMode';

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/interview');
});

describe('useBoardMode', () => {
  it('publishes the stored mode for the host, then a later pick', () => {
    localStorage.setItem('linear-pad:idea-board-mode:solo', 'workshop');
    const onPublishMode = vi.fn();
    const { result } = renderHook(() =>
      useBoardMode({ boardKey: 'solo', isHost: true, onPublishMode }),
    );
    expect(result.current.modeId).toBe('workshop');
    expect(onPublishMode).toHaveBeenCalledWith('workshop');

    act(() => result.current.setMode('retro'));
    expect(result.current.modeId).toBe('retro');
    expect(onPublishMode).toHaveBeenCalledWith('retro');
    expect(localStorage.getItem('linear-pad:idea-board-mode:solo')).toBe('retro');
  });

  it('does not republish a mode the room already has', () => {
    const onPublishMode = vi.fn();
    renderHook(() =>
      useBoardMode({
        boardKey: 'solo',
        isHost: true,
        publishedMode: 'interview',
        onPublishMode,
      }),
    );
    expect(onPublishMode).not.toHaveBeenCalled();
  });

  it('opens each board in its own remembered mode when the board key changes', () => {
    localStorage.setItem('linear-pad:idea-board-mode:solo', 'freeform');
    localStorage.setItem('linear-pad:idea-board-mode:room:1', 'retro');
    const { result, rerender } = renderHook(
      ({ boardKey }: { boardKey: string }) => useBoardMode({ boardKey, isHost: true }),
      { initialProps: { boardKey: 'solo' } },
    );
    expect(result.current.modeId).toBe('freeform');
    rerender({ boardKey: 'room:1' });
    expect(result.current.modeId).toBe('retro');
    rerender({ boardKey: 'solo' });
    expect(result.current.modeId).toBe('freeform');
    // A board with nothing remembered keeps the mode on screen.
    rerender({ boardKey: 'room:2' });
    expect(result.current.modeId).toBe('freeform');
  });

  it('follows the host mode and ignores a later guest pick', () => {
    const onPublishMode = vi.fn();
    const { result, rerender } = renderHook(
      ({ publishedMode }: { publishedMode: string | undefined }) =>
        useBoardMode({
          boardKey: 'room:1',
          isHost: false,
          ...(publishedMode === undefined ? {} : { publishedMode }),
          onPublishMode,
        }),
      { initialProps: { publishedMode: undefined } as { publishedMode: string | undefined } },
    );

    act(() => result.current.setMode('retro'));
    expect(result.current.modeId).toBe('retro');

    rerender({ publishedMode: 'workshop' });
    expect(result.current.modeId).toBe('workshop');
    expect(localStorage.getItem('linear-pad:idea-board-mode:room:1')).toBe('workshop');

    act(() => result.current.setMode('freeform'));
    expect(result.current.modeId).toBe('workshop');
    expect(onPublishMode).not.toHaveBeenCalled();
  });
});
