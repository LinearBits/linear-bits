import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformSyncRequest = vi.hoisted(() => vi.fn());
vi.mock('./platformClient', () => ({ platformSyncRequest }));

import { deleteNote, pushNotes } from './learningApi';

const note = {
  itemId: 'open-item',
  kind: 'note' as const,
  body: 'saved',
  updatedAt: '2026-10-06T10:00:00.000Z',
};

describe('note server acknowledgement', () => {
  beforeEach(() => platformSyncRequest.mockReset());

  it('keeps a short acknowledgement retryable so a withheld note is not treated as saved', async () => {
    platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { notes: [note] },
    });

    const result = await pushNotes([note, { ...note, itemId: 'locked-item' }]);
    expect(result).toEqual({
      ok: false,
      retryable: true,
      status: 200,
      code: 'locked_rows_pending',
    });
  });

  // BE-LEARN-001: a row the server skipped because a newer delete covers it is
  // answered, not withheld; the store drops its copy from the ack.
  it('accepts rows the server answered with a delete record', async () => {
    const deletedAt = '2026-10-06T11:00:00.000Z';
    platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: {
        notes: [note],
        tombstones: [{ itemId: 'deleted-item', kind: 'note', deletedAt }],
      },
    });

    const result = await pushNotes([note, { ...note, itemId: 'deleted-item' }]);
    expect(result).toMatchObject({ ok: true });
    expect((result as { value: unknown }).value).toEqual([
      note,
      { itemId: 'deleted-item', kind: 'note', body: '', updatedAt: deletedAt, deletedAt },
    ]);
  });

  it.each([
    undefined,
    {},
    { notes: [{ ...note, itemId: 'foreign-item' }] },
    { notes: [{ ...note, kind: 'other' }] },
    { notes: [{ ...note, updatedAt: 'invalid' }] },
  ])('rejects malformed or foreign acknowledgements: %j', async (value) => {
    platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value,
    });

    await expect(pushNotes([note])).resolves.toMatchObject({ ok: false, status: 502 });
  });
});

describe('note delete stamp', () => {
  beforeEach(() => platformSyncRequest.mockReset());

  it('sends the time the learner deleted the note', async () => {
    platformSyncRequest.mockResolvedValue({ ok: true, retryable: false, status: 200, code: '' });
    await deleteNote('two-sum', 'note', '2026-11-01T10:00:00.000Z');
    const url = new URL(String(platformSyncRequest.mock.calls[0]?.[0]), 'https://x');
    expect(url.searchParams.get('at')).toBe('2026-11-01T10:00:00.000Z');
  });
});
