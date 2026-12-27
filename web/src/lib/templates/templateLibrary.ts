import { randomId } from '@linearbits/shared/randomId';
import type { SavedTemplate, TemplateDefinition } from '@linearbits/shared/templates';
import type { ModuleStateStore } from '@linearbits/sdk';
import { accountLocalKey, createModuleStateStore } from '@/lib/persistence/moduleState';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { currentAccountSession, subscribeAccountSession } from '@/lib/session/accountSession';
import {
  EMPTY_TEMPLATE_LIBRARY,
  TEMPLATE_LIMIT,
  TEMPLATE_MAX_BYTES,
  TEMPLATE_PART_LIMIT,
  mergeTemplateLibraries,
  partCount,
  readTemplateLibrary,
  rememberableAnswers,
  splitTemplateLibrary,
  storedBytes,
  type TemplateLibraryState,
} from './templateLibraryState';

export type TemplateApp = 'jobs' | 'erp' | 'learn' | 'admin';

/** The parts a person can set; the library adds the id and the dates. */
export interface TemplateInput<TPayload = unknown> extends Omit<
  TemplateDefinition<TPayload>,
  'id'
> {
  /** Replaces this saved template instead of adding one. */
  readonly id?: string | undefined;
  readonly basedOn?: string | undefined;
}

export interface TemplateLibrary {
  readonly app: TemplateApp;
  readonly surface: string;
  getState(): TemplateLibraryState;
  subscribe(listener: () => void): () => void;
  /** Throws an `Error` with words for the person when it cannot be kept. */
  save<TPayload>(input: TemplateInput<TPayload>): SavedTemplate<TPayload>;
  /** Returns a function that puts it back. */
  remove(id: string): () => void;
  setStar(id: string, on: boolean): void;
  markUsed(id: string, answers?: Readonly<Record<string, string | undefined>>): void;
  /** Add templates from a file. They get new ids, so nothing of yours is replaced. */
  add(items: readonly TemplateInput[]): readonly SavedTemplate[];
  /** True when the last change is only on this device, though the person is signed in. */
  isUnsynced(): boolean;
}

const SYNC_DELAY_MS = 600;

const now = () => new Date().toISOString();

/** A name nobody else has: "Offer letter", then "Offer letter 2". */
export function freeTemplateTitle(title: string, taken: readonly string[]): string {
  const wanted = title.trim() || 'My template';
  const used = new Set(taken.map((item) => item.trim().toLocaleLowerCase()));
  if (!used.has(wanted.toLocaleLowerCase())) return wanted;
  const base = wanted.replace(/ \d+$/, '');
  for (let n = 2; ; n += 1) {
    const next = `${base} ${n}`;
    if (!used.has(next.toLocaleLowerCase())) return next;
  }
}

/**
 * Where a surface is kept. One id holds 100 values, and every record form is a
 * surface of its own, so those have an id to themselves.
 */
export function templateStoreId(app: TemplateApp, surface: string): string {
  return surface.startsWith('entity:') ? `templates-${app}-records` : `templates-${app}`;
}

const partKey = (surface: string, part: number) =>
  part === 0 ? surface : `${surface}.p${part + 1}`;

export function createTemplateLibrary(
  app: TemplateApp,
  surface: string,
  store: ModuleStateStore = createModuleStateStore(templateStoreId(app, surface)),
): TemplateLibrary {
  const listeners = new Set<() => void>();
  let state = EMPTY_TEMPLATE_LIBRARY;
  let loadedFor: string | null = null;
  let syncTimer: ReturnType<typeof setTimeout> | undefined;
  let stopWatching: (() => void) | undefined;
  let syncing: Promise<void> = Promise.resolve();
  let unsynced = false;

  const emit = () => {
    for (const listener of listeners) listener();
  };
  const setUnsynced = (next: boolean) => {
    if (unsynced === next) return;
    unsynced = next;
    emit();
  };
  const load = () => {
    const identity = currentAccountSession().identity;
    if (loadedFor === identity) return;
    loadedFor = identity;
    state = readTemplateLibrary(store.getLocal<unknown>(surface, null));
    unsynced = false;
  };
  const absorb = (remote: unknown) => {
    load();
    state = mergeTemplateLibraries(state, readTemplateLibrary(remote));
    store.setLocal(surface, state);
    emit();
  };
  const absorbRest = async (first: unknown) => {
    const epoch = currentAccountSession().identityEpoch;
    for (let part = 1; part < partCount(first); part += 1) {
      const rest = await store.readCloud(partKey(surface, part));
      // A part that arrives after a sign-out belongs to the account before.
      if (currentAccountSession().identityEpoch !== epoch) return;
      if (rest !== null) absorb(rest);
    }
  };
  /** Read, join and write, so a change made on another device is kept. */
  const syncOnce = async () => {
    const epoch = currentAccountSession().identityEpoch;
    const moved = () => currentAccountSession().identityEpoch !== epoch;
    if (!store.available) return;
    try {
      const remote = await store.readCloud(surface);
      if (moved()) return;
      if (remote !== null) {
        absorb(remote);
        await absorbRest(remote);
        if (moved()) return;
      }
      const parts = splitTemplateLibrary(state);
      // The first part goes last: it is what tells a reader to look for the others.
      let stored = true;
      for (let part = parts.length - 1; part >= 0; part -= 1) {
        if (moved()) return;
        stored = (await store.writeCloud(partKey(surface, part), parts[part])) && stored;
      }
      for (let part = parts.length; stored && part < partCount(remote); part += 1) {
        await store.deleteCloud(partKey(surface, part));
      }
      if (moved()) return;
      setUnsynced(!stored);
    } catch {
      // The local copy stands; the next change or sign-in tries again.
      if (!moved()) setUnsynced(true);
    }
  };
  const sync = () => {
    syncing = syncing.then(syncOnce);
    return syncing;
  };
  const change = (next: TemplateLibraryState) => {
    state = next;
    store.setLocal(surface, state);
    emit();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => void sync(), SYNC_DELAY_MS);
  };
  const watch = () => {
    const stopHydrating = store.hydrate<unknown>(surface, (remote) => {
      absorb(remote);
      void absorbRest(remote).catch(() => undefined);
    });
    const stopSession = subscribeAccountSession(() => {
      clearTimeout(syncTimer);
      load();
      emit();
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && !event.key.includes(surface)) return;
      loadedFor = null;
      load();
      emit();
    };
    if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
    return () => {
      stopHydrating();
      stopSession();
      if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
    };
  };

  return {
    app,
    surface,
    getState() {
      load();
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      stopWatching ??= watch();
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        stopWatching?.();
        stopWatching = undefined;
      };
    },
    save<TPayload>(input: TemplateInput<TPayload>) {
      load();
      const { id: givenId, ...rest } = input;
      const existing = givenId ? state.items.find((item) => item.id === givenId) : undefined;
      if (!existing && state.items.length >= TEMPLATE_LIMIT) {
        throw new Error(
          `You have ${TEMPLATE_LIMIT} templates here, which is the most. Delete one to add another.`,
        );
      }
      const at = now();
      const saved: SavedTemplate<TPayload> = {
        ...rest,
        id: existing?.id ?? randomId('my-'),
        surface,
        title: freeTemplateTitle(
          input.title,
          state.items.filter((item) => item.id !== existing?.id).map((item) => item.title),
        ),
        createdAt: existing?.createdAt ?? at,
        updatedAt: at,
      };
      if (storedBytes(saved) > TEMPLATE_MAX_BYTES) {
        throw new Error('This is too long to keep as a template. Shorten it and try again.');
      }
      const items = [saved as SavedTemplate, ...state.items.filter((item) => item.id !== saved.id)];
      const next = { ...state, items };
      if (splitTemplateLibrary(next).length > TEMPLATE_PART_LIMIT) {
        throw new Error('Your templates here are full. Delete one to make room.');
      }
      change(next);
      return saved;
    },
    add(items) {
      return items.map(({ id: _id, ...item }) => this.save(item));
    },
    isUnsynced: () => unsynced,
    remove(id) {
      load();
      const gone = state.items.find((item) => item.id === id);
      if (!gone) return () => undefined;
      change({
        ...state,
        items: state.items.filter((item) => item.id !== id),
        removed: { ...state.removed, [id]: now() },
      });
      return () => {
        load();
        if (state.items.some((item) => item.id === id)) return;
        const removed = { ...state.removed };
        delete removed[id];
        change({
          ...state,
          removed,
          // Dated later than the deletion, so the return wins on every device.
          items: [{ ...gone, updatedAt: now() }, ...state.items],
        });
      };
    },
    setStar(id, on) {
      load();
      change({ ...state, stars: { ...state.stars, [id]: { v: on, at: now() } } });
    },
    markUsed(id, answers) {
      load();
      const at = now();
      change(
        mergeTemplateLibraries(state, {
          ...EMPTY_TEMPLATE_LIBRARY,
          used: { [id]: at },
          answers: answers ? rememberableAnswers(answers, at) : {},
        }),
      );
    },
  };
}

const TEMPLATE_APPS: readonly TemplateApp[] = ['jobs', 'erp', 'learn', 'admin'];
const PART_KEY = /\.p\d+$/;

/** Every surface where this person has starred, used or saved a template, in one app or in all. */
export async function listTemplateLibraries(
  only?: TemplateApp,
): Promise<readonly TemplateLibrary[]> {
  const found = await Promise.all(
    TEMPLATE_APPS.filter((app) => !only || app === only).flatMap((app) =>
      [templateStoreId(app, ''), templateStoreId(app, 'entity:')].map(async (id) => {
        const local = localKeys(id);
        const remote = await createModuleStateStore(id)
          .keys()
          .catch(() => []);
        return [...new Set([...local, ...remote])]
          .filter((key) => !PART_KEY.test(key))
          .map((surface) => templateLibrary(app, surface));
      }),
    ),
  );
  return found.flat();
}

function localKeys(storeId: string): string[] {
  const storage = safeLocalStorage();
  if (!storage) return [];
  const prefix = `linearbits:mod:${storeId}:`;
  const suffix = accountLocalKey('');
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(prefix) && key.endsWith(suffix)) {
      const surface = key.slice(prefix.length, key.length - suffix.length);
      if (surface && !surface.includes('@')) keys.push(surface);
    }
  }
  return keys;
}

const LIBRARIES = createRuntimeToken<Map<string, TemplateLibrary>>('lib/templates/libraries');

const openLibraries = () => currentAppRuntime().get(LIBRARIES, () => new Map());

/** The one library for a surface, shared by every place that shows it. */
export function templateLibrary(app: TemplateApp, surface: string): TemplateLibrary {
  const libraries = openLibraries();
  const key = `${app}:${surface}`;
  const known = libraries.get(key);
  if (known) return known;
  const made = createTemplateLibrary(app, surface);
  libraries.set(key, made);
  return made;
}

export function resetTemplateLibrariesForTests(): void {
  openLibraries().clear();
}
