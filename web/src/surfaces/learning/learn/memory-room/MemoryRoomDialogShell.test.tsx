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
});
