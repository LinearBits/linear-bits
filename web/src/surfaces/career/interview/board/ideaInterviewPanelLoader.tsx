/**
 * The interview tools' panel bodies (the console's forms), imported once on
 * first use by both the interview cards and the facilitator dock, so the
 * board's first paint never carries them.
 */
import { useEffect, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';

type InterviewBodies = Readonly<Record<string, ComponentType>>;

let bodies: InterviewBodies | null = null;
let pending: Promise<InterviewBodies> | null = null;
/** The last load failed and no retry is under way: panels offer one. */
let failed = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function loadIdeaInterviewBodies(): Promise<InterviewBodies> {
  if (bodies) return Promise.resolve(bodies);
  if (pending) return pending;
  const next = import('./ideaInterviewPanelBodies').then((module) => {
    bodies = module.IDEA_INTERVIEW_BODIES;
    failed = false;
    emit();
    return bodies;
  });
  pending = next;
  // A retry after a failure shows "Loading…" again.
  if (failed) {
    failed = false;
    emit();
  }
  // A failed chunk load (offline, a deploy in between) must not stick for the session.
  next.catch(() => {
    if (pending !== next) return;
    pending = null;
    failed = true;
    emit();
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
  const loaded = useSyncExternalStore(subscribe, () => bodies);
  const loadFailed = useSyncExternalStore(subscribe, () => failed);
  // A panel tries once when it mounts, so an earlier failure (a background
  // preload's, say) does not greet every later panel with "could not load".
  useEffect(() => {
    if (!bodies) void loadIdeaInterviewBodies().catch(() => {});
  }, []);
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
            void loadIdeaInterviewBodies().catch(() => {});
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
