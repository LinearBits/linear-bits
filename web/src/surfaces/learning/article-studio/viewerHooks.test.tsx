/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { usePageKey, useFlash, useSlashFocus, useViewerChoice, useViewerFlag } from './viewerHooks';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
beforeEach(() => window.localStorage.clear());

describe('viewer preferences', () => {
  it('remembers a choice and ignores a stored value outside the allowed set', () => {
    window.localStorage.setItem('pref:layout', 'board');
    const { result } = renderHook(() =>
      useViewerChoice('pref:layout', ['grid', 'list'] as const, 'grid'),
    );
    expect(result.current[0]).toBe('grid');
    act(() => result.current[1]('list'));
    expect(result.current[0]).toBe('list');
    expect(window.localStorage.getItem('pref:layout')).toBe('list');
  });

  it('remembers a flag and falls back when nothing is stored', () => {
    const first = renderHook(() => useViewerFlag('pref:compact', true));
    expect(first.result.current[0]).toBe(true);
    act(() => first.result.current[1](false));
    expect(window.localStorage.getItem('pref:compact')).toBe('0');
    const again = renderHook(() => useViewerFlag('pref:compact', true));
    expect(again.result.current[0]).toBe(false);
  });

  it('keeps working for the visit when storage refuses writes', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useViewerFlag('pref:blocked', false));
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
  });
});

describe('useFlash', () => {
  it('turns off after the delay and stops its timer on unmount', () => {
    vi.useFakeTimers();
    const clear = vi.spyOn(window, 'clearTimeout');
    const { result, unmount } = renderHook(() => useFlash(1000));
    act(() => result.current[1]());
    expect(result.current[0]).toBe(true);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current[0]).toBe(false);
    act(() => result.current[1]());
    unmount();
    expect(clear).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('useSlashFocus', () => {
  it('focuses the search box on "/" but leaves a key typed into another field alone', () => {
    const search = document.createElement('input');
    const other = document.createElement('textarea');
    document.body.append(search, other);
    renderHook(() => useSlashFocus({ current: search }));

    const typed = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    other.focus();
    other.dispatchEvent(typed);
    expect(typed.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(other);

    other.blur();
    const pressed = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    document.body.dispatchEvent(pressed);
    expect(pressed.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(search);
    search.remove();
    other.remove();
  });

  it('leaves "/" alone while the search box is hidden or a dialog sits above it', () => {
    const search = document.createElement('input');
    document.body.append(search);
    const press = () => {
      const event = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
      document.body.dispatchEvent(event);
      return event.defaultPrevented;
    };

    const hidden = renderHook(() => useSlashFocus({ current: search }, false));
    expect(press()).toBe(false);
    hidden.unmount();

    renderHook(() => useSlashFocus({ current: search }));
    const dialog = document.createElement('div');
    dialog.setAttribute('aria-modal', 'true');
    document.body.append(dialog);
    expect(press()).toBe(false);
    expect(document.activeElement).not.toBe(search);

    dialog.remove();
    expect(press()).toBe(true);
    expect(document.activeElement).toBe(search);
    search.remove();
  });
});

describe('usePageKey', () => {
  it('runs on a bare key press, but not in a field, with a modifier, or inside an open dialog', () => {
    const run = vi.fn();
    const field = document.createElement('input');
    const lightbox = document.createElement('dialog');
    const close = document.createElement('button');
    lightbox.append(close);
    document.body.append(field, lightbox);
    renderHook(() => usePageKey('n', run));
    const press = (target: EventTarget, init: KeyboardEventInit = {}) =>
      target.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'n', bubbles: true, cancelable: true, ...init }),
      );

    press(field);
    press(document.body, { ctrlKey: true });
    lightbox.setAttribute('open', '');
    press(close);
    expect(run).not.toHaveBeenCalled();

    lightbox.removeAttribute('open');
    press(document.body);
    expect(run).toHaveBeenCalledOnce();
    field.remove();
    lightbox.remove();
  });
});
