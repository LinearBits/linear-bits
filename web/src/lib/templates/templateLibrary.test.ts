import type { ModuleStateStore } from '@linearbits/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  currentAccountSession,
  publishAccountSession,
  resetAccountSessionForTests,
} from '@/lib/session/accountSession';
import { createTemplateLibrary, freeTemplateTitle } from './templateLibrary';
import {
  EMPTY_TEMPLATE_LIBRARY,
  mergeTemplateLibraries,
  readTemplateLibrary,
  splitTemplateLibrary,
  storedBytes,
} from './templateLibraryState';

/** One account's cloud, with a separate local copy per device. */
function cloud() {
  const remote = new Map<string, unknown>();
  const device = (available = true): ModuleStateStore => {
    const local = new Map<string, string>();
    return {
      available,
      getLocal: <T>(key: string, fallback: T) =>
        local.has(key) ? (JSON.parse(local.get(key) ?? 'null') as T) : fallback,
      setLocal: (key, value) => void local.set(key, JSON.stringify(value)),
      removeLocal: (key) => void local.delete(key),
      readCloud: async <T>(key: string) => (remote.get(key) as T | undefined) ?? null,
      // The real store refuses a value over 32 KB.
      writeCloud: async (key, value) =>
        storedBytes(value) <= 32 * 1024 && Boolean(remote.set(key, structuredClone(value))),
      deleteCloud: async (key) => remote.delete(key),
      scheduleWrite: (key, value) => void remote.set(key, structuredClone(value)),
      hydrate: <T>(key: string, apply: (value: T, account: string) => void) => {
        const value = remote.get(key);
        if (value !== undefined) apply(value as T, 'a');
        return () => undefined;
      },
      keys: async () => [...remote.keys()],
    };
  };
  return { remote, device };
}

const note = (title: string) => ({ title, payload: { body: 'Hi {{name}}' } });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  resetAccountSessionForTests();
});

const settle = () => vi.advanceTimersByTimeAsync(1_000);

describe('template library', () => {
  it('saves, edits and gives a taken name a number', () => {
    const library = createTemplateLibrary('jobs', 'writing', cloud().device());
    const first = library.save(note('Thanks'));
    const second = library.save(note('thanks'));
    expect(second.title).toBe('thanks 2');
    vi.advanceTimersByTime(5);
    const edited = library.save({ ...note('Thanks'), id: first.id });
    expect(edited.title).toBe('Thanks');
    expect(edited.createdAt).toBe(first.createdAt);
    expect(library.getState().items.map((item) => item.title)).toEqual(['Thanks', 'thanks 2']);
  });

  it('keeps what two devices added apart from each other', async () => {
    const { device, remote } = cloud();
    const laptop = createTemplateLibrary('jobs', 'writing', device());
    const phone = createTemplateLibrary('jobs', 'writing', device());
    laptop.save(note('From laptop'));
    phone.save(note('From phone'));
    await settle();
    await settle();
    const titles = readTemplateLibrary(remote.get('writing')).items.map((item) => item.title);
    expect(titles.sort()).toEqual(['From laptop', 'From phone']);
  });

  it('does not bring a deleted template back, unless it was put back', async () => {
    const { device, remote } = cloud();
    const laptop = createTemplateLibrary('jobs', 'writing', device());
    const saved = laptop.save(note('Old'));
    await settle();
    const phone = createTemplateLibrary('jobs', 'writing', device());
    phone.subscribe(() => undefined);
    expect(phone.getState().items).toHaveLength(1);
    const undo = laptop.remove(saved.id);
    await settle();
    phone.setStar('x', true);
    await settle();
    expect(phone.getState().items).toHaveLength(0);
    expect(readTemplateLibrary(remote.get('writing')).items).toHaveLength(0);
    undo();
    await settle();
    expect(readTemplateLibrary(remote.get('writing')).items).toHaveLength(1);
  });

  it('works for a guest without the cloud', async () => {
    const { device, remote } = cloud();
    const library = createTemplateLibrary('jobs', 'writing', device(false));
    library.save(note('Local'));
    await settle();
    expect(library.getState().items).toHaveLength(1);
    expect(remote.size).toBe(0);
  });

  it('remembers short answers and when a template was used', () => {
    const library = createTemplateLibrary('jobs', 'writing', cloud().device());
    library.markUsed('built-in', { sign: ' Best ', long: 'x'.repeat(400), empty: '' });
    const state = library.getState();
    expect(Object.keys(state.used)).toEqual(['built-in']);
    expect(Object.fromEntries(Object.entries(state.answers).map(([k, a]) => [k, a.v]))).toEqual({
      sign: 'Best',
    });
  });

  it('keeps a long library in the account in parts, and drops parts it no longer needs', async () => {
    const { device, remote } = cloud();
    const laptop = createTemplateLibrary('jobs', 'writing', device());
    const long = 'é'.repeat(9_000);
    const saved = ['A', 'B', 'C', 'D'].map((title) => laptop.save({ title, payload: long }));
    await settle();
    expect([...remote.keys()].sort()).toEqual([
      'writing',
      'writing.p2',
      'writing.p3',
      'writing.p4',
    ]);
    expect(laptop.isUnsynced()).toBe(false);

    const phone = createTemplateLibrary('jobs', 'writing', device());
    phone.subscribe(() => undefined);
    await settle();
    expect(
      phone
        .getState()
        .items.map((item) => item.title)
        .sort(),
    ).toEqual(['A', 'B', 'C', 'D']);

    for (const item of saved.slice(1)) laptop.remove(item.id);
    await settle();
    expect([...remote.keys()]).toEqual(['writing']);
  });

  it('drops a part that arrives after the person signed out', async () => {
    const { device } = cloud();
    const laptop = createTemplateLibrary('jobs', 'writing', device());
    for (const title of ['A', 'B', 'C']) laptop.save({ title, payload: 'é'.repeat(9_000) });
    await settle();

    const shared = device();
    const phone = createTemplateLibrary('jobs', 'writing', {
      ...shared,
      getLocal: <T>(key: string, fallback: T) =>
        currentAccountSession().identity === 'user:next'
          ? fallback
          : shared.getLocal(key, fallback),
      readCloud: async <T>(key: string) => {
        const part = await shared.readCloud<T>(key);
        publishAccountSession({ id: 'next', anonymous: false });
        return part;
      },
    });
    phone.subscribe(() => undefined);
    await settle();
    expect(phone.getState().items).toEqual([]);
  });

  it('says when a change stayed on this device', async () => {
    const { device } = cloud();
    const store = { ...device(), writeCloud: async () => false };
    const library = createTemplateLibrary('jobs', 'writing', store);
    library.save(note('Kept here'));
    await settle();
    expect(library.isUnsynced()).toBe(true);
    expect(library.getState().items).toHaveLength(1);
  });

  it('adds templates from a file beside the ones you have', () => {
    const library = createTemplateLibrary('jobs', 'writing', cloud().device());
    const mine = library.save(note('Thanks'));
    const [added] = library.add([{ ...note('Thanks'), id: mine.id }]);
    expect(added?.id).not.toBe(mine.id);
    expect(library.getState().items.map((item) => item.title)).toEqual(['Thanks 2', 'Thanks']);
  });

  it('says why it cannot keep a template', () => {
    const library = createTemplateLibrary('jobs', 'writing', cloud().device());
    expect(() => library.save({ title: 'Big', payload: 'x'.repeat(30_000) })).toThrow(/too long/);
    for (let n = 0; n < 60; n += 1) library.save(note(`N${n}`));
    expect(() => library.save(note('One more'))).toThrow(/most/);
  });
});

describe('stored state', () => {
  it('never writes a part the account store would refuse', () => {
    const long = '漢'.repeat(200);
    const answers = Object.fromEntries(
      Array.from({ length: 60 }, (_, n) => [`answer${n}`, { v: long, at: '2026-01-01' }]),
    );
    const [first] = splitTemplateLibrary({ ...EMPTY_TEMPLATE_LIBRARY, answers });
    expect(storedBytes(first)).toBeLessThanOrEqual(32 * 1024);
  });

  it('drops broken entries and keeps the rest', () => {
    const library = createTemplateLibrary('jobs', 'writing', cloud().device());
    const good = library.save(note('Good'));
    const state = readTemplateLibrary({ items: [good, { id: 1 }, null], stars: 'x', used: [] });
    expect(state.items.map((item) => item.title)).toEqual(['Good']);
    expect(readTemplateLibrary('junk')).toBe(EMPTY_TEMPLATE_LIBRARY);
  });

  it('keeps the later change of each entry', () => {
    const at = (v: boolean, time: string) => ({ s: { v, at: time } });
    const merged = mergeTemplateLibraries(
      { ...EMPTY_TEMPLATE_LIBRARY, stars: at(true, '2026-01-02') },
      { ...EMPTY_TEMPLATE_LIBRARY, stars: at(false, '2026-01-01') },
    );
    expect(merged.stars['s']?.v).toBe(true);
  });

  it('counts up from a numbered name', () => {
    expect(freeTemplateTitle('A 2', ['a', 'A 2'])).toBe('A 3');
    expect(freeTemplateTitle('  ', [])).toBe('My template');
  });
});
