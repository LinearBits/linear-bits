/**
 * @vitest-environment happy-dom
 */
import type { ComponentType } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetConsoleConfig, setFeatureEnabled } from '../consoleConfig';
import { parseNotes, serializeNotes, type NoteEntry } from '../logic/noteEntries';
import { NotesBody } from './NotesPanel';

const mocks = vi.hoisted(() => ({
  patch: vi.fn(),
  notes: '',
  questions: [] as { id: string; text: string; category: string; asked: boolean }[],
}));

vi.mock('../StudioSessionProvider', () => {
  const session = () => ({
    notes: mocks.notes,
    saveStatus: 'idle',
    patch: mocks.patch,
    questions: mocks.questions,
  });
  return {
    useStudioSession: session,
    useStudioSessionMeta: session,
    useStudioSessionData: session,
  };
});

vi.mock('../hostPanel', () => ({
  SaveStatusChip: () => null,
  hostPanel: (_title: string, Body: ComponentType) => Body,
}));

vi.mock('../studioStore', () => ({
  useStudioStore: () => ({ activeCue: null }),
  useStudioField: (key: string) => (key === 'activeCue' ? null : undefined),
}));

vi.mock('../sessionTimeline', () => ({
  currentBeatSeconds: () => 42,
}));

const entry: NoteEntry = { id: 'n1', at: 30, tag: 'note', text: 'Solid intro' };

beforeEach(() => {
  resetConsoleConfig();
  mocks.patch.mockReset();
  mocks.notes = serializeNotes([entry], 'Plain scratch');
  mocks.questions = [];
});

describe('NotesBody', () => {
  it('never exposes the structured-entries block in plain mode (G18)', () => {
    setFeatureEnabled('timestampedNotes', false);
    render(<NotesBody />);

    const preview = screen.getByRole('button', { name: 'Open private notes block editor' });
    expect(preview.textContent).toContain('Plain scratch');
    expect(preview.textContent).not.toContain('interview-entries');
    expect(screen.getByText(/1 timestamped note is saved/)).toBeTruthy();
  });

  it('preserves structured entries through plain-mode block edits', async () => {
    setFeatureEnabled('timestampedNotes', false);
    render(<NotesBody />);

    fireEvent.click(screen.getByRole('button', { name: 'Open private notes block editor' }));
    const dialog = screen.getByRole('dialog', { name: 'Private interview notes' });
    const editor = await within(dialog).findByRole(
      'group',
      { name: 'Block editor' },
      // The editor bundle loads lazily; a busy parallel run needs the headroom.
      { timeout: 30_000 },
    );
    const textbox = editor.querySelector('[contenteditable="true"]') as HTMLElement;
    await act(async () => {
      const paragraph = textbox.querySelector('p') ?? textbox;
      paragraph.textContent = 'Updated text';
      fireEvent.input(textbox);
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close Private interview notes' }));

    expect(mocks.patch).toHaveBeenCalledTimes(1);
    const [partial, debounce] = mocks.patch.mock.calls[0] as [{ notes: string }, number];
    // Typing rides the provider's debounce instead of PATCHing per pause.
    expect(debounce).toBeUndefined();
    const parsed = parseNotes(partial.notes);
    expect(parsed.freeText).toBe('Updated text');
    expect(parsed.entries).toEqual([entry]);
    expect(parsed.blocksJson).toContain('Updated text');
  }, 60_000);

  it('saves structured-mode scratch blocks alongside timestamped entries', async () => {
    setFeatureEnabled('timestampedNotes', true);
    render(<NotesBody />);

    fireEvent.click(screen.getByRole('button', { name: 'Open private notes block editor' }));
    const dialog = screen.getByRole('dialog', { name: 'Private interview notes' });
    const editor = await within(dialog).findByRole(
      'group',
      { name: 'Block editor' },
      // The editor bundle loads lazily; a busy parallel run needs the headroom.
      { timeout: 30_000 },
    );
    const textbox = editor.querySelector('[contenteditable="true"]') as HTMLElement;
    await act(async () => {
      const paragraph = textbox.querySelector('p') ?? textbox;
      paragraph.textContent = 'More context';
      fireEvent.input(textbox);
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close Private interview notes' }));

    const [partial, debounce] = mocks.patch.mock.calls[0] as [{ notes: string }, number];
    expect(debounce).toBeUndefined();
    expect(parseNotes(partial.notes).freeText).toBe('More context');
    expect(parseNotes(partial.notes).entries).toEqual([entry]);
  }, 60_000);

  it('groups entries under their question when By question is selected (noteThreads)', () => {
    setFeatureEnabled('timestampedNotes', true);
    mocks.questions = [
      { id: 'q1', text: 'Explain recursion', category: 'technical', asked: false },
    ];
    mocks.notes = serializeNotes(
      [
        { id: 'n1', at: 10, questionId: 'q1', tag: 'strength', text: 'Nailed it' },
        { id: 'n2', at: 20, tag: 'note', text: 'General rapport' },
      ],
      '',
    );
    render(<NotesBody />);

    // Flat by default — no question heading yet.
    expect(screen.queryByText('Explain recursion')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'By question' }));

    expect(screen.getByText('Explain recursion')).toBeTruthy();
    expect(screen.getByText('Unlinked')).toBeTruthy();
    expect(screen.getByText('Nailed it')).toBeTruthy();
    expect(screen.getByText('General rapport')).toBeTruthy();
  });

  it('hides the grouping toggle when noteThreads is off', () => {
    setFeatureEnabled('timestampedNotes', true);
    setFeatureEnabled('noteThreads', false);
    render(<NotesBody />);
    expect(screen.queryByRole('button', { name: 'By question' })).toBeNull();
  });

  it('commits tagged entries immediately', () => {
    setFeatureEnabled('timestampedNotes', true);
    render(<NotesBody />);

    fireEvent.change(screen.getByPlaceholderText('Log an observation…'), {
      target: { value: 'Great answer' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));

    const call = mocks.patch.mock.calls.at(-1) as [{ notes: string }, number];
    expect(call[1]).toBe(0);
    const parsed = parseNotes(call[0].notes);
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[1]?.text).toBe('Great answer');
    expect(parsed.entries[1]?.at).toBe(42);
    expect(parsed.freeText).toBe('Plain scratch');
  });
});
