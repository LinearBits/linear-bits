import { randomId } from '@linearbits/shared/randomId';
import type { SavedTemplate, TemplateDefinition } from '@linearbits/shared/templates';
import type { ModuleStateStore } from '@linearbits/sdk';
import { createModuleStateStore } from '@/lib/persistence/moduleState';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { currentAccountSession, subscribeAccountSession } from '@/lib/session/accountSession';
import {
  EMPTY_TEMPLATE_LIBRARY,
  TEMPLATE_LIMIT,
  TEMPLATE_MAX_BYTES,
  TEMPLATE_PART_LIMIT,
  TEMPLATE_READ_PARTS,
  mergeTemplateLibraries,
  partCount,
  readTemplateLibrary,
  rememberableAnswers,
  splitTemplateLibrary,
  storedBytes,
  type TemplateLibraryState,
} from './templateLibraryState';
import {
  claimGuestTemplates,
  isPendingCopy,
  localCopy,
  localTemplateSurfaces,
} from './templateLocalCopies';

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
  /** Send what an earlier visit could not. */
  resume(): void;
}

const SYNC_DELAY_MS = 600;
const OTHER_TAB_DELAY_MS = 5_000;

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
function templateStoreId(app: TemplateApp, surface: string): string {
  return surface.startsWith('entity:') ? `templates-${app}-records` : `templates-${app}`;
}

const partKey = (surface: string, part: number) =>
  part === 0 ? surface : `${surface}.p${part + 1}`;

/** A time after both now and `stamp`, so a change always counts as the later one. */
function after(stamp: string | undefined): string {
  const least = stamp ? Date.parse(stamp) + 1 : 0;
  return new Date(Math.max(Date.now(), Number.isNaN(least) ? 0 : least)).toISOString();
}

export function createTemplateLibrary(
  app: TemplateApp,
  surface: string,
  given?: ModuleStateStore,
): TemplateLibrary {
  const listeners = new Set<() => void>();
  let state = EMPTY_TEMPLATE_LIBRARY;
  let loadedFor: string | null = null;
  let syncTimer: ReturnType<typeof setTimeout> | undefined;
  let stopWatching: (() => void) | undefined;
  let syncing: Promise<void> = Promise.resolve();
  /** The account does not have the latest change. Kept with the local copy, so a reload knows. */
  let pending = false;
  let unsynced = false;
  /** The browser holds what `state` holds. */
  let kept = true;
  let edits = 0;
  const store =
    given ??
    createModuleStateStore(templateStoreId(app, surface), {
      onError: () => {
        kept = false;
      },
    });

  const emit = () => {
    for (const listener of listeners) listener();
  };
  const setUnsynced = (next: boolean) => {
    if (unsynced === next) return;
    unsynced = next;
    emit();
  };
  const keep = () => {
    kept = given !== undefined || safeLocalStorage() !== null;
    store.setLocal(surface, localCopy(state, pending));
  };
  /** `again` also takes in what another tab wrote since. */
  const load = (again = false) => {
    const { identity } = currentAccountSession();
    const moved = loadedFor !== identity;
    if (!moved && !again) return;
    if (moved) {
      // A change still waiting belongs to the account before; its own copy says so.
      clearTimeout(syncTimer);
      if (!given) claimGuestTemplates();
      loadedFor = identity;
      state = EMPTY_TEMPLATE_LIBRARY;
      pending = false;
      unsynced = false;
      kept = true;
    }
    const copy = store.getLocal<unknown>(surface, null);
    const local = readTemplateLibrary(copy);
    state = kept ? local : mergeTemplateLibraries(state, local);
    pending = store.available && (isPendingCopy(copy) || (pending && !kept));
    if (pending) edits += 1;
  };
  const absorb = (remote: unknown) => {
    load(true);
    state = mergeTemplateLibraries(state, readTemplateLibrary(remote));
    keep();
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
    load();
    const epoch = currentAccountSession().identityEpoch;
    const moved = () => currentAccountSession().identityEpoch !== epoch;
    if (!store.available || !pending) return;
    try {
      const remote = await store.readCloud(surface);
      if (moved()) return;
      if (remote !== null) {
        absorb(remote);
        await absorbRest(remote);
        if (moved()) return;
      }
      const parts = splitTemplateLibrary(state);
      const sent = edits;
      // More than a reader looks for would be lost in the account, so it stays here.
      let stored = parts.length <= TEMPLATE_READ_PARTS;
      // The first part goes last: it is what tells a reader to look for the others.
      for (let part = parts.length - 1; stored && part >= 0; part -= 1) {
        if (moved()) return;
        stored = await store.writeCloud(partKey(surface, part), parts[part]);
      }
      for (let part = parts.length; stored && part < partCount(remote); part += 1) {
        if (moved()) return;
        await store.deleteCloud(partKey(surface, part));
      }
      if (moved()) return;
      if (stored && edits === sent) {
        pending = false;
        keep();
      }
      setUnsynced(!stored);
    } catch {
      // The local copy stands; the next change, visit or connection tries again.
      if (!moved()) setUnsynced(true);
    }
  };
  const sync = () => {
    syncing = syncing.then(syncOnce);
    return syncing;
  };
  const scheduleSync = (delay = SYNC_DELAY_MS) => {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => void sync(), delay);
  };
  const resume = (delay?: number) => {
    load();
    if (pending) scheduleSync(delay);
  };
  const change = (next: TemplateLibraryState) => {
    state = next;
    pending = store.available;
    edits += 1;
    keep();
    if (!kept && pending) unsynced = true;
    emit();
    if (pending) scheduleSync();
  };
  const watch = () => {
    load(true);
    resume();
    const stopHydrating = store.hydrate<unknown>(surface, (remote) => {
      absorb(remote);
      void absorbRest(remote).catch(() => undefined);
    });
    const stopSession = subscribeAccountSession(() => {
      resume();
      emit();
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && !event.key.includes(surface)) return;
      load(true);
      // The tab that made the change sends it; this is for when it closed first.
      resume(OTHER_TAB_DELAY_MS);
      emit();
    };
    const onOnline = () => resume();
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', onStorage);
      window.addEventListener('online', onOnline);
    }
    return () => {
      stopHydrating();
      stopSession();
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('online', onOnline);
      }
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
      load(true);
      const { id: givenId, ...rest } = input;
      const existing = givenId ? state.items.find((item) => item.id === givenId) : undefined;
      if (!existing && state.items.length >= TEMPLATE_LIMIT) {
        const over = state.items.length - TEMPLATE_LIMIT;
        throw new Error(
          over > 0
            ? `You have ${state.items.length} templates here and ${TEMPLATE_LIMIT} is the most. Delete ${over + 1} to add another.`
            : `You have ${TEMPLATE_LIMIT} templates here, which is the most. Delete one to add another.`,
        );
      }
      const at = after(existing?.updatedAt);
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
      const before = state;
      change(next);
      if (!kept && !store.available) {
        state = before;
        emit();
        throw new Error('This browser has no room to keep it. Sign in, or free some space first.');
      }
      return saved;
    },
    add(items) {
      return items.map(({ id: _id, ...item }) => this.save(item));
    },
    isUnsynced: () => unsynced,
    resume: () => resume(),
    remove(id) {
      load(true);
      const gone = state.items.find((item) => item.id === id);
      if (!gone) return () => undefined;
      change({
        ...state,
        items: state.items.filter((item) => item.id !== id),
        removed: { ...state.removed, [id]: after(gone.updatedAt) },
      });
      return () => {
        load(true);
        if (state.items.some((item) => item.id === id)) return;
        const { [id]: goneAt, ...removed } = state.removed;
        change({
          ...state,
          removed,
          // Dated later than the deletion, so the return wins on every device.
          items: [{ ...gone, updatedAt: after(goneAt) }, ...state.items],
        });
      };
    },
    setStar(id, on) {
      load(true);
      change({ ...state, stars: { ...state.stars, [id]: { v: on, at: now() } } });
    },
    markUsed(id, answers) {
      load(true);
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
        const local = localTemplateSurfaces(id);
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

const LIBRARIES = createRuntimeToken<Map<string, TemplateLibrary>>('lib/templates/libraries');

/** A surface nobody opens again must not hold back what was made there. */
function sendWaitingTemplates(): void {
  if (!currentAccountSession().accountId) return;
  claimGuestTemplates();
  for (const app of TEMPLATE_APPS) {
    for (const id of [templateStoreId(app, ''), templateStoreId(app, 'entity:')]) {
      for (const surface of localTemplateSurfaces(id, true)) templateLibrary(app, surface).resume();
    }
  }
}

const openLibraries = () =>
  currentAppRuntime().get(LIBRARIES, () => {
    subscribeAccountSession(sendWaitingTemplates);
    // Later: it asks for the map being made here.
    queueMicrotask(sendWaitingTemplates);
    return new Map<string, TemplateLibrary>();
  });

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
