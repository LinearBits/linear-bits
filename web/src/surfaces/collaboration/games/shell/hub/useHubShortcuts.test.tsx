/**
 * @vitest-environment happy-dom
 */
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHubShortcuts, type HubShortcutHandlers } from './useHubShortcuts';

function handlers(): HubShortcutHandlers {
  return {
    focusSearch: vi.fn(),
    toggleReady: vi.fn(),
    surprise: vi.fn(),
    toggleInvite: vi.fn(),
    recenter: vi.fn(),
    stageNth: vi.fn(),
    showHelp: vi.fn(),
    closeOverlays: vi.fn(),
  };
}

function press(code: string, key = '') {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true }));
}

describe('useHubShortcuts', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('stages the nth listed game from a digit key', () => {
    const h = handlers();
    renderHook(() => useHubShortcuts(true, h));

    press('Digit2', '2');
    press('KeyS', 's');

    expect(h.stageNth).toHaveBeenCalledWith(1);
    expect(h.surprise).toHaveBeenCalledTimes(1);
  });

  it('claims ? for the hub sheet, so the ERP shortcuts sheet stays shut', () => {
    const h = handlers();
    renderHook(() => useHubShortcuts(true, h));
    const event = new KeyboardEvent('keydown', {
      code: 'Slash',
      key: '?',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });

    window.dispatchEvent(event);

    expect(h.showHelp).toHaveBeenCalledTimes(1);
    expect(h.focusSearch).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves keys alone while a modal dialog is open, except Escape', () => {
    const h = handlers();
    renderHook(() => useHubShortcuts(true, h));
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    document.body.append(dialog);

    press('Digit1', '1');
    press('KeyS', 's');
    press('KeyI', 'i');
    press('Escape', 'Escape');

    expect(h.stageNth).not.toHaveBeenCalled();
    expect(h.surprise).not.toHaveBeenCalled();
    expect(h.toggleInvite).not.toHaveBeenCalled();
    expect(h.closeOverlays).toHaveBeenCalledTimes(1);
  });
});
