/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resetAccountCloudStorageForTests,
  setAccountCloudSyncTestMode,
} from '@/lib/persistence/accountCloudStorage';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import { installAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { createTemplateLibrary, templateLibrary, type TemplateLibrary } from './templateLibrary';
import { readTemplateLibrary } from './templateLibraryState';

/** What each account has stored, by `account/store/key`, and whether the network answers. */
const cloud = { rows: new Map<string, unknown>(), online: true, writes: 0 };
let account: string | null = null;
let stops: (() => void)[] = [];

const signIn = (id: string) => {
  account = id;
  publishAccountSession({ id, anonymous: false });
};
const signOut = () => {
  account = null;
  publishAccountSession({ id: null, anonymous: true });
};
const watch = (library: TemplateLibrary) => {
  stops.push(library.subscribe(() => undefined));
  return library;
};
const open = (surface = 'writing') => watch(createTemplateLibrary('jobs', surface));
/** The page goes away, with whatever it was about to do, and comes back signed in. */
const reload = (id: string | null) => {
  stops.forEach((stop) => stop());
  stops = [];
  vi.clearAllTimers();
  resetAccountSessionForTests();
  resetAccountCloudStorageForTests();
  setAccountCloudSyncTestMode(true);
  installAppRuntime(createAppRuntime());
  if (id) signIn(id);
};
const settle = (ms = 1_000) => vi.advanceTimersByTimeAsync(ms);
const titles = (value: unknown) => readTemplateLibrary(value).items.map((item) => item.title);
const inCloud = (id: string, surface = 'writing') =>
  titles(cloud.rows.get(`${id}/templates-jobs/${surface}`));
const note = (title: string) => ({ title, payload: { body: 'Hi' } });
/** What a browser tells its other tabs. */
const tellOtherTabs = () => window.dispatchEvent(new StorageEvent('storage', { key: null }));
const fullBrowser = () =>
  vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));
  localStorage.clear();
  cloud.rows.clear();
  cloud.online = true;
  cloud.writes = 0;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (!cloud.online) throw new TypeError('network down');
    const [, , , store, key] = new URL(String(input), 'http://localhost').pathname.split('/');
    const method = init?.method ?? 'GET';
    if (key === undefined) {
      const prefix = `${account}/${store}/`;
      const keys = [...cloud.rows.keys()].filter((row) => row.startsWith(prefix));
      return new Response(JSON.stringify({ keys: keys.map((row) => row.slice(prefix.length)) }));
    }
    const row = `${account}/${store}/${decodeURIComponent(key)}`;
    if (method === 'GET') {
      return new Response(JSON.stringify({ value: cloud.rows.get(row) ?? null }));
    }
    if (method === 'DELETE') cloud.rows.delete(row);
    else {
      cloud.writes += 1;
      cloud.rows.set(row, (JSON.parse(String(init?.body)) as { value: unknown }).value);
    }
    return new Response(null, { status: 204 });
  });
  reload(null);
});
afterEach(() => {
  reload(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('work the account does not have yet', () => {
  it('goes up after a reload, without another change', async () => {
    reload('ada');
    cloud.online = false;
    const library = open();
    library.save(note('Made on a train'));
    await settle();
    expect(library.isUnsynced()).toBe(true);

    cloud.online = true;
    reload('ada');
    open();
    await settle();
    expect(inCloud('ada')).toEqual(['Made on a train']);

    const { writes } = cloud;
    reload('ada');
    open();
    await settle(10_000);
    expect(cloud.writes).toBe(writes);
  });

  it('goes up when the page closed before it could, though nobody opens that place', async () => {
    reload('ada');
    open('polls').save(note('Quick poll'));
    reload('ada');
    templateLibrary('jobs', 'writing');
    await settle();
    expect(inCloud('ada', 'polls')).toEqual(['Quick poll']);
  });

  it('goes up when the connection is back', async () => {
    reload('ada');
    cloud.online = false;
    const library = open();
    library.save(note('Offline'));
    await settle();
    cloud.online = true;
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(inCloud('ada')).toEqual(['Offline']);
    expect(library.isUnsynced()).toBe(false);
  });

  it('stays with its account when another one signs in first', async () => {
    reload('ada');
    const library = open();
    library.save(note('Ada’s'));
    signOut();
    signIn('grace');
    await settle(10_000);
    expect(library.getState().items).toEqual([]);
    expect(inCloud('grace')).toEqual([]);

    reload('ada');
    open();
    await settle();
    expect(inCloud('ada')).toEqual(['Ada’s']);
  });

  it('does not write one account’s change to the next from a page nobody watches', async () => {
    reload('ada');
    const library = createTemplateLibrary('jobs', 'writing');
    library.save(note('Ada’s'));
    signOut();
    signIn('grace');
    await settle(10_000);
    expect([...cloud.rows.keys()].filter((row) => row.startsWith('grace'))).toEqual([]);
  });
});

describe('what a guest made', () => {
  it('goes to the first account that signs in, in every place, and never to the next', async () => {
    open().save(note('Guest letter'));
    open('polls').save(note('Guest poll'));
    signIn('ada');
    await settle();
    expect(inCloud('ada')).toEqual(['Guest letter']);
    expect(inCloud('ada', 'polls')).toEqual(['Guest poll']);

    signOut();
    expect(open().getState().items).toEqual([]);
    signIn('grace');
    await settle(10_000);
    expect(open().getState().items).toEqual([]);
    expect(open('polls').getState().items).toEqual([]);
    expect([...cloud.rows.keys()].filter((row) => row.startsWith('grace'))).toEqual([]);
  });

  it('joins what the account already has', async () => {
    reload('ada');
    open().save(note('Ada’s'));
    await settle();
    signOut();
    open().save(note('Guest letter'));
    signIn('ada');
    await settle();
    expect(inCloud('ada').sort()).toEqual(['Ada’s', 'Guest letter']);
  });
});

describe('two tabs', () => {
  it('keep each other’s templates, deletions and returns', () => {
    const first = open();
    const second = open();
    const mine = first.save(note('First'));
    second.save(note('Second'));
    first.save(note('Third'));
    tellOtherTabs();
    const names = (library: TemplateLibrary) => library.getState().items.map((item) => item.title);
    expect(names(first).sort()).toEqual(['First', 'Second', 'Third']);
    expect(names(second)).toEqual(names(first));

    const undo = second.remove(mine.id);
    tellOtherTabs();
    expect(names(first)).not.toContain('First');
    first.setStar('x', true);
    undo();
    tellOtherTabs();
    expect(names(first)).toContain('First');
    expect(first.getState().stars['x']?.v).toBe(true);
  });

  it('show what was written while nobody looked at the place', () => {
    const library = createTemplateLibrary('jobs', 'writing');
    expect(library.getState().items).toEqual([]);
    createTemplateLibrary('jobs', 'writing').save(note('From the other tab'));
    watch(library);
    expect(library.getState().items).toHaveLength(1);
  });

  it('send a change whose own tab closed first', async () => {
    reload('ada');
    const library = open();
    await settle();
    createTemplateLibrary('jobs', 'writing').save(note('Closed too soon'));
    vi.clearAllTimers();
    tellOtherTabs();
    await settle(10_000);
    expect(library.getState().items).toHaveLength(1);
    expect(inCloud('ada')).toEqual(['Closed too soon']);
  });
});

describe('a browser that cannot keep it', () => {
  it('tells a guest, and does not show the template as saved', () => {
    const library = open();
    fullBrowser();
    expect(() => library.save(note('Lost'))).toThrow(/no room/);
    expect(library.getState().items).toEqual([]);
  });

  it('sends it to the account, and says so while it cannot', async () => {
    reload('ada');
    const library = open();
    cloud.online = false;
    fullBrowser();
    library.save(note('Only in memory'));
    expect(library.isUnsynced()).toBe(true);
    library.setStar('x', true);
    expect(library.getState().items).toHaveLength(1);
    cloud.online = true;
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(inCloud('ada')).toEqual(['Only in memory']);
    expect(library.isUnsynced()).toBe(false);
  });
});

describe('two devices that were apart', () => {
  it('lose nothing when together they hold more than one place can', async () => {
    reload('ada');
    const phone = open();
    for (let n = 0; n < 60; n += 1) phone.save(note(`Phone ${n}`));
    await settle();
    const fromPhone = new Map(cloud.rows);
    cloud.rows.clear();
    localStorage.clear();
    reload('ada');
    const laptop = open();
    const long = 'é'.repeat(9_000);
    for (let n = 0; n < 6; n += 1) laptop.save({ title: `Long ${n}`, payload: long });
    for (let n = 0; n < 20; n += 1) laptop.save(note(`Laptop ${n}`));
    for (const [key, value] of fromPhone) cloud.rows.set(key, value);
    await settle();
    expect(laptop.isUnsynced()).toBe(false);

    localStorage.clear();
    reload('ada');
    const later = open();
    await settle();
    expect(later.getState().items).toHaveLength(86);
    expect(() => later.save(note('One more'))).toThrow(/86 templates here and 60 is the most/);
  });
});
