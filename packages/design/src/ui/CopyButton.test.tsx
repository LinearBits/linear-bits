// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CopyButton } from './CopyButton';

const announceMock = vi.hoisted(() => vi.fn());
vi.mock('./announce', () => ({ announce: announceMock }));

const writeText = vi.fn<(text: string) => Promise<void>>();
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

beforeEach(() => {
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  announceMock.mockReset();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
  else delete (navigator as { clipboard?: unknown }).clipboard;
});

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('CopyButton', () => {
  it('copies text, swaps the label, announces, calls onCopy, then resets', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const onCopy = vi.fn();
    render(<CopyButton text="npm i" onCopy={onCopy} copiedResetMs={1500} />);
    const button = screen.getByRole('button', { name: 'Copy' });
    expect(button.dataset.state).toBe('idle');
    fireEvent.click(button);
    await flush();
    expect(writeText).toHaveBeenCalledWith('npm i');
    expect(screen.getByRole('button', { name: 'Copied' }).dataset.state).toBe('copied');
    expect(announceMock).toHaveBeenCalledWith('Copied');
    expect(onCopy).toHaveBeenCalledWith('npm i');
    expect(button.querySelector('[data-icon="b"]')?.getAttribute('data-state')).toBe('visible');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(screen.getByRole('button', { name: 'Copy' }).dataset.state).toBe('idle');
  });

  it('keeps an aria-label in iconOnly mode and swaps it when copied', async () => {
    render(<CopyButton text="x" iconOnly copyLabel="Copy key" copiedLabel="Key copied" />);
    const button = screen.getByRole('button', { name: 'Copy key' });
    expect(button.textContent).toBe('');
    fireEvent.click(button);
    await flush();
    expect(button.getAttribute('aria-label')).toBe('Key copied');
  });

  it('prefers an explicit aria-label', async () => {
    render(<CopyButton text="x" iconOnly aria-label="Copy connection string" />);
    const button = screen.getByRole('button', { name: 'Copy connection string' });
    fireEvent.click(button);
    await flush();
    expect(button.getAttribute('aria-label')).toBe('Copy connection string');
  });

  it('resolves asyncText and reports the copied text', async () => {
    const onCopy = vi.fn();
    render(<CopyButton asyncText={() => 'computed'} onCopy={onCopy} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await flush();
    expect(writeText).toHaveBeenCalledWith('computed');
    expect(onCopy).toHaveBeenCalledWith('computed');
  });

  it('announces failures assertively and stays idle', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const onCopyError = vi.fn();
    render(<CopyButton text="x" onCopyError={onCopyError} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await flush();
    expect(onCopyError).toHaveBeenCalledTimes(1);
    expect(announceMock).toHaveBeenCalledWith('Copy failed', 'assertive');
    expect(screen.getByRole('button', { name: 'Copy' }).dataset.state).toBe('idle');
  });

  it('respects disabled and a prevented onClick', async () => {
    const { rerender } = render(<CopyButton text="x" disabled />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    rerender(<CopyButton text="x" onClick={(e) => e.preventDefault()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await flush();
    expect(writeText).not.toHaveBeenCalled();
  });
});
