import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SYNC_OK, syncFailure } from '@/lib/network/syncResult';
import { createSyncStore } from '@/store/createSyncStore';
import { setLearningEventQueueScope } from '@/store/persistence/learningEventQueue';
import { setLocalLearningWriter } from '@/store/persistence/localLearningOwner';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createServerSync } from './syncEngine';
import { setSyncActive } from './syncSession';

interface Box {
  n: number;
}

/** A set-shaped store (bookmarks / reads): only this shape exposes a resurrecting merge. */
interface Bag {
  items: string[];
}

const unionMerge = (l: Bag, r: Bag): Bag => ({ items: [...new Set([...l.items, ...r.items])] });

/** Every persisted unpushed-marker key for a store, whatever shape it takes. */
function markerKeys(key: string): string[] {
  const prefix = `${key}:unpushed`;
  const found: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const k = localStorage.key(i);
    if (k?.startsWith(prefix)) found.push(k);
  }
  return found;
}

/** Cold-load a store from the one shared localStorage slot, as a new tab would. */
const readSlot = (key: string) => (): Bag => {
  const raw = localStorage.getItem(key);
  return raw ? (JSON.parse(raw) as Bag) : { items: [] };
};

interface BagOpts {
  load?: () => Bag;
  /** 'hang': the push never resolves (the tab died mid-flight). 'fail': 503. */
  push?: 'hang' | 'fail';
}

function setupBag(key: string, remote: Bag | null, opts: BagOpts = {}) {
  const pushes: Bag[] = [];
  const engine = createServerSync<Bag>({
    key,
    empty: { items: [] },
    pull: async () => remote,
    push: async (v) => {
      pushes.push({ ...v });
      if (opts.push === 'hang') await new Promise<void>(() => {});
      if (opts.push === 'fail') return syncFailure(503, 'unavailable');
      return SYNC_OK;
    },
    merge: unionMerge,
    debounceMs: 5,
  });
  const store = createSyncStore<Bag>(key, opts.load ?? (() => ({ items: [] })), engine.save);
  engine.attach(store);
  return { engine, store, pushes };
}

function setup(remote: Box | null) {
  const pushes: Box[] = [];
  let pulls = 0;
  const engine = createServerSync<Box>({
    key: 'linear-pad:test-sync',
    empty: { n: 0 },
    pull: async () => {
      pulls++;
      return remote;
    },
    push: async (v) => {
      pushes.push({ ...v });
      return SYNC_OK;
    },
    merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
    debounceMs: 5,
  });
  const store = createSyncStore<Box>('linear-pad:test-sync', () => ({ n: 0 }), engine.save);
  engine.attach(store);
  return { engine, store, pushes, pulls: () => pulls };
}

beforeEach(() => {
  localStorage.clear();
  setSyncActive(false);
  setLearningEventQueueScope(null); // 'guest'
});
afterEach(() => {
  setSyncActive(false);
  setLearningEventQueueScope(null);
  vi.useRealTimers();
});

describe('createServerSync', () => {
  it('writes localStorage but does not push while sync is inactive', () => {
    const { store, pushes } = setup(null);
    store.set({ n: 7 });
    expect(pushes).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem('linear-pad:test-sync') ?? '{}').n).toBe(7);
  });

  it('flush drains a pending push when active', () => {
    const { engine, store, pushes } = setup(null);
    setSyncActive(true);
    store.set({ n: 3 });
    engine.flush();
    expect(pushes).toEqual([{ n: 3 }]);
  });

  it('flushAndWait does not settle until the pending push does', async () => {
    let releasePush!: () => void;
    const pushGate = new Promise<void>((resolve) => {
      releasePush = resolve;
    });
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-awaited-flush',
      empty: { n: 0 },
      pull: async () => null,
      push: async () => {
        await pushGate;
        return SYNC_OK;
      },
      merge: (local, remote) => ({ n: Math.max(local.n, remote.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-awaited-flush',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);
    store.set({ n: 7 });

    let settled = false;
    const flushing = engine.flushAndWait().then((ok) => {
      settled = true;
      return ok;
    });
    await Promise.resolve();
    expect(settled).toBe(false);

    releasePush();
    await expect(flushing).resolves.toBe(true);
    expect(settled).toBe(true);
  });

  it('flushAndWait reports a rejected push', async () => {
    const { engine, store } = setupBag('linear-pad:test-awaited-flush-failure', null, {
      push: 'fail',
    });
    setSyncActive(true);
    store.set({ items: ['private-work'] });

    await expect(engine.flushAndWait()).resolves.toBe(false);
  });

  it('flushAndWait pushes dirty work after the last sync consumer deactivates', async () => {
    const { engine, store, pushes } = setup(null);
    setSyncActive(true);
    store.set({ n: 9 });
    setSyncActive(false);

    await expect(engine.flushAndWait()).resolves.toBe(true);
    expect(pushes).toEqual([{ n: 9 }]);
  });

  it('flush still pushes while an earlier push is in flight', async () => {
    const pushes: Box[] = [];
    const hold: { release?: () => void } = {};
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-sync',
      empty: { n: 0 },
      pull: async () => null,
      push: async (v) => {
        pushes.push({ ...v });
        if (pushes.length === 1) await new Promise<void>((r) => (hold.release = r));
        return SYNC_OK;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>('linear-pad:test-sync', () => ({ n: 0 }), engine.save);
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 1 });
    engine.flush(); // first push, left hanging
    expect(pushes).toEqual([{ n: 1 }]);

    // The unload keepalive is the last chance to persist this edit: if the
    // in-flight guard blocked it, n: 2 would only ever exist on this device.
    store.set({ n: 2 });
    engine.flush();
    expect(pushes).toEqual([{ n: 1 }, { n: 2 }]);

    hold.release?.();
  });

  it('hydrate merges remote into local and pushes exactly once (no loop)', async () => {
    const { engine, store, pushes } = setup({ n: 5 });
    store.set({ n: 7 }); // local edit while inactive → no push
    expect(pushes).toHaveLength(0);
    setSyncActive(true);
    await engine.hydrate();
    expect(store.get().n).toBe(7); // max(7,5)
    expect(pushes).toEqual([{ n: 7 }]); // only the explicit converge push; applyRemote did NOT re-push
  });

  it('hydrate skips the converge push when local adds nothing to the server state', async () => {
    const { engine, store, pushes } = setup({ n: 5 });
    store.set({ n: 2 });
    setSyncActive(true);
    await expect(engine.hydrate()).resolves.toBe(true);
    expect(store.get().n).toBe(5); // max(2,5) is exactly what the server returned
    expect(pushes).toHaveLength(0);
  });

  it('hydrate is a no-op when the backend is unavailable (pull → null)', async () => {
    const { engine, store, pushes } = setup(null);
    setSyncActive(true);
    store.set({ n: 9 });
    engine.flush(); // clears the active-save push
    pushes.length = 0;
    await engine.hydrate();
    expect(store.get().n).toBe(9); // unchanged
    expect(pushes).toHaveLength(0); // nothing pushed on unavailable pull
  });

  it('hydrateReplace overwrites local with server state and does NOT push (account switch)', async () => {
    const { engine, store, pushes } = setup({ n: 4 });
    store.set({ n: 99 }); // previous account's data lingering in the singleton
    setSyncActive(true);
    await expect(engine.hydrateReplace()).resolves.toBe(true);
    expect(store.get().n).toBe(4); // replaced, not merged (would be 99)
    expect(pushes).toHaveLength(0); // never pushes the previous account's data
  });

  it('hydrateReplace keeps local when the backend is unavailable (callers reset on account switch)', async () => {
    const { engine, store, pushes } = setup(null);
    store.set({ n: 99 });
    setSyncActive(true);
    await expect(engine.hydrateReplace()).resolves.toBe(false);
    expect(store.get().n).toBe(99); // transport failure must not wipe the current deck
    expect(pushes).toHaveLength(0);
  });

  it('hydrateReplace replaces (never merges) when nothing local is unpushed', async () => {
    vi.useFakeTimers();
    const { engine, store, pushes } = setupBag('linear-pad:test-replace-clean', { items: ['A'] });
    store.set({ items: ['A', 'B'] }); // sync inactive → local only, no unpushed marker
    setSyncActive(true);

    await expect(engine.hydrateReplace()).resolves.toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);

    // B was unsaved on the learner's other device. A union here resurrects it and
    // the converge push sends it back up, so the delete can never stick.
    expect(store.get().items).toEqual(['A']);
    expect(pushes).toHaveLength(0);
  });

  it('hydrateReplace merges when a persisted marker says local work never reached the server', async () => {
    vi.useFakeTimers();
    const KEY = 'linear-pad:test-replace-offline';
    const MARKER = `${KEY}:unpushed`;
    const { engine, store, pushes } = setupBag(KEY, { items: ['A'] });
    store.set({ items: ['A', 'B'] });
    // The previous tab saved B while offline and died before the push landed.
    // `dirty` died with it; only this marker survives to say so — and its value
    // names the profile whose unpushed bytes are sitting in the shared slot.
    localStorage.setItem(MARKER, 'guest');
    setSyncActive(true);

    await expect(engine.hydrateReplace()).resolves.toBe(true);
    expect(store.get().items).toEqual(['A', 'B']); // replacing would erase B from this device
    await vi.advanceTimersByTimeAsync(5);
    expect(pushes).toEqual([{ items: ['A', 'B'] }]);
    expect(localStorage.getItem(MARKER)).toBeNull(); // acked push releases the marker
    engine.flush();
  });

  it('never merges a marker armed by another profile (the value slot is shared)', async () => {
    vi.useFakeTimers();
    const KEY = 'linear-pad:test-cross-profile';
    setSyncActive(true);

    // Profile A edits and the tab dies before the push acks — marker armed for A.
    setLearningEventQueueScope('profile-a');
    const a = setupBag(KEY, { items: ['a1'] }, { load: readSlot(KEY), push: 'hang' });
    a.store.set({ items: ['a1', 'a-offline'] });
    await vi.advanceTimersByTimeAsync(5);
    expect(markerKeys(KEY)).toHaveLength(1);

    // Profile B signs in on the same browser and replaces the shared slot.
    setLearningEventQueueScope('profile-b');
    const b = setupBag(KEY, { items: ['b1'] }, { load: readSlot(KEY) });
    await expect(b.engine.hydrateReplace()).resolves.toBe(true);
    expect(b.store.get().items).toEqual(['b1']);

    // Cold load back as A: A's marker describes bytes B has since overwritten.
    setLearningEventQueueScope('profile-a');
    const a2 = setupBag(KEY, { items: ['a1'] }, { load: readSlot(KEY) });
    expect(a2.store.get().items).toEqual(['b1']); // the slot holds B's data
    await expect(a2.engine.hydrateReplace()).resolves.toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);

    // Merging here writes B's data into A's account, permanently.
    expect(a2.store.get().items).toEqual(['a1']);
    expect(a2.pushes).toHaveLength(0);
  });

  it('arms the marker once per dirty stretch, and re-arms after a reset', async () => {
    vi.useFakeTimers();
    const KEY = 'linear-pad:test-marker-once';
    const MARKER = `${KEY}:unpushed`;
    setSyncActive(true);
    const { engine, store } = setupBag(KEY, { items: [] }, { push: 'hang' });
    const setItem = vi.spyOn(localStorage, 'setItem');
    const markerWrites = () => setItem.mock.calls.filter(([k]) => k === MARKER).length;

    // Per keystroke for notes and drafts: the marker must not be rewritten each time.
    for (const item of ['a', 'b', 'c', 'd']) store.set({ items: [item] });
    expect(markerWrites()).toBe(1);
    expect(localStorage.getItem(MARKER)).toBe('guest');

    // A teardown flush's keepalive ack never arrives, so dispatching it cannot
    // release the marker — only a later confirmed push (an in-session ack, or
    // `hydrateReplace`'s own retry on the next load) may do that.
    engine.flush();
    expect(localStorage.getItem(MARKER)).toBe('guest');
    store.set({ items: ['e'] }); // same scope, marker already armed: no rewrite
    expect(markerWrites()).toBe(1);

    engine.reset();
    expect(localStorage.getItem(MARKER)).toBeNull();
    store.set({ items: ['f'] });
    expect(markerWrites()).toBe(2);
    expect(localStorage.getItem(MARKER)).toBe('guest');

    // The slot is shared across tabs and profiles: a marker released by another
    // tab's teardown flush, or re-armed for another profile, must not be masked
    // by a stale in-memory notion of "already armed for us".
    localStorage.removeItem(MARKER);
    store.set({ items: ['g'] });
    expect(markerWrites()).toBe(3);
    expect(localStorage.getItem(MARKER)).toBe('guest');
    localStorage.setItem(MARKER, 'someone-else');
    store.set({ items: ['h'] });
    expect(localStorage.getItem(MARKER)).toBe('guest');
    store.set({ items: ['i'] });
    expect(markerWrites()).toBe(5);
  });

  it('arms the marker for a signed-in edit made while sync is inactive, so the next load merges', async () => {
    const KEY = 'linear-pad:test-marker-inactive';
    const MARKER = `${KEY}:unpushed`;
    setLearningEventQueueScope('user-1');
    const { engine, store } = setupBag(KEY, { items: ['server'] });
    // Offline load: hydrate took the `!configured` branch, sync never activated.
    store.set({ items: ['offline-edit'] });
    expect(localStorage.getItem(MARKER)).toBe('user-1');

    setSyncActive(true);
    await engine.hydrateReplace();
    // Before: no marker, so this replaced local with ['server'] and lost the edit.
    expect(store.get().items).toEqual(['offline-edit', 'server']);
  });

  it('does not arm the marker for a guest edit while sync is inactive', () => {
    const KEY = 'linear-pad:test-marker-guest-inactive';
    const { store } = setupBag(KEY, { items: [] });
    store.set({ items: ['guest-edit'] });
    expect(localStorage.getItem(`${KEY}:unpushed`)).toBeNull();
  });

  it('tags a Free account’s local learning write with its owner, and only a local one', async () => {
    const owner = () => localStorage.getItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER);
    const marks = createServerSync<Bag>({
      key: 'linear-pad:test-owner-marks',
      empty: { items: [] },
      pull: async () => ({ items: [] }),
      push: async () => SYNC_OK,
      merge: unionMerge,
      lane: 'marks',
    });
    const marksStore = createSyncStore<Bag>(
      'linear-pad:test-owner-marks',
      () => ({ items: [] }),
      marks.save,
    );
    marks.attach(marksStore);
    const { engine, store } = setupBag('linear-pad:test-owner', { items: ['server'] });
    try {
      store.set({ items: ['guest'] });
      expect(owner()).toBeNull();

      setLocalLearningWriter('user-1');
      marksStore.set({ items: ['bookmark'] });
      expect(owner()).toBeNull();
      setSyncActive(true);
      await engine.hydrateReplace();
      expect(owner()).toBeNull();

      store.set({ items: ['free-edit'] });
      expect(owner()).toBe('user-1');

      // A second account writing into the same set: it is nobody's to import.
      setLocalLearningWriter('user-2');
      store.set({ items: ['other-edit'] });
      expect(owner()).toBe('*');
    } finally {
      setLocalLearningWriter(null);
    }
  });

  it('reset clears the marker so the next account load replaces (sign-out / switch)', async () => {
    vi.useFakeTimers();
    const KEY = 'linear-pad:test-reset-marker';
    setSyncActive(true);
    const first = setupBag(KEY, { items: ['A'] }, { load: readSlot(KEY), push: 'hang' });
    first.store.set({ items: ['A', 'B'] });
    await vi.advanceTimersByTimeAsync(5);
    expect(markerKeys(KEY)).toHaveLength(1);

    first.engine.reset();
    expect(markerKeys(KEY)).toEqual([]);

    // Whatever session writes the shared slot next, no scope owes it a push.
    localStorage.setItem(KEY, JSON.stringify({ items: ['B'] }));
    const next = setupBag(KEY, { items: ['A'] }, { load: readSlot(KEY) });
    await expect(next.engine.hydrateReplace()).resolves.toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(next.store.get().items).toEqual(['A']);
    expect(next.pushes).toHaveLength(0);
  });

  it('arms the marker when the hydrate converge push fails, so the next load merges', async () => {
    vi.useFakeTimers();
    const KEY = 'linear-pad:test-hydrate-fail-marker';
    const guest = setupBag(KEY, { items: ['acct'] }, { load: readSlot(KEY), push: 'fail' });
    guest.store.set({ items: ['guest-work'] }); // sync inactive → guest work, no marker
    setSyncActive(true);

    await expect(guest.engine.hydrate()).resolves.toBe(false);
    expect(guest.store.get().items).toEqual(['guest-work', 'acct']);
    expect(markerKeys(KEY)).toHaveLength(1);

    // The learner closes the tab while the backend is still failing. Replacing on
    // the next load deletes the guest's entire local history from the device.
    const next = setupBag(KEY, { items: ['acct'] }, { load: readSlot(KEY) });
    await expect(next.engine.hydrateReplace()).resolves.toBe(true);
    expect(next.store.get().items).toEqual(['guest-work', 'acct']);
    await vi.advanceTimersByTimeAsync(5);
    expect(next.pushes).toEqual([{ items: ['guest-work', 'acct'] }]);
  });

  it('arms the marker when the hydrate pull fails, so the next load merges', async () => {
    vi.useFakeTimers();
    const KEY = 'linear-pad:test-hydrate-pull-fail-marker';
    const guest = setupBag(KEY, null, { load: readSlot(KEY) }); // backend down: pull → null
    guest.store.set({ items: ['guest-work'] }); // sync inactive → guest work, no marker
    setSyncActive(true);

    await expect(guest.engine.hydrate()).resolves.toBe(false);
    expect(markerKeys(KEY)).toHaveLength(1);

    // The guest-migration flag is one-shot per browser session, so the reload after
    // the backend recovers takes the replace path — which deletes the guest's work.
    const next = setupBag(KEY, { items: ['acct'] }, { load: readSlot(KEY) });
    await expect(next.engine.hydrateReplace()).resolves.toBe(true);
    expect(next.store.get().items).toEqual(['guest-work', 'acct']);
    await vi.advanceTimersByTimeAsync(5);
    expect(next.pushes).toEqual([{ items: ['guest-work', 'acct'] }]);
  });

  it('keeps the marker armed after a teardown flush until hydrateReplace confirms a retry', async () => {
    // Learn infra flaw audit item 18: the ack for a teardown keepalive never
    // arrives (the page dies), so releasing the marker at dispatch made a
    // request that may not have landed indistinguishable from a genuine ack.
    // The marker must survive the flush; only a confirmed retry may release it.
    vi.useFakeTimers();
    const KEY = 'linear-pad:test-keepalive-marker';
    setSyncActive(true);
    const laptop = setupBag(KEY, { items: ['A'] }, { load: readSlot(KEY), push: 'hang' });
    laptop.store.set({ items: ['A', 'B'] }); // toggled inside the debounce window
    expect(markerKeys(KEY)).toHaveLength(1);

    laptop.engine.flush(true); // pagehide: the keepalive PUT is in flight, then the page dies
    expect(laptop.pushes).toEqual([{ items: ['A', 'B'] }]);
    expect(markerKeys(KEY)).toHaveLength(1); // dispatch alone never releases it

    // Next load: hydrateReplace retries the push exactly once, scoped to this
    // key. It lands, so the marker releases and this device's edit is confirmed
    // synced.
    const reload = setupBag(KEY, { items: ['A'] }, { load: readSlot(KEY) });
    await expect(reload.engine.hydrateReplace()).resolves.toBe(true);
    expect(reload.store.get().items).toEqual(['A', 'B']);
    expect(reload.pushes).toEqual([{ items: ['A', 'B'] }]);
    expect(markerKeys(KEY)).toEqual([]);
  });

  it("falls back to the normal backoff loop when hydrateReplace's retry push still fails", async () => {
    vi.useFakeTimers();
    const KEY = 'linear-pad:test-keepalive-retry-fails';
    setSyncActive(true);
    const laptop = setupBag(KEY, { items: ['A'] }, { load: readSlot(KEY), push: 'hang' });
    laptop.store.set({ items: ['A', 'B'] });
    laptop.engine.flush(true);
    expect(markerKeys(KEY)).toHaveLength(1);

    // The backend is still down on the next load too: the retry fails, so the
    // marker survives and the edit is never reported as saved — it keeps
    // retrying through the normal backoff loop instead.
    const reload = setupBag(KEY, { items: ['A'] }, { load: readSlot(KEY), push: 'fail' });
    await expect(reload.engine.hydrateReplace()).resolves.toBe(true);
    expect(reload.store.get().items).toEqual(['A', 'B']);
    expect(markerKeys(KEY)).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(reload.pushes.length).toBeGreaterThan(0);
    reload.engine.flush();
  });

  it('keeps a local edit made while hydrateReplace is pulling', async () => {
    vi.useFakeTimers();
    const pushed: number[] = [];
    let releasePull!: () => void;
    const pullGate = new Promise<void>((resolve) => {
      releasePull = resolve;
    });
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-replace-race',
      empty: { n: 0 },
      pull: async () => {
        await pullGate;
        return { n: 5 };
      },
      push: async (value) => {
        pushed.push(value.n);
        return SYNC_OK;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-replace-race',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);

    const hydrating = engine.hydrateReplace();
    await vi.advanceTimersByTimeAsync(0);
    store.set({ n: 9 }); // the learner types while the pull is still in flight
    releasePull();
    await expect(hydrating).resolves.toBe(true);
    await vi.advanceTimersByTimeAsync(5);

    // Replacing would have dropped n: 9 from the store and cleared dirty, so the
    // debounced push found nothing to send and the edit existed nowhere.
    expect(store.get().n).toBe(9);
    expect(JSON.parse(localStorage.getItem('linear-pad:test-replace-race') ?? '{}').n).toBe(9);
    expect(pushed).toEqual([9]);
    engine.flush();
  });

  it('does not apply wire-shaped push acks without fromPushValue', async () => {
    vi.useFakeTimers();
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-push-ack-skip',
      empty: { n: 0 },
      pull: async () => null,
      push: async () => ({
        ...SYNC_OK,
        value: { problems: [{ id: 'x' }] }, // wire shape — must not land in store
      }),
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-push-ack-skip',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);
    store.set({ n: 7 });
    await vi.advanceTimersByTimeAsync(5);
    expect(store.get()).toEqual({ n: 7 });
    engine.flush();
  });

  it('applies push acks only through fromPushValue', async () => {
    vi.useFakeTimers();
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-push-ack-convert',
      empty: { n: 0 },
      pull: async () => null,
      push: async () => ({ ...SYNC_OK, value: { n: 42 } }),
      fromPushValue: (raw) => {
        if (typeof raw === 'object' && raw !== null && typeof (raw as Box).n === 'number') {
          return raw as Box;
        }
        return null;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-push-ack-convert',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);
    store.set({ n: 7 });
    await vi.advanceTimersByTimeAsync(5);
    expect(store.get()).toEqual({ n: 42 });
    engine.flush();
  });

  it('stops pushing after a push ack is applied (no self-sustaining loop)', async () => {
    vi.useFakeTimers();
    const pushes: number[] = [];
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-ack-loop',
      empty: { n: 0 },
      pull: async () => null,
      // A server that echoes the merged value back — the SRS deck's shape.
      push: async (value) => {
        pushes.push(value.n);
        return { ...SYNC_OK, value: { n: value.n } };
      },
      fromPushValue: (raw) => raw as Box,
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>('linear-pad:test-ack-loop', () => ({ n: 0 }), engine.save);
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 7 });
    await vi.advanceTimersByTimeAsync(5);
    // Applying the ack used to count as a local revision, so `dirty` never cleared
    // and the same value went back up on every debounce tick, forever.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pushes).toEqual([7]);
  });

  it('a visibility flush keeps the retry backoff armed', async () => {
    vi.useFakeTimers();
    const pushes: number[] = [];
    let failNext = true;
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-flush-retry',
      empty: { n: 0 },
      pull: async () => null,
      push: async (value) => {
        pushes.push(value.n);
        return failNext ? syncFailure(503, 'unavailable') : SYNC_OK;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-flush-retry',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 5 });
    await vi.advanceTimersByTimeAsync(5); // first push fails → backoff armed
    expect(pushes).toEqual([5]);

    engine.flush(); // tab switch: drains, but must not disarm the backoff
    await Promise.resolve();
    failNext = false;
    await vi.advanceTimersByTimeAsync(60_000);

    // Without the retry the edit would sit dirty until the learner typed again.
    expect(pushes.length).toBeGreaterThan(2);
    engine.flush(true);
  });

  it('a failed tab-hide keepalive flush is retried, not stranded', async () => {
    vi.useFakeTimers();
    const pushes: number[] = [];
    let failNext = true;
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-flush-keepalive-retry',
      empty: { n: 0 },
      pull: async () => null,
      push: async (value) => {
        pushes.push(value.n);
        return failNext ? syncFailure(503, 'unavailable') : SYNC_OK;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-flush-keepalive-retry',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 3 });
    engine.flush(); // tab hidden before the debounce fired; the keepalive push fails
    await vi.advanceTimersByTimeAsync(0);
    expect(pushes).toEqual([3]);
    failNext = false;
    await vi.advanceTimersByTimeAsync(60_000);

    expect(pushes).toEqual([3, 3]);
    expect(engine.hasPendingWrites?.()).toBe(false);
  });

  it('re-arms the debounce an edit skipped while a tab-hide flush was in flight', async () => {
    vi.useFakeTimers();
    const pushes: number[] = [];
    const hold: { release?: () => void } = {};
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-flush-rearm',
      empty: { n: 0 },
      pull: async () => null,
      push: async (value) => {
        pushes.push(value.n);
        if (pushes.length === 1) await new Promise<void>((r) => (hold.release = r));
        return SYNC_OK;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-flush-rearm',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 1 });
    engine.flush(); // slow keepalive push
    store.set({ n: 2 }); // learner is back and typing
    await vi.advanceTimersByTimeAsync(10); // debounce fires into the in-flight guard
    expect(pushes).toEqual([1]);

    hold.release?.();
    await vi.advanceTimersByTimeAsync(10);

    expect(pushes).toEqual([1, 2]);
    expect(engine.hasPendingWrites?.()).toBe(false);
  });

  it('reset then hydrateReplace prevents prior-account leak when pull fails', async () => {
    const { engine, store, pushes } = setup(null);
    store.set({ n: 99 });
    engine.reset();
    setSyncActive(true);
    await engine.hydrateReplace();
    expect(store.get().n).toBe(0);
    expect(pushes).toHaveLength(0);
  });

  it('retries a failed push on a bounded backoff until it succeeds (idle recovery)', async () => {
    vi.useFakeTimers();
    let failNext = true;
    const pushes: number[] = [];
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-retry',
      empty: { n: 0 },
      pull: async () => null,
      push: async (v) => {
        if (failNext) throw new Error('offline');
        pushes.push(v.n);
        return SYNC_OK;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>('linear-pad:test-retry', () => ({ n: 0 }), engine.save);
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 8 });
    await vi.advanceTimersByTimeAsync(5); // debounce fires → first push rejects
    expect(pushes).toHaveLength(0);

    failNext = false; // backend recovers
    await vi.advanceTimersByTimeAsync(3000); // bounded backoff + jitter retry fires → succeeds
    expect(pushes).toEqual([8]);

    engine.flush();
  });

  it('does not replay a capped push on the backoff loop', async () => {
    vi.useFakeTimers();
    let pushes = 0;
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-capped',
      empty: { n: 0 },
      pull: async () => null,
      push: async () => {
        pushes += 1;
        return { ok: false, retryable: true, status: 200, code: 'rows_capped_pending' };
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>('linear-pad:test-capped', () => ({ n: 0 }), engine.save);
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 1 });
    await vi.advanceTimersByTimeAsync(5);
    expect(pushes).toBe(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(pushes).toBe(1);
    expect(localStorage.getItem('linear-pad:test-capped:unpushed')).not.toBeNull();

    store.set({ n: 2 });
    await vi.advanceTimersByTimeAsync(5);
    expect(pushes).toBe(2);
  });

  it('does not replay a push whose locked rows the server strips every time', async () => {
    vi.useFakeTimers();
    let pushes = 0;
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-locked',
      empty: { n: 0 },
      pull: async () => null,
      push: async () => {
        pushes += 1;
        return { ok: false, retryable: true, status: 200, code: 'locked_rows_pending' };
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>('linear-pad:test-locked', () => ({ n: 0 }), engine.save);
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 1 });
    await vi.advanceTimersByTimeAsync(5);
    expect(pushes).toBe(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(pushes).toBe(1);
    expect(localStorage.getItem('linear-pad:test-locked:unpushed')).not.toBeNull();

    store.set({ n: 2 });
    await vi.advanceTimersByTimeAsync(5);
    expect(pushes).toBe(2);
  });

  it('keeps dirty state and retries when a resolved write result is not ok', async () => {
    vi.useFakeTimers();
    const pushes: number[] = [];
    let failNext = true;
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-explicit-failure',
      empty: { n: 0 },
      pull: async () => null,
      push: async (value) => {
        pushes.push(value.n);
        if (failNext) return syncFailure(503, 'unavailable');
        return SYNC_OK;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-explicit-failure',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 11 });
    await vi.advanceTimersByTimeAsync(5);
    expect(pushes).toEqual([11]);

    failNext = false;
    await vi.advanceTimersByTimeAsync(3000);
    expect(pushes).toEqual([11, 11]);

    engine.flush();
  });

  it('retains a non-retryable failed write for the next local change', async () => {
    vi.useFakeTimers();
    const pushes: number[] = [];
    let unauthorized = true;
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-non-retryable',
      empty: { n: 0 },
      pull: async () => null,
      push: async (value) => {
        pushes.push(value.n);
        return unauthorized ? syncFailure(401, 'unauthorized') : SYNC_OK;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-non-retryable',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 3 });
    await vi.advanceTimersByTimeAsync(5);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pushes).toEqual([3]);

    unauthorized = false;
    store.set({ n: 4 });
    await vi.advanceTimersByTimeAsync(5);
    expect(pushes).toEqual([3, 4]);

    engine.flush();
  });

  it('retries a failed hydrate convergence without losing merged local state', async () => {
    vi.useFakeTimers();
    const pushed: number[] = [];
    let failNext = true;
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-hydrate-retry',
      empty: { n: 0 },
      pull: async () => ({ n: 5 }),
      push: async (value) => {
        pushed.push(value.n);
        if (failNext) return syncFailure(503, 'unavailable');
        return SYNC_OK;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-hydrate-retry',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    store.set({ n: 7 });
    setSyncActive(true);

    await engine.hydrate();
    expect(store.get().n).toBe(7);
    expect(pushed).toEqual([7]);

    failNext = false;
    await vi.advanceTimersByTimeAsync(3000);
    expect(pushed).toEqual([7, 7]);

    engine.flush();
  });

  it('does not acknowledge a local change made during hydrate convergence', async () => {
    vi.useFakeTimers();
    const pushed: number[] = [];
    let releaseFirstPush!: () => void;
    const firstPush = new Promise<void>((resolve) => {
      releaseFirstPush = resolve;
    });
    let pushCount = 0;
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-hydrate-race',
      empty: { n: 0 },
      pull: async () => ({ n: 5 }),
      push: async (value) => {
        pushed.push(value.n);
        pushCount += 1;
        if (pushCount === 1) await firstPush;
        return SYNC_OK;
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-hydrate-race',
      () => ({ n: 7 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);

    const hydrate = engine.hydrate();
    await vi.advanceTimersByTimeAsync(0);
    store.set({ n: 9 });
    releaseFirstPush();
    await hydrate;
    await vi.advanceTimersByTimeAsync(5);

    expect(pushed).toEqual([7, 9]);
    engine.flush();
  });

  it('keeps local state when pull throws during guest migration', async () => {
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-pull-error',
      empty: { n: 0 },
      pull: async () => {
        throw new Error('offline');
      },
      push: async () => SYNC_OK,
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>('linear-pad:test-pull-error', () => ({ n: 0 }), engine.save);
    engine.attach(store);
    store.set({ n: 8 });
    setSyncActive(true);

    // false, not undefined: a failed pull must be reportable, because the caller
    // marking the guest migration complete on a failure sends the next load down
    // the hydrateReplace path, which overwrites this still-unmigrated local work.
    await expect(engine.hydrate()).resolves.toBe(false);
    expect(store.get().n).toBe(8);
  });

  it('reports a failed converge push during guest migration', async () => {
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-push-error',
      empty: { n: 0 },
      pull: async () => ({ n: 3 }),
      push: async () => syncFailure(500, 'server_error'),
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>('linear-pad:test-push-error', () => ({ n: 0 }), engine.save);
    engine.attach(store);
    store.set({ n: 8 });
    setSyncActive(true);

    // The pull landed, so local now merges to 8 — but the guest's data never
    // reached the account. Reporting success here is what previously let the
    // caller record the migration as done and destroy that data on next load.
    await expect(engine.hydrate()).resolves.toBe(false);
    expect(store.get().n).toBe(8);
    engine.flush(true);
  });

  it('reports success for guest migration when pull and converge push both land', async () => {
    const { engine, store } = setup({ n: 3 });
    store.set({ n: 8 });
    setSyncActive(true);

    await expect(engine.hydrate()).resolves.toBe(true);
    expect(store.get().n).toBe(8);
    engine.flush(true);
  });

  it('ignores an in-flight failure after reset and never retries signed-out data', async () => {
    vi.useFakeTimers();
    let releasePush!: () => void;
    const pendingPush = new Promise<void>((resolve) => {
      releasePush = resolve;
    });
    const pushed: number[] = [];
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-reset-race',
      empty: { n: 0 },
      pull: async () => null,
      push: async (value) => {
        pushed.push(value.n);
        await pendingPush;
        return syncFailure(503, 'unavailable');
      },
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      debounceMs: 5,
    });
    const store = createSyncStore<Box>('linear-pad:test-reset-race', () => ({ n: 0 }), engine.save);
    engine.attach(store);
    setSyncActive(true);

    store.set({ n: 12 });
    await vi.advanceTimersByTimeAsync(5);
    engine.reset();
    setSyncActive(false);
    releasePush();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(store.get().n).toBe(0);
    expect(pushed).toEqual([12]);
  });

  it('reset clears the store to empty and does not push (sign-out)', () => {
    const { engine, store, pushes } = setup(null);
    setSyncActive(true);
    store.set({ n: 42 });
    pushes.length = 0;
    engine.reset();
    expect(store.get().n).toBe(0);
    expect(pushes).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem('linear-pad:test-sync') ?? '{}').n).toBe(0);
  });

  it('reset runs onReset after emptying the store (side-channel cleanup)', () => {
    const seen: number[] = [];
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-on-reset',
      empty: { n: 0 },
      pull: async () => null,
      push: async () => SYNC_OK,
      merge: (l) => l,
      onReset: () => seen.push(storeRef.get().n),
    });
    const storeRef = createSyncStore<Box>(
      'linear-pad:test-on-reset',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(storeRef);
    storeRef.set({ n: 8 });
    engine.reset();
    expect(seen).toEqual([0]); // fired once, after the store was emptied
  });
  it('mirrors a replacing pull into side channels only while the pull is still current', async () => {
    const mirrored: number[] = [];
    let release: (v: Box) => void = () => {};
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-on-replaced',
      empty: { n: 0 },
      pull: () => new Promise<Box>((resolve) => (release = resolve)),
      push: async () => SYNC_OK,
      merge: (l) => l,
      onReplacedFromRemote: (v) => mirrored.push(v.n),
    });
    const storeRef = createSyncStore<Box>(
      'linear-pad:test-on-replaced',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(storeRef);
    setSyncActive(true);

    // Sign-out while the pull is in flight: its rows must not reach any key.
    const stale = engine.hydrateReplace();
    engine.reset();
    release({ n: 7 });
    expect(await stale).toBe(false);
    expect(mirrored).toEqual([]);

    const live = engine.hydrateReplace();
    release({ n: 9 });
    expect(await live).toBe(true);
    expect(mirrored).toEqual([9]);
  });

  // FE-PERSIST-006: a slow pull resolves after an edit made during it was
  // pushed and acked. The ack released the marker, so the stale pull replaced
  // the store and the edit vanished from the screen.
  it('hydrateReplace merges a pull that predates an edit acked mid-pull', async () => {
    vi.useFakeTimers();
    let releasePull!: (value: Bag) => void;
    const pushes: Bag[] = [];
    const engine = createServerSync<Bag>({
      key: 'linear-pad:test-mid-pull-ack',
      empty: { items: [] },
      pull: () => new Promise<Bag>((resolve) => (releasePull = resolve)),
      push: async (v) => {
        pushes.push({ ...v });
        return SYNC_OK;
      },
      merge: unionMerge,
      debounceMs: 5,
    });
    const store = createSyncStore<Bag>(
      'linear-pad:test-mid-pull-ack',
      () => ({ items: ['A'] }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);

    const hydrated = engine.hydrateReplace();
    store.set({ items: ['A', 'B'] });
    await vi.advanceTimersByTimeAsync(10); // the edit's push acks during the pull
    expect(pushes).toEqual([{ items: ['A', 'B'] }]);
    expect(localStorage.getItem('linear-pad:test-mid-pull-ack:unpushed')).toBeNull();

    releasePull({ items: ['A'] }); // read before the edit landed
    await expect(hydrated).resolves.toBe(true);
    expect(store.get().items).toEqual(['A', 'B']);
    engine.flush();
  });

  // FE-PERSIST-011: logout's flush covered pushes only, so an un-acked delete
  // was abandoned at sign-out.
  it('flushAndWait also sends the pending deletes and reports them', async () => {
    let size = 1;
    const flushDeletes = vi.fn(async () => {
      size = 0;
      return true;
    });
    const engine = createServerSync<Box>({
      key: 'linear-pad:test-flush-deletes',
      empty: { n: 0 },
      pull: async () => null,
      push: async () => SYNC_OK,
      merge: (l, r) => ({ n: Math.max(l.n, r.n) }),
      pendingDeletes: {
        get size() {
          return size;
        },
        flushAndWait: flushDeletes,
      },
    });
    const store = createSyncStore<Box>(
      'linear-pad:test-flush-deletes',
      () => ({ n: 0 }),
      engine.save,
    );
    engine.attach(store);
    setSyncActive(true);

    expect(engine.hasPendingWrites?.()).toBe(true);
    await expect(engine.flushAndWait()).resolves.toBe(true);
    expect(flushDeletes).toHaveBeenCalledTimes(1);
    expect(engine.hasPendingWrites?.()).toBe(false);

    size = 1;
    flushDeletes.mockResolvedValueOnce(false);
    await expect(engine.flushAndWait()).resolves.toBe(false);
  });
});
