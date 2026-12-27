import { randomId } from '@linearbits/shared/randomId';
import type { SavedTemplate, TemplateDefinition } from '@linearbits/shared/templates';
import type { ModuleStateStore } from '@linearbits/sdk';
import { createModuleStateStore } from '@/lib/persistence/moduleState';
import { currentAccountSession, subscribeAccountSession } from '@/lib/session/accountSession';
import {
  EMPTY_TEMPLATE_LIBRARY,
  TEMPLATE_LIMIT,
  TEMPLATE_MAX_CHARS,
  mergeTemplateLibraries,
  readTemplateLibrary,
  rememberableAnswers,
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

export function createTemplateLibrary(
  app: TemplateApp,
  surface: string,
  store: ModuleStateStore = createModuleStateStore(`templates-${app}`),
): TemplateLibrary {
  const listeners = new Set<() => void>();
  let state = EMPTY_TEMPLATE_LIBRARY;
  let loadedFor: string | null = null;
  let syncTimer: ReturnType<typeof setTimeout> | undefined;
  let stopWatching: (() => void) | undefined;

  const emit = () => {
    for (const listener of listeners) listener();
  };
  const load = () => {
    const identity = currentAccountSession().identity;
    if (loadedFor === identity) return;
    loadedFor = identity;
    state = readTemplateLibrary(store.getLocal<unknown>(surface, null));
  };
  const absorb = (remote: unknown) => {
    load();
    state = mergeTemplateLibraries(state, readTemplateLibrary(remote));
    store.setLocal(surface, state);
    emit();
  };
  /** Read, join and write, so a change made on another device is kept. */
  const sync = async () => {
    const epoch = currentAccountSession().identityEpoch;
    if (!store.available) return;
    try {
      const remote = await store.readCloud(surface);
      if (currentAccountSession().identityEpoch !== epoch) return;
      if (remote !== null) absorb(remote);
      store.scheduleWrite(surface, state, 0);
    } catch {
      // The local copy stands; the next change or sign-in tries again.
    }
  };
  const change = (next: TemplateLibraryState) => {
    state = next;
    store.setLocal(surface, state);
    emit();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => void sync(), SYNC_DELAY_MS);
  };
  const watch = () => {
    const stopHydrating = store.hydrate<unknown>(surface, absorb);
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
      if (JSON.stringify(saved).length > TEMPLATE_MAX_CHARS) {
        throw new Error('This is too long to keep as a template. Shorten it and try again.');
      }
      const items = [saved as SavedTemplate, ...state.items.filter((item) => item.id !== saved.id)];
      change({ ...state, items });
      return saved;
    },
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

const libraries = new Map<string, TemplateLibrary>();

/** The one library for a surface, shared by every place that shows it. */
export function templateLibrary(app: TemplateApp, surface: string): TemplateLibrary {
  const key = `${app}:${surface}`;
  const known = libraries.get(key);
  if (known) return known;
  const made = createTemplateLibrary(app, surface);
  libraries.set(key, made);
  return made;
}

export function resetTemplateLibrariesForTests(): void {
  libraries.clear();
}
