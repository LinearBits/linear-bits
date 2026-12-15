/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetConsoleConfig } from './consoleConfig';
import { parseNotes } from './logic/noteEntries';
import { QuickNotePopover } from './QuickNotePopover';

const mocks = vi.hoisted(() => ({
  patch: vi.fn(),
  notes: '',
  activeCue: null as null | { id: string; text: string; at: number; asked: boolean },
}));

vi.mock('./StudioSessionProvider', () => ({
  useStudioSessionActions: () => ({ getNotes: () => mocks.notes, patch: mocks.patch }),
}));

vi.mock('./studioStore', () => ({
  useStudioStore: () => ({ activeCue: mocks.activeCue }),
  useStudioField: (key: string) => (key === 'activeCue' ? mocks.activeCue : undefined),
}));

vi.mock('./sessionTimeline', () => ({
  currentBeatSeconds: () => 42,
  recordEvent: vi.fn(),
}));

beforeEach(() => {
  resetConsoleConfig();
  mocks.patch.mockReset();
  mocks.notes = '';
  mocks.activeCue = null;
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  vi.useRealTimers();
});

function open() {
  render(<QuickNotePopover />);
  fireEvent.click(screen.getByTestId('studio-quick-note'));
}

describe('QuickNotePopover', () => {
  it('stays open while the next note is typed after a save', () => {
    open();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'First' } });
    fireEvent.click(screen.getByRole('button', { name: /Save to private notes/ }));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Second thought' } });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Second thought');
    expect(screen.getByRole('button', { name: 'Save to private notes' })).toBeTruthy();
  });

  it('shows which question the note will link to when a cue is active', () => {
    mocks.activeCue = { id: 'q1', text: 'Explain recursion', at: 0, asked: false };
    open();
    expect(screen.getByText(/Links to: Explain recursion/)).toBeTruthy();
  });

  it('shows unlinked state when the active cue is already asked', () => {
    mocks.activeCue = { id: 'q1', text: 'Explain recursion', at: 0, asked: true };
    open();
    expect(screen.getByText('Not linked to a question')).toBeTruthy();
  });

  it('links a saved note to the active cue and keeps the saved flash visible', () => {
    mocks.activeCue = { id: 'q1', text: 'Explain recursion', at: 0, asked: false };
    open();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Strong answer' } });
    fireEvent.click(screen.getByRole('button', { name: /Save to private notes/ }));

    expect(mocks.patch).toHaveBeenCalledTimes(1);
    const { entries } = parseNotes((mocks.patch.mock.calls[0] as [{ notes: string }])[0].notes);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.questionId).toBe('q1');
    expect(entries[0]?.text).toBe('Strong answer');

    // The confirmation is on-screen while the popover is still open.
    expect(screen.getByText('Saved to private notes')).toBeTruthy();

    // Popover closes only after the flash has been shown.
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.queryByRole('dialog', { name: 'Quick note' })).toBeNull();
  });

  it('saves without a questionId when there is no active cue', () => {
    open();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'General note' } });
    fireEvent.click(screen.getByRole('button', { name: /Save to private notes/ }));

    const { entries } = parseNotes((mocks.patch.mock.calls[0] as [{ notes: string }])[0].notes);
    expect(entries[0]?.questionId).toBeUndefined();
  });
});
