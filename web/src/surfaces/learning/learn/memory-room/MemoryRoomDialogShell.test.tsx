/** @vitest-environment happy-dom */
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRoomDialogShell, type MemoryRoomDialogMode } from './MemoryRoomDialogShell';

function ShellHarness({ mode = 'modal' }: { mode?: MemoryRoomDialogMode }) {
  const [open, setOpen] = useState(true);
  return (
    <MemoryRoomDialogShell
      open={open}
      onClose={() => setOpen(false)}
      ariaLabel="Memory room test"
      closeLabel="Close test memory room"
      mode={mode}
      variant="corner"
      header={<strong>Room title</strong>}
      expandedContent={<div>Expanded room key</div>}
    >
      <div>Room photograph</div>
    </MemoryRoomDialogShell>
  );
}

describe('MemoryRoomDialogShell', () => {
  let appRoot: HTMLDivElement;
  let fullscreenTarget: Element | null;
  let originalRequestFullscreen: PropertyDescriptor | undefined;
  let originalExitFullscreen: PropertyDescriptor | undefined;
  let originalFullscreenElement: PropertyDescriptor | undefined;

  beforeEach(() => {
    appRoot = document.createElement('div');
    appRoot.id = 'root';
    document.body.append(appRoot);
    fullscreenTarget = null;
    originalRequestFullscreen = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'requestFullscreen',
    );
    originalExitFullscreen = Object.getOwnPropertyDescriptor(document, 'exitFullscreen');
    originalFullscreenElement = Object.getOwnPropertyDescriptor(document, 'fullscreenElement');
  });

  afterEach(() => {
    cleanup();
    appRoot.remove();
    if (originalRequestFullscreen) {
      Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', originalRequestFullscreen);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
    }
    if (originalExitFullscreen) {
      Object.defineProperty(document, 'exitFullscreen', originalExitFullscreen);
    } else {
      Reflect.deleteProperty(document, 'exitFullscreen');
    }
    if (originalFullscreenElement) {
      Object.defineProperty(document, 'fullscreenElement', originalFullscreenElement);
    } else {
      Reflect.deleteProperty(document, 'fullscreenElement');
    }
  });

  it('keeps details out of compact mode, then expands and collapses before closing', () => {
    // Inside #root — the subtree the shell marks inert — so restoring focus to
    // it exercises the real trigger placement rather than an exempt sibling.
    const trigger = document.createElement('button');
    appRoot.append(trigger);
    trigger.focus();
    render(<ShellHarness />);

    const dialog = screen.getByRole('dialog', { name: 'Memory room test' });
    expect(dialog.getAttribute('data-presentation')).toBe('compact');
    expect(screen.queryByText('Expanded room key')).toBeNull();
    expect(appRoot.hasAttribute('inert')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Expand memory room' }));
    expect(dialog.getAttribute('data-presentation')).toBe('expanded');
    expect(screen.getByText('Expanded room key')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Memory room test' })).toBeTruthy();
    expect(screen.queryByText('Expanded room key')).toBeNull();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Memory room test' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('makes a compact notice modal only when its full view opens', () => {
    render(<ShellHarness mode="notice" />);

    const dialog = screen.getByRole('dialog', { name: 'Memory room test' });
    expect(dialog.getAttribute('aria-modal')).toBeNull();
    expect(appRoot.hasAttribute('inert')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Expand memory room' }));
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(appRoot.hasAttribute('inert')).toBe(true);
  });

  it('closes without passing portal clicks to the surrounding problem book', () => {
    const parentClick = vi.fn();
    render(
      <div onClick={parentClick}>
        <ShellHarness />
      </div>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close test memory room' }));
    expect(screen.queryByRole('dialog', { name: 'Memory room test' })).toBeNull();
    expect(parentClick).not.toHaveBeenCalled();
  });

  it('uses the dialog element for computer fullscreen and exits before closing', async () => {
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenTarget,
    });
    const requestFullscreen = vi.fn(function () {
      fullscreenTarget = document.querySelector('[data-memory-room-dialog-shell]');
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    });
    const exitFullscreen = vi.fn(() => {
      fullscreenTarget = null;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    });
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: exitFullscreen,
    });

    render(<ShellHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Use computer fullscreen' }));

    const dialog = screen.getByRole('dialog', { name: 'Memory room test' });
    await waitFor(() => expect(dialog.getAttribute('data-native-fullscreen')).toBe('true'));
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(requestFullscreen.mock.instances[0]).toBe(dialog);
    expect(screen.getByText('Expanded room key')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close test memory room' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it('keeps the viewport-expanded dialog usable when native fullscreen is unavailable', () => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).requestFullscreen;
    render(<ShellHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Use computer fullscreen' }));

    expect(screen.getByRole('dialog').getAttribute('data-presentation')).toBe('expanded');
    expect(screen.getByText('Expanded room key')).toBeTruthy();
    expect(screen.getByText("Computer fullscreen isn't available here.")).toBeTruthy();
  });

  it('scrolls an overflowing primary pane via PageDown/PageUp in compact, expanded, and re-collapsed states', () => {
    render(<ShellHarness />);
    const dialog = screen.getByRole('dialog', { name: 'Memory room test' });
    const primary = dialog.querySelector('.memory-room-dialog-shell__primary') as HTMLElement;
    const closeButton = screen.getByRole('button', { name: 'Close test memory room' });

    const installOverflow = (el: HTMLElement, clientHeight: number, scrollHeight: number) => {
      let top = 0;
      Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => clientHeight });
      Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => scrollHeight });
      Object.defineProperty(el, 'scrollTop', {
        configurable: true,
        get: () => top,
        set: (value: number) => {
          top = Math.max(0, Math.min(scrollHeight - clientHeight, value));
        },
      });
      el.scrollBy = ((arg?: ScrollToOptions | number, y?: number) => {
        const delta = typeof arg === 'number' ? (y ?? 0) : (arg?.top ?? 0);
        el.scrollTop = el.scrollTop + delta;
      }) as HTMLElement['scrollBy'];
    };

    installOverflow(primary, 320, 720);

    // Compact mode: initial chrome focus forwards PageDown/PageUp to primary pane.
    closeButton.focus();
    fireEvent.keyDown(closeButton, { key: 'PageDown' });
    expect(primary.scrollTop).toBeGreaterThan(0);
    fireEvent.keyDown(closeButton, { key: 'PageDown' });
    expect(primary.scrollTop).toBe(400);
    fireEvent.keyDown(closeButton, { key: 'PageUp' });
    expect(primary.scrollTop).toBeLessThan(400);

    // Expanded mode: chrome PageDown still scrolls primary, while expanded aside keeps its own keys.
    primary.scrollTop = 0;
    const expandButton = screen.getByRole('button', { name: 'Expand memory room' });
    fireEvent.click(expandButton);
    expect(dialog.getAttribute('data-presentation')).toBe('expanded');
    const collapseButton = screen.getByRole('button', {
      name: 'Return memory room to compact view',
    });
    collapseButton.focus();
    fireEvent.keyDown(collapseButton, { key: 'PageDown' });
    expect(primary.scrollTop).toBeGreaterThan(0);

    const beforeAsideKey = primary.scrollTop;
    const expandedKey = screen.getByText('Expanded room key');
    fireEvent.keyDown(expandedKey, { key: 'PageDown' });
    expect(primary.scrollTop).toBe(beforeAsideKey);

    // Collapsing back to compact preserves primary scrolling.
    primary.scrollTop = 0;
    fireEvent.click(collapseButton);
    expect(dialog.getAttribute('data-presentation')).toBe('compact');
    fireEvent.keyDown(closeButton, { key: 'PageDown' });
    expect(primary.scrollTop).toBeGreaterThan(0);
    fireEvent.keyDown(closeButton, { key: 'PageDown' });
    expect(primary.scrollTop).toBe(400);
  });

  it('falls back to a scrollable direct child when primary uses overflow-y: hidden', () => {
    render(<ShellHarness />);
    const dialog = screen.getByRole('dialog', { name: 'Memory room test' });
    const primary = dialog.querySelector('.memory-room-dialog-shell__primary') as HTMLElement;
    const child = primary.firstElementChild as HTMLElement;
    const closeButton = screen.getByRole('button', { name: 'Close test memory room' });

    primary.style.overflowY = 'hidden';
    child.style.overflowY = 'auto';
    let top = 0;
    Object.defineProperty(child, 'clientHeight', { configurable: true, get: () => 300 });
    Object.defineProperty(child, 'scrollHeight', { configurable: true, get: () => 650 });
    Object.defineProperty(child, 'scrollTop', {
      configurable: true,
      get: () => top,
      set: (value: number) => {
        top = Math.max(0, Math.min(350, value));
      },
    });
    child.scrollBy = ((arg?: ScrollToOptions | number, y?: number) => {
      const delta = typeof arg === 'number' ? (y ?? 0) : (arg?.top ?? 0);
      child.scrollTop = child.scrollTop + delta;
    }) as HTMLElement['scrollBy'];

    closeButton.focus();
    fireEvent.keyDown(closeButton, { key: 'PageDown' });
    expect(child.scrollTop).toBeGreaterThan(0);
  });
});
