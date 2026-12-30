// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { installSyncStatus, resetSyncStatus, setSyncStatus } from '@/store/persistence/sync';
import {
  SCRATCH_PAD_ITEM_ID,
  clearItemNote,
  getItemNote,
  notesSnapshot,
  setItemNote,
} from '@/store/persistence/notes';
import {
  blocksJsonFromMarkdown,
  decodePadNote,
  encodePadNote,
} from '@/store/persistence/scratchNoteBlocks';
import {
  exportAllScratchesJson,
  resetMultiScratchesForTests,
  setMultiScratchScope,
} from '@/store/persistence/multiScratchStore';
import { ScratchNoteCard } from './ScratchNoteCard';

const mockAccess = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: true,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => true),
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => mockAccess,
}));

const IMAGE_ONLY = JSON.stringify([
  { id: 'img', type: 'image', content: '', props: { url: 'data:image/png;base64,AA==' } },
]);
const TOO_BIG = JSON.stringify([
  { id: 'p', type: 'paragraph', content: 'keep me', props: {} },
  {
    id: 'img',
    type: 'image',
    content: '',
    props: { url: `data:image/png;base64,${'A'.repeat(60_000)}` },
  },
]);
/** What the host answered the last attachment with (`false` = the editor drops it). */
const editorAnswer = vi.hoisted(() => ({ last: undefined as boolean | void }));

// The block editor, reduced to a textarea over the document's plain text.
vi.mock('@/components/shared/TiptapBlockEditor', async () => {
  const blocks = await import('@/store/persistence/scratchNoteBlocks');
  return {
    TiptapBlockNotesEditor: ({
      value,
      onChange,
    }: {
      value: string;
      onChange: (json: string) => boolean | void;
    }) => (
      <>
        <textarea
          aria-label="Scratch note"
          value={blocks.plainTextFromNoteBlocks(value)}
          onChange={(event) => onChange(blocks.blocksJsonFromMarkdown(event.target.value))}
        />
        <button
          tabIndex={0}
          type="button"
          onClick={() => (editorAnswer.last = onChange(IMAGE_ONLY))}
        >
          Attach only
        </button>
        <button tabIndex={0} type="button" onClick={() => (editorAnswer.last = onChange(TOO_BIG))}>
          Attach too big
        </button>
      </>
    ),
  };
});

/** What a server pull does: commit the body, then announce it to mounted editors. */
function pull(text: string) {
  const body = encodePadNote(blocksJsonFromMarkdown(text));
  act(() => {
    setItemNote(SCRATCH_PAD_ITEM_ID, body);
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.NOTES(SCRATCH_PAD_ITEM_ID), newValue: body }),
    );
  });
}

async function editor() {
  return (await screen.findByRole('textbox', { name: 'Scratch note' })) as HTMLTextAreaElement;
}

describe('ScratchNoteCard', () => {
  let runtime: AppRuntime;
  const render = (ui: React.ReactElement) =>
    rtlRender(<RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>);

  beforeEach(() => {
    runtime = createTestRuntime();
    localStorage.clear();
    resetMultiScratchesForTests();
    for (const id of Object.keys(notesSnapshot().notes)) clearItemNote(id);
    resetSyncStatus(undefined, runtime);
    installSyncStatus(runtime);
    Object.assign(mockAccess, {
      canMark: true,
      canSave: true,
      savesToAccount: true,
      needsSignIn: false,
      pending: false,
      planUnresolved: false,
    });
    mockAccess.requireAccount.mockClear();
  });

  afterEach(() => {
    resetSyncStatus(undefined, runtime, true);
  });

  it('reports note sync progress even when another store is still in error', async () => {
    setSyncStatus(
      { health: 'error', status: 400, code: 'bad_request' },
      'unrelated-store',
      runtime,
    );
    setSyncStatus(
      { health: 'pending', status: 503, code: 'unavailable' },
      STORAGE_KEYS.LEARNER_NOTES,
      runtime,
    );
    render(<ScratchNoteCard accountSyncReady />);
    expect(await screen.findByText(/waiting to sync/i)).toBeTruthy();
    expect(screen.queryByText(/synced to your account/i)).toBeNull();

    act(() =>
      setSyncStatus(
        { health: 'synced', status: 200, code: '' },
        STORAGE_KEYS.LEARNER_NOTES,
        runtime,
      ),
    );

    expect(screen.getByText(/synced to your account/i)).toBeTruthy();
  });

  it('keeps a Free account note in this browser and never promises account sync', async () => {
    Object.assign(mockAccess, { canMark: false, canSave: true, savesToAccount: false });
    setSyncStatus({ health: 'synced', status: 200, code: '' }, STORAGE_KEYS.LEARNER_NOTES, runtime);
    render(<ScratchNoteCard accountSyncReady />);
    fireEvent.change(await editor(), { target: { value: 'free idea' } });

    expect(decodePadNote(getItemNote(SCRATCH_PAD_ITEM_ID)).plain).toBe('free idea');
    expect(screen.getByText(/saved on this device/i)).toBeTruthy();
    expect(screen.queryByText(/sync(ed|s) to your account/i)).toBeNull();
    expect(screen.getByText('Saved in this browser, not in your account.')).toBeTruthy();
    expect(screen.getByText('Keep it with Pro')).toBeTruthy();
  });

  it('keeps a read-only staff view off the learner’s saved note', async () => {
    setItemNote(SCRATCH_PAD_ITEM_ID, 'learner note');
    Object.assign(mockAccess, { canMark: false, canSave: false, savesToAccount: false });
    render(<ScratchNoteCard accountSyncReady />);
    const box = await editor();
    expect(box.value).toBe('');
    expect(screen.getByText('For this visit only')).toBeTruthy();
    fireEvent.change(box, { target: { value: 'staff typing' } });
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe('learner note');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('shows the check state, not a note or an upsell, while identity is unsettled', () => {
    setItemNote(SCRATCH_PAD_ITEM_ID, 'private');
    Object.assign(mockAccess, {
      canMark: false,
      canSave: false,
      savesToAccount: false,
      pending: true,
      planUnresolved: true,
    });
    render(<ScratchNoteCard accountSyncReady />);
    expect(screen.getByRole('status').textContent).toMatch(/checking note save access/i);
    expect(screen.queryByRole('textbox', { name: 'Scratch note' })).toBeNull();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('restores guest My Notes from browser storage without exposing them to another account', async () => {
    Object.assign(mockAccess, { canMark: false, canSave: true, savesToAccount: false });
    mockAccess.needsSignIn = true;
    const view = render(<ScratchNoteCard accountSyncReady={false} />);
    fireEvent.change(await editor(), { target: { value: 'guest idea' } });
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe('');
    expect(screen.getByText('Saved in this browser')).toBeTruthy();
    expect(exportAllScratchesJson()).toContain('guest idea');

    view.unmount();
    setMultiScratchScope('another-account');
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe('');
    expect(exportAllScratchesJson()).not.toContain('guest idea');
    render(<ScratchNoteCard accountSyncReady={false} />);
    expect((await editor()).value).toBe('');
    act(() => setMultiScratchScope(null));
    expect((await editor()).value).toBe('guest idea');
  });

  it('opens a pre-block note as blocks without rewriting it', async () => {
    setItemNote(SCRATCH_PAD_ITEM_ID, '# Plan\n- [x] sweep line');
    const before = notesSnapshot().notes[SCRATCH_PAD_ITEM_ID]?.updatedAt;
    render(<ScratchNoteCard accountSyncReady />);

    expect((await editor()).value).toBe('Plan\n[x] sweep line');
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe('# Plan\n- [x] sweep line');
    expect(notesSnapshot().notes[SCRATCH_PAD_ITEM_ID]?.updatedAt).toBe(before);
  });

  it('stores the plain-text projection first and the block document after it', async () => {
    render(<ScratchNoteCard accountSyncReady />);
    fireEvent.change(await editor(), { target: { value: 'two pointers\n- [ ] edge cases' } });

    const body = getItemNote(SCRATCH_PAD_ITEM_ID);
    expect(body.startsWith('two pointers\n[ ] edge cases\n\n<!--scratch-blocks\n')).toBe(true);
  });

  it('never lets a pull rewrite the focused editor, and adopts it once focus leaves', async () => {
    render(<ScratchNoteCard accountSyncReady />);
    const box = await editor();
    fireEvent.change(box, { target: { value: 'mine' } });
    box.focus();

    pull('from another device');
    expect(box.value).toBe('mine');

    act(() => box.blur());
    fireEvent.blur(box);
    await waitFor(async () => expect((await editor()).value).toBe('from another device'));
  });

  it('adopts a pull straight away when the editor is not focused', async () => {
    render(<ScratchNoteCard accountSyncReady />);
    await editor();
    pull('synced text');
    expect((await editor()).value).toBe('synced text');
  });

  it('keeps a note that holds only an image, and lets it be cleared', async () => {
    render(<ScratchNoteCard accountSyncReady />);
    await editor();
    fireEvent.click(screen.getByRole('button', { name: 'Attach only' }));

    expect(editorAnswer.last).toBe(true);
    const body = getItemNote(SCRATCH_PAD_ITEM_ID);
    expect(JSON.parse(decodePadNote(body).blocksJson)).toEqual(JSON.parse(IMAGE_ONLY));
    expect(screen.getByRole('button', { name: 'Clear note' })).toBeTruthy();
  });

  it('tells the editor to drop an attachment past the cap, and keeps saving later edits', async () => {
    render(<ScratchNoteCard accountSyncReady />);
    const box = await editor();
    fireEvent.change(box, { target: { value: 'keep me' } });
    const kept = getItemNote(SCRATCH_PAD_ITEM_ID);

    fireEvent.click(screen.getByRole('button', { name: 'Attach too big' }));
    expect(editorAnswer.last).toBe(false);
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe(kept);
    expect(screen.getByRole('status').textContent).toMatch(/size limit/i);

    fireEvent.change(box, { target: { value: 'keep me, then more' } });
    expect(decodePadNote(getItemNote(SCRATCH_PAD_ITEM_ID)).plain).toBe('keep me, then more');
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('refuses an edit past the byte cap instead of persisting it', async () => {
    render(<ScratchNoteCard accountSyncReady />);
    const box = await editor();
    fireEvent.change(box, { target: { value: 'keep me' } });
    const kept = getItemNote(SCRATCH_PAD_ITEM_ID);

    fireEvent.change(box, { target: { value: 'x'.repeat(60_000) } });
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe(kept);
    expect(screen.getByRole('status').textContent).toMatch(/size limit/i);
  });

  it('tombstones the note when the document is emptied', async () => {
    setItemNote(SCRATCH_PAD_ITEM_ID, 'precious');
    render(<ScratchNoteCard accountSyncReady />);
    fireEvent.change(await editor(), { target: { value: '' } });
    expect(notesSnapshot().notes[SCRATCH_PAD_ITEM_ID]).toBeUndefined();
  });
});
