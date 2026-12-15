/**
 * @vitest-environment happy-dom
 */
import { forwardRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { STORAGE_KEYS } from '@/store/storageKeys';

vi.mock('@/store/persistence', () => ({
  readStorageText: (key: string, fallback: string) => localStorage.getItem(key) ?? fallback,
  writeStorageText: (key: string, value: string) => {
    localStorage.setItem(key, value);
  },
}));

vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasStatic: () => ({ item: { id: 'two-sum', title: 'Two Sum' } }),
  useCanvasCollabOptional: () => null,
  useSubDocSyncContext: () => null,
  Hint: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  TextArea: forwardRef<
    HTMLTextAreaElement,
    {
      value: string;
      onChange: (e: { target: { value: string } }) => void;
      placeholder?: string;
      className?: string;
    }
  >(function MockTextArea({ value, onChange, placeholder }, ref) {
    return (
      <textarea
        ref={ref}
        aria-label="Notes"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e)}
      />
    );
  }),
}));

const collabState = vi.hoisted(() => ({
  collab: null as { isCollaborating: boolean } | null,
  sync: null as {
    payload: { text: string };
    setPayload: (next: { text: string }) => void;
    readOnly: boolean;
    isLive: boolean;
  } | null,
}));

vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/collaboration/collab/canvasCollabContext')>()),
  useCanvasCollabOptional: () => collabState.collab,
}));

vi.mock('@/surfaces/collaboration/collab/sync/SubDocSyncProvider', () => ({
  useSubDocSyncContext: () => collabState.sync,
}));

vi.mock('@/shell/studioPrimitives', () => ({
  StudioBadge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

import { getItemNote, notesSyncForTests, setItemNote } from '@/store/persistence/notes';
import { NotesPanelBody } from './NotesPanelBody';

const noteAccess = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: true,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
}));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({ ...noteAccess, requireAccount: () => false }),
}));
// The save-to-account hint reads the same verdict.
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({ ...noteAccess, requireAccount: () => false }),
}));

describe('NotesPanelBody', () => {
  beforeEach(() => {
    localStorage.clear();
    collabState.collab = null;
    collabState.sync = null;
    Object.assign(noteAccess, {
      canMark: true,
      canSave: true,
      savesToAccount: true,
      needsSignIn: false,
      pending: false,
      planUnresolved: false,
    });
  });

  it('withholds a local note while the identity is unsettled', () => {
    setItemNote('two-sum', 'Private problem note');
    expect(getItemNote('two-sum')).toBe('Private problem note');
    Object.assign(noteAccess, {
      canMark: false,
      canSave: false,
      savesToAccount: false,
      pending: true,
      planUnresolved: true,
    });
    try {
      render(<NotesPanelBody />);
      expect(screen.getByRole('status').textContent).toMatch(
        /until learning access can be verified/i,
      );
      expect(screen.queryByRole('textbox', { name: 'Notes' })).toBeNull();
      expect(screen.queryByText('Private problem note')).toBeNull();
      expect(screen.queryByText(/Pro/)).toBeNull();
    } finally {
      notesSyncForTests.reset();
    }
  });

  it.each([
    ['Free account', false, 'Keep it with Pro'],
    ['guest', true, 'Sign in & go Pro to keep it'],
  ])('keeps a %s note in this browser and offers the account quietly', (_who, guest, cta) => {
    Object.assign(noteAccess, {
      canMark: false,
      canSave: true,
      savesToAccount: false,
      needsSignIn: guest,
    });
    vi.useFakeTimers();
    try {
      render(<NotesPanelBody />);
      fireEvent.change(screen.getByRole('textbox', { name: 'Notes' }), {
        target: { value: 'Local only' },
      });
      vi.advanceTimersByTime(400);
      expect(localStorage.getItem(STORAGE_KEYS.NOTES('two-sum'))).toBe('Local only');
      expect(screen.getByText('Saved in this browser, not in your account.')).toBeTruthy();
      expect(screen.getByText(cta)).toBeTruthy();
    } finally {
      vi.useRealTimers();
      notesSyncForTests.reset();
    }
  });

  it('shows no hint when the note reaches a Pro account', () => {
    render(<NotesPanelBody />);
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('renders the notes editor without a Mistakes tab', () => {
    render(<NotesPanelBody />);
    expect(screen.getByRole('textbox', { name: 'Notes' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Mistakes/ })).toBeNull();
    expect(screen.getByText('Invariant')).toBeTruthy();
    expect(screen.getByText('Markdown-ish · autosaved')).toBeTruthy();
  });

  it('autosaves typed notes for the current problem', () => {
    vi.useFakeTimers();
    try {
      render(<NotesPanelBody />);
      fireEvent.change(screen.getByRole('textbox', { name: 'Notes' }), {
        target: { value: 'Edge case · empty input' },
      });
      // The per-item key is written once per coalescing window, not per keystroke;
      // the panel reads through the store, which serves the keystroke at once.
      expect(getItemNote('two-sum')).toBe('Edge case · empty input');
      expect(localStorage.getItem(STORAGE_KEYS.NOTES('two-sum'))).toBeNull();

      vi.advanceTimersByTime(400);
      expect(localStorage.getItem(STORAGE_KEYS.NOTES('two-sum'))).toBe('Edge case · empty input');
    } finally {
      vi.useRealTimers();
    }
  });

  it('appends a quick-chip line to a local note', () => {
    render(<NotesPanelBody />);
    const box = screen.getByRole('textbox', { name: 'Notes' });
    fireEvent.change(box, { target: { value: 'two pointers  ' } });
    fireEvent.click(screen.getByText('Invariant'));
    expect((box as HTMLTextAreaElement).value).toBe('two pointers\nInvariant · ');
    expect(getItemNote('two-sum')).toBe('two pointers\nInvariant · ');
  });

  it('writes a quick-chip line through the shared sub-doc, and not while locked', () => {
    const setPayload = vi.fn();
    collabState.collab = { isCollaborating: true };
    collabState.sync = { payload: { text: 'shared' }, setPayload, readOnly: false, isLive: true };
    const { rerender } = render(<NotesPanelBody />);
    fireEvent.click(screen.getByText('Edge case'));
    expect(setPayload).toHaveBeenCalledWith({ text: 'shared\nEdge case · ' });

    setPayload.mockClear();
    collabState.sync = { ...collabState.sync, readOnly: true };
    rerender(<NotesPanelBody />);
    fireEvent.click(screen.getByText('Reminder'));
    expect(setPayload).not.toHaveBeenCalled();
  });

  // The two buttons differ only by colour; a screen reader or voice-control user
  // otherwise cannot tell whether the pane is showing the editor or the preview.
  describe('Write/Preview toggle', () => {
    function toggle() {
      const group = screen.getByRole('group', { name: 'Notes mode' });
      return {
        write: within(group).getByRole('button', { name: /^write$/i }),
        preview: within(group).getByRole('button', { name: /^preview$/i }),
      };
    }

    it('exposes which mode is showing and follows the click', () => {
      render(<NotesPanelBody />);
      const { write, preview } = toggle();
      expect(write.getAttribute('aria-pressed')).toBe('true');
      expect(preview.getAttribute('aria-pressed')).toBe('false');

      fireEvent.click(preview);
      expect(write.getAttribute('aria-pressed')).toBe('false');
      expect(preview.getAttribute('aria-pressed')).toBe('true');
      expect(screen.queryByRole('textbox', { name: 'Notes' })).toBeNull();

      fireEvent.click(write);
      expect(write.getAttribute('aria-pressed')).toBe('true');
      expect(preview.getAttribute('aria-pressed')).toBe('false');
    });

    it('exposes the mode on the shared notes too', () => {
      collabState.collab = { isCollaborating: true };
      collabState.sync = {
        payload: { text: 'shared' },
        setPayload: vi.fn(),
        readOnly: false,
        isLive: true,
      };
      render(<NotesPanelBody />);
      const { write, preview } = toggle();
      expect(write.getAttribute('aria-pressed')).toBe('true');

      fireEvent.click(preview);
      expect(write.getAttribute('aria-pressed')).toBe('false');
      expect(preview.getAttribute('aria-pressed')).toBe('true');
    });
  });

  it('stores a shared note in the draft envelope when that editor is chosen', async () => {
    const setPayload = vi.fn();
    collabState.collab = { isCollaborating: true };
    collabState.sync = {
      payload: { text: 'hello' },
      setPayload,
      readOnly: false,
      isLive: false,
    };
    render(<NotesPanelBody />);
    fireEvent.click(screen.getByRole('button', { name: /^draft$/i }));
    await waitFor(() => expect(setPayload).toHaveBeenCalled());
    const saved = setPayload.mock.calls.at(-1)?.[0].text as string;
    expect(saved.startsWith('\u0000lb-notes:draft\n')).toBe(true);
    expect(saved).toContain('hello');
  });

  it('stores a shared note in the block envelope when that editor is chosen', async () => {
    const setPayload = vi.fn();
    collabState.collab = { isCollaborating: true };
    collabState.sync = {
      payload: { text: 'hello' },
      setPayload,
      readOnly: false,
      isLive: false,
    };
    render(<NotesPanelBody />);
    fireEvent.click(screen.getByRole('button', { name: /^blocks$/i }));
    await waitFor(() => expect(setPayload).toHaveBeenCalled());
    const saved = setPayload.mock.calls.at(-1)?.[0].text as string;
    expect(saved.startsWith('\u0000lb-notes:block\n')).toBe(true);
    expect(saved).toContain('hello');
  });

  it('asks before flattening a formatted shared block note, and keeps it on cancel', async () => {
    const setPayload = vi.fn();
    const blocks = JSON.stringify([
      { id: 'h', type: 'heading-2', content: 'Plan', props: {} },
      { id: 'c', type: 'code', content: 'const x = 1;', props: { language: 'ts' } },
    ]);
    collabState.collab = { isCollaborating: true };
    collabState.sync = {
      payload: { text: `\u0000lb-notes:block\n${blocks}` },
      setPayload,
      readOnly: false,
      isLive: false,
    };
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    try {
      render(<NotesPanelBody />);
      fireEvent.click(screen.getByRole('button', { name: /^text$/i }));
      expect(confirm).toHaveBeenCalledTimes(1);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(setPayload).not.toHaveBeenCalled();

      confirm.mockReturnValue(true);
      fireEvent.click(screen.getByRole('button', { name: /^text$/i }));
      await waitFor(() => expect(setPayload).toHaveBeenCalledTimes(1));
      expect(setPayload.mock.calls[0]?.[0].text).toBe('Plan\nconst x = 1;');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('counts the shared block note text, not its serialized JSON', () => {
    collabState.collab = { isCollaborating: true };
    collabState.sync = {
      payload: {
        text: `\u0000lb-notes:block\n${JSON.stringify([{ id: 'p', type: 'paragraph', content: 'hi' }])}`,
      },
      setPayload: vi.fn(),
      readOnly: false,
      isLive: false,
    };
    const { container } = render(<NotesPanelBody />);
    expect(container.querySelector('.notes-panel__count')?.textContent).toBe('2');
  });

  it('switches a plain-paragraph block note without asking', async () => {
    const setPayload = vi.fn();
    collabState.collab = { isCollaborating: true };
    collabState.sync = {
      payload: {
        text: `\u0000lb-notes:block\n${JSON.stringify([{ id: 'p', type: 'paragraph', content: 'hi' }])}`,
      },
      setPayload,
      readOnly: false,
      isLive: false,
    };
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    try {
      render(<NotesPanelBody />);
      fireEvent.click(screen.getByRole('button', { name: /^text$/i }));
      await waitFor(() => expect(setPayload).toHaveBeenCalled());
      expect(confirm).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
