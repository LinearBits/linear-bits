/**
 * @vitest-environment happy-dom
 *
 * "This note stays on this device" is a claim about one note. The store used to
 * raise a single flag as soon as any note in the account was over the 50 KB sync
 * cap, so every other note's footer told the learner their small, synced note
 * was device-only, and the flag outlived the sign-out that emptied the notes.
 */
import { forwardRef } from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ itemId: 'two-sum', pushNotes: vi.fn() }));

vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  pullNotes: vi.fn(async () => ({ ok: false })),
  pushNotes: h.pushNotes,
  deleteNote: vi.fn(async () => ({ ok: true })),
}));

vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasStatic: () => ({ item: { id: h.itemId, title: h.itemId } }),
  useCanvasCollabOptional: () => null,
  useSubDocSyncContext: () => null,
  Hint: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  TextArea: forwardRef<
    HTMLTextAreaElement,
    { value: string; onChange: (e: { target: { value: string } }) => void }
  >(function MockTextArea({ value, onChange }, ref) {
    return <textarea ref={ref} aria-label="Notes" value={value} onChange={(e) => onChange(e)} />;
  }),
}));

vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/collaboration/collab/canvasCollabContext')>()),
  useCanvasCollabOptional: () => null,
}));

vi.mock('@/surfaces/collaboration/collab/sync/SubDocSyncProvider', () => ({
  useSubDocSyncContext: () => null,
}));

vi.mock('@/shell/studioPrimitives', () => ({
  StudioBadge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

import { notesSyncForTests, setItemNote } from '@/store/persistence/notes';
import { setSyncActive } from '@/store/persistence/sync/syncSession';
import { NotesPanelBody } from './NotesPanelBody';

const STAYS = 'This note stays on this device';

function footerFor(itemId: string): string {
  h.itemId = itemId;
  const { container, unmount } = render(<NotesPanelBody />);
  const footer = container.querySelector('.notes-panel__footer')?.textContent ?? '';
  unmount();
  return footer;
}

async function pushed() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2500);
  });
}

describe('notes "stays on this device" footer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    localStorage.clear();
    notesSyncForTests.reset();
    h.pushNotes.mockReset();
    h.pushNotes.mockResolvedValue({ ok: true, retryable: false, status: 200, code: 'synced' });
    setSyncActive(true);
  });

  afterEach(() => {
    setSyncActive(false);
    vi.useRealTimers();
  });

  it('names only the note that is over the cap, not its small neighbours', async () => {
    setItemNote('huge', 'x'.repeat(60_000));
    setItemNote('two-sum', 'keep me');
    await pushed();

    const sent = h.pushNotes.mock.calls.flatMap(([chunk]) =>
      (chunk as { itemId: string }[]).map((row) => row.itemId),
    );
    expect(sent).toEqual(['two-sum']);
    expect(footerFor('two-sum')).not.toContain(STAYS);
    expect(footerFor('two-sum')).toContain('Markdown-ish');
    expect(footerFor('huge')).toContain(STAYS);
  });

  it('stops saying so once the note fits under the cap again', async () => {
    setItemNote('huge', 'x'.repeat(60_000));
    await pushed();
    expect(footerFor('huge')).toContain(STAYS);

    setItemNote('huge', 'trimmed down');
    await pushed();

    expect(footerFor('huge')).not.toContain(STAYS);
  });

  it('forgets which notes stayed behind when the account signs out', async () => {
    setItemNote('huge', 'x'.repeat(60_000));
    await pushed();
    expect(footerFor('huge')).toContain(STAYS);

    notesSyncForTests.reset();

    expect(footerFor('huge')).not.toContain(STAYS);
  });
});
