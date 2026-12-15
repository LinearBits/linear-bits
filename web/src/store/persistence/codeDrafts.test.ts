/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { setSyncActive } from '@/store/persistence/sync/syncSession';
import type { CodeDraftRow } from '@/platform';
import {
  chunkCodeDraftRows,
  codeDraftRowsToData,
  codeDraftsSnapshot,
  codeDraftsSyncForTests,
  codeDraftsToRows,
  mergeCodeDrafts,
  recordCodeDraft,
  resetCodeDraftsForTests,
  type CodeDraftsData,
} from './codeDrafts';
import { clearPersistedDraft, loadPersistedDraft, savePersistedDraft } from './draftPersistence';
import {
  abandonPersistedDraftWrites,
  flushPersistedDraftWritesForTests,
} from './persistedDraftWriteQueue';

const { pullDraftsMock, pushDraftsMock } = vi.hoisted(() => ({
  pullDraftsMock: vi.fn(),
  pushDraftsMock: vi.fn(),
}));

vi.mock('@/platform', () => ({
  pullDrafts: pullDraftsMock,
  pushDrafts: pushDraftsMock,
}));

const NOW = new Date('2026-08-03T12:00:00.000Z');
const DRAFT_KEY = STORAGE_KEYS.DRAFT('two-sum', 0);

function entry(code: string, updatedAt: number): { code: string; updatedAt: number } {
  return { code, updatedAt };
}

function data(drafts: CodeDraftsData['drafts']): CodeDraftsData {
  return { drafts };
}

function row(overrides: Partial<CodeDraftRow>): CodeDraftRow {
  return {
    itemId: 'two-sum',
    language: '0',
    code: 'code',
    updatedAt: NOW.toISOString(),
    ...overrides,
  };
}

describe('codeDrafts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    setSyncActive(false);
    localStorage.clear();
    abandonPersistedDraftWrites();
    resetCodeDraftsForTests();
    pullDraftsMock.mockReset();
    pushDraftsMock.mockReset();
    pushDraftsMock.mockResolvedValue({ ok: true, retryable: false, status: 200, code: 'synced' });
  });

  afterEach(() => {
    setSyncActive(false);
    abandonPersistedDraftWrites();
    localStorage.clear();
    vi.useRealTimers();
  });

  it('flushes the coalesced blob when the tab is hidden', () => {
    recordCodeDraft(DRAFT_KEY, 'written-on-hide');
    // Coalesced: nothing reaches the blob until the timer or a page event.
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_DRAFTS) ?? '').not.toContain(
      'written-on-hide',
    );

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    try {
      document.dispatchEvent(new Event('visibilitychange'));
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_DRAFTS)).toContain('written-on-hide');
  });

  describe('mergeCodeDrafts', () => {
    it('is last-write-wins per (itemId, language) with ties going to remote', () => {
      const merged = mergeCodeDrafts(
        data({
          'two-sum': { '0': entry('local newer', 30), '1': entry('local older', 10) },
          tie: { go: entry('local tie', 50) },
        }),
        data({
          'two-sum': { '0': entry('remote older', 20), '1': entry('remote newer', 40) },
          tie: { go: entry('remote tie', 50) },
        }),
      );
      expect(merged).toEqual(
        data({
          'two-sum': { '0': entry('local newer', 30), '1': entry('remote newer', 40) },
          tie: { go: entry('remote tie', 50) },
        }),
      );
    });

    it('keeps a newer empty row over older remote code (cleared draft stays cleared)', () => {
      const merged = mergeCodeDrafts(
        data({ 'two-sum': { '0': entry('', 50) } }),
        data({ 'two-sum': { '0': entry('remote older', 40) } }),
      );
      expect(merged).toEqual(data({ 'two-sum': { '0': entry('', 50) } }));
    });

    it('lets a newer remote edit resurrect a draft over an older empty row', () => {
      const merged = mergeCodeDrafts(
        data({ 'two-sum': { '0': entry('', 40) } }),
        data({ 'two-sum': { '0': entry('remote newer', 50) } }),
      );
      expect(merged).toEqual(data({ 'two-sum': { '0': entry('remote newer', 50) } }));
    });

    it('unions disjoint items and disjoint languages of one item', () => {
      const merged = mergeCodeDrafts(
        data({ 'local-only': { '0': entry('l', 1) }, shared: { '0': entry('s0', 2) } }),
        data({ 'remote-only': { '0': entry('r', 3) }, shared: { '1': entry('s1', 4) } }),
      );
      expect(merged).toEqual(
        data({
          'local-only': { '0': entry('l', 1) },
          shared: { '0': entry('s0', 2), '1': entry('s1', 4) },
          'remote-only': { '0': entry('r', 3) },
        }),
      );
    });

    it('prunes empty rows beyond the newest 256 but never prunes code rows', () => {
      const local: CodeDraftsData['drafts'] = {};
      for (let i = 0; i < 300; i += 1) local[`cleared-${i}`] = { '0': entry('', i + 1) };
      local['kept-code'] = { '0': entry('old but real', 0) };
      const merged = mergeCodeDrafts(data(local), data({}));
      const empties = Object.values(merged.drafts)
        .flatMap((langs) => Object.values(langs))
        .filter((e) => e.code === '');
      expect(empties).toHaveLength(256);
      expect(merged.drafts['kept-code']).toEqual({ '0': entry('old but real', 0) });
      expect(merged.drafts['cleared-0']).toBeUndefined(); // oldest empties fall off
      expect(merged.drafts['cleared-299']).toBeDefined();
    });
  });

  describe('push payload', () => {
    it('converts entries to server rows with ISO timestamps, keeping empty rows', () => {
      const rows = codeDraftsToRows(
        data({
          'two-sum': { '0': entry('func main() {}', NOW.getTime()) },
          cleared: { go: entry('', NOW.getTime()) },
        }),
      );
      expect(rows).toEqual([
        { itemId: 'two-sum', language: '0', code: 'func main() {}', updatedAt: NOW.toISOString() },
        { itemId: 'cleared', language: 'go', code: '', updatedAt: NOW.toISOString() },
      ]);
    });

    it('clamps a future-dated draft stamp to now so one fast-clock row cannot 400 the PUT', () => {
      const rows = codeDraftsToRows(
        data({ 'two-sum': { '0': entry('ahead', NOW.getTime() + 20 * 60_000) } }),
      );
      expect(rows).toEqual([
        { itemId: 'two-sum', language: '0', code: 'ahead', updatedAt: NOW.toISOString() },
      ]);
    });

    it('skips oversized drafts with a one-time warning instead of failing the whole PUT', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const big = 'x'.repeat(70_000);
      const drafts = data({
        huge: { '0': entry(big, 10) },
        'two-sum': { '0': entry('small', 20) },
      });
      expect(codeDraftsToRows(drafts)).toEqual([
        { itemId: 'two-sum', language: '0', code: 'small', updatedAt: new Date(20).toISOString() },
      ]);
      codeDraftsToRows(drafts); // second conversion must not warn again
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]![0]).toContain('64 KiB');
      warn.mockRestore();
    });

    it('keeps an oversized draft on this device without pinning the unpushed marker or retry loop', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      pushDraftsMock.mockResolvedValue({ ok: true, retryable: false, status: 200, code: 'synced' });
      setSyncActive(true);
      savePersistedDraft(STORAGE_KEYS.DRAFT('huge', 0), 'x'.repeat(70_000));
      savePersistedDraft(DRAFT_KEY, 'small');
      savePersistedDraft(STORAGE_KEYS.DRAFT('deleted-elsewhere', 0), 'gone on server');

      await vi.advanceTimersByTimeAsync(2100);

      // The drafts that fit were sent once — no retry storm — and the unpushed marker is clear.
      expect(pushDraftsMock).toHaveBeenCalledTimes(1);
      const [sentChunk] = pushDraftsMock.mock.calls[0]!;
      expect((sentChunk as CodeDraftRow[]).map((r) => r.itemId).sort()).toEqual([
        'deleted-elsewhere',
        'two-sum',
      ]);
      expect(localStorage.getItem(`${STORAGE_KEYS.LEARNER_DRAFTS}:unpushed`)).toBeNull();

      // A later replace-hydrate drops server-deleted drafts while preserving the device-only huge draft.
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [row({ itemId: 'two-sum', language: '0', code: 'small' })],
      });
      await expect(codeDraftsSyncForTests.hydrateReplace()).resolves.toBe(true);

      const after = codeDraftsSnapshot().drafts;
      expect(after['huge']?.['0']?.code).toHaveLength(70_000);
      expect(after['two-sum']?.['0']?.code).toBe('small');
      expect(after['deleted-elsewhere']).toBeUndefined();
      warn.mockRestore();
    });

    /**
     * The pad transport rejects any body over 2 MiB and `syncFailure` treats 413
     * as non-retryable, so the single-PUT version did not sync a large corpus
     * slowly — it lost it, permanently, on every device that had one.
     */
    describe('the 2 MiB request ceiling', () => {
      /** ~48 KiB of code per row: 40 rows is comfortably over the body budget. */
      const bulky = (count: number): CodeDraftsData => {
        const drafts: CodeDraftsData['drafts'] = {};
        for (let i = 0; i < count; i += 1) {
          drafts[`item-${String(i).padStart(3, '0')}`] = { '0': entry('x'.repeat(48_000), i + 1) };
        }
        return data(drafts);
      };

      it('splits a corpus no single body could carry into per-request batches', () => {
        const chunks = chunkCodeDraftRows(codeDraftsToRows(bulky(80)));
        expect(chunks.length).toBeGreaterThan(1);
        for (const chunk of chunks) {
          expect(JSON.stringify({ drafts: chunk }).length).toBeLessThan(2 << 20);
        }
        // Nothing is silently dropped while the request budget still has room.
        expect(chunks.flat()).toHaveLength(80);
      });

      it('keeps a corpus that fits in a single request as one body', () => {
        expect(chunkCodeDraftRows(codeDraftsToRows(bulky(4)))).toHaveLength(1);
      });

      it('orders rows newest-first so a bounded push carries the freshest work', () => {
        const rows = codeDraftsToRows(bulky(5));
        expect(rows.map((r) => r.itemId)).toEqual([
          'item-004',
          'item-003',
          'item-002',
          'item-001',
          'item-000',
        ]);
      });

      /** A guest's corpus, recorded the way the studio records it. */
      const seedGuestCorpus = (count: number): void => {
        for (let i = 0; i < count; i += 1) {
          recordCodeDraft(STORAGE_KEYS.DRAFT(`item-${i}`, '0'), 'x'.repeat(48_000));
        }
      };

      it('converge-pushes every batch, so hydrate migrates the whole corpus', async () => {
        seedGuestCorpus(80);
        setSyncActive(true);
        pullDraftsMock.mockResolvedValue({ ok: true, status: 200, data: [] });

        await codeDraftsSyncForTests.hydrate();
        expect(pushDraftsMock.mock.calls.length).toBeGreaterThan(1);
        const pushed = pushDraftsMock.mock.calls.flatMap((call) => call[0] as CodeDraftRow[]);
        expect(pushed).toHaveLength(80);
      });

      it('stops at the first rejected batch instead of reporting a partial success', async () => {
        seedGuestCorpus(80);
        setSyncActive(true);
        pushDraftsMock
          .mockResolvedValueOnce({ ok: true, retryable: false, status: 200, code: 'synced' })
          .mockResolvedValueOnce({ ok: false, retryable: true, status: 503, code: 'server_error' });
        pullDraftsMock.mockResolvedValue({ ok: true, status: 200, data: [] });

        // A failed converge push must fail the hydrate, or the migration is
        // marked complete and the unsent drafts are replaced away next load.
        await expect(codeDraftsSyncForTests.hydrate()).resolves.toBe(false);
        expect(pushDraftsMock).toHaveBeenCalledTimes(2);
      });
    });

    it('debounce-pushes a studio draft save when sync is active', async () => {
      setSyncActive(true);
      savePersistedDraft(DRAFT_KEY, 'func twoSum() {}');
      expect(pushDraftsMock).not.toHaveBeenCalled(); // debounced, not immediate
      await vi.advanceTimersByTimeAsync(2100);
      expect(pushDraftsMock).toHaveBeenCalledTimes(1);
      expect(pushDraftsMock.mock.calls[0]![0]).toEqual([
        {
          itemId: 'two-sum',
          language: '0',
          code: 'func twoSum() {}',
          updatedAt: NOW.toISOString(),
        },
      ]);
    });

    it('clearing pushes an empty row through the normal debounced channel', async () => {
      setSyncActive(true);
      savePersistedDraft(DRAFT_KEY, 'attempt');
      clearPersistedDraft(DRAFT_KEY);
      expect(codeDraftsSnapshot()).toEqual(data({ 'two-sum': { '0': entry('', NOW.getTime()) } }));
      await vi.advanceTimersByTimeAsync(2100);
      const lastPayload = pushDraftsMock.mock.calls.at(-1)![0];
      expect(lastPayload).toEqual([
        { itemId: 'two-sum', language: '0', code: '', updatedAt: NOW.toISOString() },
      ]);
    });

    it('clear-then-retype inside the debounce window pushes only the final code (no race)', async () => {
      setSyncActive(true);
      savePersistedDraft(DRAFT_KEY, 'attempt');
      clearPersistedDraft(DRAFT_KEY);
      vi.setSystemTime(new Date(NOW.getTime() + 1000));
      savePersistedDraft(DRAFT_KEY, 'second attempt');
      await vi.advanceTimersByTimeAsync(2100);
      expect(pushDraftsMock).toHaveBeenCalledTimes(1);
      expect(pushDraftsMock.mock.calls[0]![0]).toEqual([
        {
          itemId: 'two-sum',
          language: '0',
          code: 'second attempt',
          updatedAt: new Date(NOW.getTime() + 1000).toISOString(),
        },
      ]);
    });

    it('pushes only the drafts that changed since the server last stored them', async () => {
      setSyncActive(true);
      savePersistedDraft(STORAGE_KEYS.DRAFT('first', 0), 'one');
      savePersistedDraft(STORAGE_KEYS.DRAFT('second', 0), 'two');
      await vi.advanceTimersByTimeAsync(2100);
      expect(pushDraftsMock).toHaveBeenCalledTimes(1);
      expect((pushDraftsMock.mock.calls[0]![0] as CodeDraftRow[]).map((r) => r.itemId)).toEqual(
        expect.arrayContaining(['first', 'second']),
      );

      savePersistedDraft(STORAGE_KEYS.DRAFT('second', 0), 'two, edited');
      await vi.advanceTimersByTimeAsync(2100);

      expect(pushDraftsMock).toHaveBeenCalledTimes(2);
      expect(pushDraftsMock.mock.calls[1]![0]).toEqual([
        expect.objectContaining({ itemId: 'second', code: 'two, edited' }),
      ]);
    });

    it('re-sends a row the server refused as locked', async () => {
      setSyncActive(true);
      pushDraftsMock.mockResolvedValueOnce({
        ok: true,
        retryable: false,
        status: 200,
        code: 'synced',
        value: { drafts: [], rejected: [{ itemId: 'pro-only', variant: '0', reason: 'locked' }] },
      });
      savePersistedDraft(STORAGE_KEYS.DRAFT('pro-only', 0), 'locked attempt');
      await vi.advanceTimersByTimeAsync(2100);

      savePersistedDraft(STORAGE_KEYS.DRAFT('free', 0), 'free attempt');
      await vi.advanceTimersByTimeAsync(2100);

      expect((pushDraftsMock.mock.calls[1]![0] as CodeDraftRow[]).map((r) => r.itemId)).toEqual(
        expect.arrayContaining(['pro-only', 'free']),
      );
    });

    it('repeated clears do not re-dirty the push queue', async () => {
      setSyncActive(true);
      savePersistedDraft(DRAFT_KEY, 'attempt');
      clearPersistedDraft(DRAFT_KEY);
      await vi.advanceTimersByTimeAsync(2100);
      const pushesAfterClear = pushDraftsMock.mock.calls.length;
      clearPersistedDraft(DRAFT_KEY);
      await vi.advanceTimersByTimeAsync(2100);
      expect(pushDraftsMock.mock.calls.length).toBe(pushesAfterClear);
    });
  });

  describe('pull-apply', () => {
    it('hydrateReplace applies server drafts to the blob and the per-item localStorage keys', async () => {
      setSyncActive(true);
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [row({ code: 'remote code', updatedAt: '2026-08-01T00:00:00.000Z' })],
      });
      expect(await codeDraftsSyncForTests.hydrateReplace()).toBe(true);
      expect(codeDraftsSnapshot()).toEqual(
        data({ 'two-sum': { '0': entry('remote code', Date.parse('2026-08-01T00:00:00.000Z')) } }),
      );
      // The studio read path (per-item key) sees the pulled draft.
      expect(loadPersistedDraft(DRAFT_KEY, { itemSwitch: true })).toBe('remote code');
    });

    it('restores recall code and its invalidation record for the exact language:method', async () => {
      const state = JSON.stringify({
        version: 1,
        attemptId: 'attempt-from-device-a',
        eligible: false,
        invalidatedBy: 'reference',
      });
      setSyncActive(true);
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [
          row({ language: 'run-recall:go:brute-force', code: 'remote learner code' }),
          row({ language: 'run-recall-attempt:go:brute-force', code: state }),
        ],
      });

      expect(await codeDraftsSyncForTests.hydrateReplace()).toBe(true);
      expect(localStorage.getItem(STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go:brute-force'))).toBe(
        JSON.stringify('remote learner code'),
      );
      expect(
        localStorage.getItem(STORAGE_KEYS.RUN_RECALL_ATTEMPT('two-sum', 'go:brute-force')),
      ).toBe(state);
      expect(codeDraftsSnapshot().drafts['two-sum:go']).toBeUndefined();
    });

    it('hydrateReplace applies a server empty row: draft stays cleared on this device', async () => {
      // A clear synced in a previous session must not resurrect at the next
      // account load — the pulled empty row hides the draft and removes the key.
      localStorage.setItem(DRAFT_KEY, 'stale local attempt');
      setSyncActive(true);
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [row({ code: '' })],
      });
      expect(await codeDraftsSyncForTests.hydrateReplace()).toBe(true);
      expect(codeDraftsSnapshot()).toEqual(data({ 'two-sum': { '0': entry('', NOW.getTime()) } }));
      expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
      expect(loadPersistedDraft(DRAFT_KEY, { itemSwitch: true })).toBe('');
    });

    it('keeps the explicit blank encoding when a Run Studio clear is pulled', async () => {
      const key = STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go');
      localStorage.setItem(key, JSON.stringify('stale local attempt'));
      setSyncActive(true);
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [row({ language: 'run-recall:go', code: '' })],
      });
      expect(await codeDraftsSyncForTests.hydrateReplace()).toBe(true);
      expect(localStorage.getItem(key)).toBe('""');
    });

    it('hydrateReplace drops synced per-item keys the account does not have', async () => {
      // A previous learner's Run Studio code, left in its per-item key: the
      // editor reads that key, so a replace that only writes this account's
      // rows showed it — and the first edit synced it into this account.
      const foreignRunKey = STORAGE_KEYS.RUN_DRAFT('three-sum', 'go');
      const lessonKey = STORAGE_KEYS.RUN_DRAFT('three-sum', 'lesson-1');
      localStorage.setItem(foreignRunKey, JSON.stringify('previous learner code'));
      localStorage.setItem(lessonKey, JSON.stringify('device-local scratch'));
      setSyncActive(true);
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [row({ code: 'remote code' })],
      });

      expect(await codeDraftsSyncForTests.hydrateReplace()).toBe(true);

      expect(localStorage.getItem(foreignRunKey)).toBeNull();
      expect(localStorage.getItem(DRAFT_KEY)).toBe('remote code');
      // Lesson scratch buffers never sync, so a pull says nothing about them.
      expect(localStorage.getItem(lessonKey)).toBe(JSON.stringify('device-local scratch'));
    });

    it('hydrateReplace writes no per-item key when sign-out lands mid-pull', async () => {
      setSyncActive(true);
      let release: (v: unknown) => void = () => {};
      pullDraftsMock.mockReturnValue(new Promise((resolve) => (release = resolve)));
      const pending = codeDraftsSyncForTests.hydrateReplace();
      codeDraftsSyncForTests.reset();
      setSyncActive(false);
      release({ ok: true, status: 200, data: [row({ code: 'previous account code' })] });
      expect(await pending).toBe(false);
      expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    });

    it('hydrateReplace cancels a queued local write so a late flush cannot clobber the pulled draft', async () => {
      savePersistedDraft(DRAFT_KEY, 'stale local'); // coalesced — still in the queue
      setSyncActive(true);
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [row({ code: 'remote code' })],
      });
      expect(await codeDraftsSyncForTests.hydrateReplace()).toBe(true);
      // The debounce fires after the pull landed; the stale keystroke buffer
      // must not overwrite the fresher server draft.
      flushPersistedDraftWritesForTests();
      expect(localStorage.getItem(DRAFT_KEY)).toBe('remote code');
      expect(loadPersistedDraft(DRAFT_KEY, { itemSwitch: true })).toBe('remote code');
    });

    it('hydrate merges LWW and converge-pushes local-newer drafts (guest first sync)', async () => {
      savePersistedDraft(DRAFT_KEY, 'local newer'); // offline write at NOW
      setSyncActive(true);
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [
          row({ code: 'remote older', updatedAt: '2026-08-01T00:00:00.000Z' }),
          row({ itemId: 'other-item', language: 'go', code: 'remote only' }),
        ],
      });
      await codeDraftsSyncForTests.hydrate();
      expect(codeDraftsSnapshot().drafts['two-sum']!['0']!.code).toBe('local newer');
      // Remote-only drafts land on the legacy per-item key for the studio to read.
      expect(localStorage.getItem(STORAGE_KEYS.DRAFT('other-item', 'go'))).toBe('remote only');
      // Exactly one converge push carrying only the local-newer draft: the server
      // already holds the remote-only row it just returned.
      expect(pushDraftsMock).toHaveBeenCalledTimes(1);
      expect(pushDraftsMock.mock.calls[0]![0]).toEqual([
        expect.objectContaining({ itemId: 'two-sum', language: '0', code: 'local newer' }),
      ]);
    });

    it('offline clear syncs later: hydrate keeps the newer empty row and converge-pushes it', async () => {
      savePersistedDraft(DRAFT_KEY, 'attempt'); // signed out
      clearPersistedDraft(DRAFT_KEY); // still signed out — empty row at NOW
      setSyncActive(true);
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [row({ code: 'stale remote', updatedAt: '2026-08-01T00:00:00.000Z' })],
      });
      await codeDraftsSyncForTests.hydrate();
      expect(codeDraftsSnapshot()).toEqual(data({ 'two-sum': { '0': entry('', NOW.getTime()) } }));
      // The pulled stale row must not reappear in the studio read path…
      expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
      expect(loadPersistedDraft(DRAFT_KEY, { itemSwitch: true })).toBe('');
      // …and the converge push carries the emptiness up so the server clear is durable.
      expect(pushDraftsMock.mock.calls.at(-1)![0]).toEqual([
        { itemId: 'two-sum', language: '0', code: '', updatedAt: NOW.toISOString() },
      ]);
    });

    it('hydrate resurrects the draft when the remote edit is newer than the clear', async () => {
      setSyncActive(true);
      savePersistedDraft(DRAFT_KEY, 'attempt');
      clearPersistedDraft(DRAFT_KEY); // empty row at NOW
      const newer = new Date(NOW.getTime() + 5000).toISOString();
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [row({ code: 'newer remote edit', updatedAt: newer })],
      });
      await codeDraftsSyncForTests.hydrate();
      expect(codeDraftsSnapshot()).toEqual(
        data({ 'two-sum': { '0': entry('newer remote edit', NOW.getTime() + 5000) } }),
      );
      expect(loadPersistedDraft(DRAFT_KEY, { itemSwitch: true })).toBe('newer remote edit');
    });

    it('notifies same-document readers instead of writing under an open editor', async () => {
      // The browser fires `storage` only in OTHER documents, so an open editor
      // never saw the pulled draft and its next keystroke clobbered the newer
      // remote code. The studio listens for this event to adopt the value.
      const seen: Array<{ key: string | null; newValue: string | null }> = [];
      const onStorage = (event: StorageEvent): void => {
        if (event.key !== DRAFT_KEY) return;
        seen.push({ key: event.key, newValue: event.newValue });
      };
      window.addEventListener('storage', onStorage);
      setSyncActive(true);
      pullDraftsMock.mockResolvedValue({
        ok: true,
        status: 200,
        data: [row({ code: 'remote code' })],
      });

      await codeDraftsSyncForTests.hydrateReplace();
      window.removeEventListener('storage', onStorage);

      expect(seen).toEqual([{ key: DRAFT_KEY, newValue: 'remote code' }]);
    });

    it('announces a cleared draft key so an open editor drops the stale buffer', async () => {
      localStorage.setItem(DRAFT_KEY, 'stale local attempt');
      const seen: Array<string | null> = [];
      const onStorage = (event: StorageEvent): void => {
        if (event.key === DRAFT_KEY) seen.push(event.newValue);
      };
      window.addEventListener('storage', onStorage);
      setSyncActive(true);
      pullDraftsMock.mockResolvedValue({ ok: true, status: 200, data: [row({ code: '' })] });

      await codeDraftsSyncForTests.hydrateReplace();
      window.removeEventListener('storage', onStorage);

      expect(seen).toEqual([null]);
    });

    it('parses server rows into the blob shape, keeping empty rows as cleared markers', () => {
      expect(
        codeDraftRowsToData([
          row({}),
          row({ itemId: '', code: 'dropped' }),
          row({ language: '', code: 'dropped' }),
          row({ itemId: 'cleared', code: '' }),
        ]),
      ).toEqual(
        data({
          'two-sum': { '0': entry('code', NOW.getTime()) },
          cleared: { '0': entry('', NOW.getTime()) },
        }),
      );
    });

    it('files a legacy duplicate id under its curated twin, newest draft winning', () => {
      const older = new Date(NOW.getTime() - 60_000).toISOString();
      expect(
        codeDraftRowsToData([
          row({ itemId: 'minimum-window-substring-core', code: 'old', updatedAt: older }),
          row({ itemId: 'prep-sliding-window-minimum-window-substring', code: 'new' }),
        ]),
      ).toEqual(data({ 'minimum-window-substring-core': { '0': entry('new', NOW.getTime()) } }));
    });
  });

  describe('reset (sign-out)', () => {
    it('removes the per-item draft keys so the next account cannot read them', () => {
      savePersistedDraft(DRAFT_KEY, 'previous account attempt');
      savePersistedDraft(STORAGE_KEYS.DRAFT('other-item', 'go'), 'another attempt');
      codeDraftsSyncForTests.reset();
      expect(codeDraftsSnapshot()).toEqual(data({}));
      expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
      expect(localStorage.getItem(STORAGE_KEYS.DRAFT('other-item', 'go'))).toBeNull();
    });
  });

  describe('offline', () => {
    it('never pushes while signed out; localStorage stays the source of truth', async () => {
      savePersistedDraft(DRAFT_KEY, 'guest attempt');
      await vi.advanceTimersByTimeAsync(10_000);
      expect(pushDraftsMock).not.toHaveBeenCalled();
      expect(pullDraftsMock).not.toHaveBeenCalled();
      expect(localStorage.getItem(DRAFT_KEY)).toBe('guest attempt');
      expect(codeDraftsSnapshot()).toEqual(
        data({ 'two-sum': { '0': entry('guest attempt', NOW.getTime()) } }),
      );
    });

    it('coalesces the consolidated blob write across a burst of keystrokes', async () => {
      savePersistedDraft(DRAFT_KEY, 'seed'); // past the first blob write
      await vi.advanceTimersByTimeAsync(600);

      const blobWrites: string[] = [];
      const real = localStorage.setItem.bind(localStorage);
      const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
        if (key === STORAGE_KEYS.LEARNER_DRAFTS) blobWrites.push(value);
        real(key, value);
      });

      for (let i = 1; i <= 12; i += 1) savePersistedDraft(DRAFT_KEY, 'x'.repeat(i));
      // Re-serializing the whole drafts blob per character is the cost being fixed.
      expect(blobWrites).toHaveLength(0);
      // …and the in-memory store still answers with the latest draft meanwhile.
      expect(codeDraftsSnapshot().drafts['two-sum']!['0']!.code).toBe('x'.repeat(12));

      await vi.advanceTimersByTimeAsync(600);
      expect(blobWrites).toHaveLength(1);
      expect(JSON.parse(blobWrites[0]!).drafts['two-sum']['0'].code).toBe('x'.repeat(12));
      setItem.mockRestore();
    });

    it('does not re-read its own flushed blob on the next keystroke', async () => {
      recordCodeDraft(STORAGE_KEYS.DRAFT('other', 0), 'kept');
      await vi.advanceTimersByTimeAsync(600);
      recordCodeDraft(DRAFT_KEY, 'a');
      const other = codeDraftsSnapshot().drafts['other'];

      await vi.advanceTimersByTimeAsync(600);
      recordCodeDraft(DRAFT_KEY, 'ab');

      // A re-parse of the blob would swap in a fresh object for every draft.
      expect(codeDraftsSnapshot().drafts['other']).toBe(other);
      expect(codeDraftsSnapshot().drafts['two-sum']!['0']!.code).toBe('ab');
    });

    it('ignores keys outside the studio draft space', () => {
      savePersistedDraft(STORAGE_KEYS.RUN_DRAFT('two-sum', 'go'), 'run draft');
      expect(codeDraftsSnapshot()).toEqual(data({}));
    });
  });
});
