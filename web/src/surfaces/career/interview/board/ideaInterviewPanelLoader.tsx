/**
 * The interview tools' panel bodies (the console's forms), imported once on
 * first use by both the interview cards and the facilitator dock, so the
 * board's first paint never carries them.
 */
import {
  useCallback,
  useEffect,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

type InterviewBodies = Readonly<Record<string, ComponentType>>;

interface InterviewPanelLoaderStore {
  bodies: InterviewBodies | null;
  pending: Promise<InterviewBodies> | null;
  /** The last load failed and no retry is under way: panels offer one. */
  failed: boolean;
  listeners: Set<() => void>;
}

const INTERVIEW_PANEL_LOADER_TOKEN = createRuntimeToken<InterviewPanelLoaderStore>(
  'career/idea-interview-panel-loader',
);

function storeOf(runtime: AppRuntime): InterviewPanelLoaderStore {
  return runtime.get(INTERVIEW_PANEL_LOADER_TOKEN, () => ({
    bodies: null,
    pending: null,
    failed: false,
    listeners: new Set(),
  }));
}

function emit(store: InterviewPanelLoaderStore): void {
  for (const listener of store.listeners) listener();
}

export function loadIdeaInterviewBodies(runtime?: AppRuntime): Promise<InterviewBodies> {
  if (!runtime) {
    return import('./ideaInterviewPanelBodies').then((module) => module.IDEA_INTERVIEW_BODIES);
  }
  const store = storeOf(runtime);
  if (store.bodies) return Promise.resolve(store.bodies);
  if (store.pending) return store.pending;
  const next = import('./ideaInterviewPanelBodies').then((module) => {
    store.bodies = module.IDEA_INTERVIEW_BODIES;
    store.failed = false;
    emit(store);
    return store.bodies;
  });
  store.pending = next;
  // A retry after a failure shows "Loading…" again.
  if (store.failed) {
    store.failed = false;
    emit(store);
  }
  // A failed chunk load (offline, a deploy in between) must not stick for the session.
  next.catch(() => {
    if (store.pending !== next) return;
    store.pending = null;
    store.failed = true;
    emit(store);
  });
  return next;
}

/**
 * One tool's panel body: `fallback` while the bodies load, `missing` when no
 * body has that kind, a retry when the load failed. Renders at once once they
 * have loaded.
 */
export function IdeaInterviewPanel({
  kind,
  fallback,
  missing = null,
}: {
  kind: string;
  fallback: ReactNode;
  missing?: ReactNode;
}) {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const readBodies = useCallback(() => storeOf(runtime).bodies, [runtime]);
  const readFailed = useCallback(() => storeOf(runtime).failed, [runtime]);
  const loaded = useSyncExternalStore(subscribe, readBodies, () => null);
  const loadFailed = useSyncExternalStore(subscribe, readFailed, () => false);
  // A panel tries once when it mounts, so an earlier failure (a background
  // preload's, say) does not greet every later panel with "could not load".
  useEffect(() => {
    if (!storeOf(runtime).bodies) void loadIdeaInterviewBodies(runtime).catch(() => {});
  }, [runtime]);
  if (loadFailed) {
    return (
      <div className="idea-node__lazy" role="alert">
        <p className="idea-node__lazy-text">This tool could not load.</p>
        <button
          tabIndex={0}
          type="button"
          className="idea-node__lazy-retry nodrag"
          onClick={(event) => {
            event.stopPropagation();
            void loadIdeaInterviewBodies(runtime).catch(() => {});
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (!loaded) return <>{fallback}</>;
  const Body = loaded[kind];
  return Body ? <Body /> : <>{missing}</>;
}
