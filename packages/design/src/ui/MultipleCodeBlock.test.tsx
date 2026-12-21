// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MultipleCodeBlock, type MultipleCodeBlockFile } from './MultipleCodeBlock';

const FILES: MultipleCodeBlockFile[] = [
  { name: 'npm', language: 'bash', code: 'npm install @linearbits/sdk\n' },
  { name: 'pnpm', language: 'bash', code: 'pnpm add @linearbits/sdk' },
  { name: 'yarn', language: 'bash', code: 'yarn add @linearbits/sdk' },
];

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('MultipleCodeBlock', () => {
  it('renders ARIA tabs wired to panels with the first file active', () => {
    render(<MultipleCodeBlock files={FILES} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(screen.getByRole('tablist', { name: 'Code variants' })).toBeTruthy();
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(tabs[0]?.tabIndex).toBe(0);
    expect(tabs[1]?.tabIndex).toBe(-1);
    const panel = screen.getByRole('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs[0]?.id);
    expect(tabs[0]?.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.textContent).toContain('npm install @linearbits/sdk');
  });

  it('supports Arrow/Home/End keyboard navigation with wrap-around', () => {
    const onValueChange = vi.fn();
    render(<MultipleCodeBlock files={FILES} onValueChange={onValueChange} />);
    const tabs = screen.getAllByRole('tab');
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tabs[1]!, { key: 'End' });
    expect(document.activeElement).toBe(tabs[2]);
    fireEvent.keyDown(tabs[2]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(tabs[0]);
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(tabs[2]);
    fireEvent.keyDown(tabs[2]!, { key: 'Home' });
    expect(document.activeElement).toBe(tabs[0]);
    expect(onValueChange.mock.calls.map((call) => call[0])).toEqual([
      'pnpm',
      'yarn',
      'npm',
      'yarn',
      'npm',
    ]);
  });

  it('persists the selected tab under storageKey and restores it on mount', () => {
    const { unmount } = render(<MultipleCodeBlock files={FILES} storageKey="pkg-manager" />);
    fireEvent.click(screen.getByRole('tab', { name: 'yarn' }));
    expect(window.localStorage.getItem('pkg-manager')).toBe('yarn');
    unmount();
    render(<MultipleCodeBlock files={FILES} storageKey="pkg-manager" />);
    expect(screen.getByRole('tab', { name: 'yarn' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toContain('yarn add');
  });

  it('ignores stale stored values and survives storage errors', () => {
    window.localStorage.setItem('pkg-manager', 'bun');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    render(<MultipleCodeBlock files={FILES} storageKey="pkg-manager" />);
    expect(screen.getByRole('tab', { name: 'npm' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'pnpm' }));
    expect(screen.getByRole('tab', { name: 'pnpm' }).getAttribute('aria-selected')).toBe('true');
  });

  it('honours the controlled value', () => {
    const onValueChange = vi.fn();
    render(<MultipleCodeBlock files={FILES} value="pnpm" onValueChange={onValueChange} />);
    fireEvent.click(screen.getByRole('tab', { name: 'yarn' }));
    expect(onValueChange).toHaveBeenCalledWith('yarn');
    expect(screen.getByRole('tab', { name: 'pnpm' }).getAttribute('aria-selected')).toBe('true');
  });

  it('copies the active file and shows transient feedback', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const onCopy = vi.fn();
    render(<MultipleCodeBlock files={FILES} defaultValue="pnpm" onCopy={onCopy} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy pnpm' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith('pnpm add @linearbits/sdk');
    expect(onCopy).toHaveBeenCalledWith(FILES[1]);
    expect(screen.getByRole('button', { name: 'Copied pnpm' })).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByRole('button', { name: 'Copy pnpm' })).toBeTruthy();
  });

  it('renders nothing for an empty file list', () => {
    const { container } = render(<MultipleCodeBlock files={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
