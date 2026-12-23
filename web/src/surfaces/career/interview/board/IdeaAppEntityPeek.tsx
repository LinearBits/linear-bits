/**
 * Peek: an app card's entity in a side sheet beside the board — the whole
 * blurb, every fact, the preview art — without leaving the room. The app
 * forbids framing itself (frame-ancestors 'none'), so this is the card's own
 * native view, larger, with the way into the app one click away. One peek at
 * a time; any card's Peek action replaces it.
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { createPortal } from 'react-dom';
import { SquareArrowOutUpRightIcon, XIcon } from 'lucide-react';
import { useAppEntityAccess } from './appEntities/appEntityAccess';
import { appEntityAdapter } from './appEntities/appEntityRegistry';
import { useAppEntity } from './appEntities/appEntityStore';
import { AppLockedLine, AppThumb } from './IdeaAppCardParts';

interface PeekTarget {
  noteId: string;
  type: string;
  id: string;
  /** False when the host hides the way in (a scene or game for a candidate). */
  canOpen: boolean;
}

interface PeekStore {
  current: PeekTarget | null;
  listeners: Set<() => void>;
}

const PEEK_STORE_TOKEN = createRuntimeToken<PeekStore>('career/idea-app-entity-peek');

function peekStoreOf(runtime: AppRuntime): PeekStore {
  return runtime.get(PEEK_STORE_TOKEN, (rt) => {
    const store: PeekStore = { current: null, listeners: new Set() };
    rt.onAccountReset(() => {
      store.current = null;
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

function setPeek(runtime: AppRuntime, next: PeekTarget | null): void {
  const store = peekStoreOf(runtime);
  store.current = next;
  for (const listener of store.listeners) listener();
}

export function openAppEntityPeek(
  noteId: string,
  type: string,
  id: string,
  options: { canOpen?: boolean | undefined; runtime?: AppRuntime | undefined } = {},
): void {
  setPeek(options.runtime ?? currentAppRuntime(), {
    noteId,
    type,
    id,
    canOpen: options.canOpen !== false,
  });
}

function PeekSheet({ target }: { target: PeekTarget }) {
  const runtime = useAppRuntime();
  const closeAppEntityPeek = useCallback(() => setPeek(runtime, null), [runtime]);
  const adapter = appEntityAdapter(target.type);
  const state = useAppEntity(target.type, target.id);
  const entity = state.status === 'ready' ? state.entity : null;
  const access = useAppEntityAccess(entity?.gate ?? null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeAppEntityPeek();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, [closeAppEntityPeek]);
  if (!adapter) return null;
  const href = target.canOpen ? adapter.href(target.id) : null;
  const view = entity?.view;
  // An admin preview is unpublished: its title, series and facts are withheld
  // too, not only the body a plan lock withholds.
  const labelOnly = !access.read && access.reason === 'admin';
  const Icon = adapter.icon;
  return (
    <aside
      className="idea-app-peek nodrag"
      role="dialog"
      aria-label={`${adapter.label} preview`}
      data-testid="idea-app-peek"
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <header className="idea-app-peek__head">
        <span className="idea-app-peek__type">
          <Icon size={14} aria-hidden /> {adapter.label}
        </span>
        <button
          tabIndex={0}
          ref={closeRef}
          type="button"
          className="idea-app-peek__close"
          aria-label="Close preview"
          onClick={closeAppEntityPeek}
        >
          <XIcon size={15} aria-hidden />
        </button>
      </header>
      {state.status === 'loading' ? <p role="status">Loading…</p> : null}
      {state.status === 'missing' ? (
        <p>
          {adapter.missingLine ?? `This ${adapter.label.toLowerCase()} is no longer in the app.`}
        </p>
      ) : null}
      {state.status === 'error' ? <p>Could not load it just now.</p> : null}
      {view ? (
        <div className="idea-app-peek__body">
          {view.thumb && access.read ? (
            <AppThumb src={view.thumb} alt={`${view.title} preview`} />
          ) : null}
          {view.subtitle && !labelOnly ? <p className="idea-app__kicker">{view.subtitle}</p> : null}
          {labelOnly ? null : <h2>{view.title}</h2>}
          <AppLockedLine access={access} adapter={adapter} />
          {access.read && view.blurb ? <p className="idea-app-peek__blurb">{view.blurb}</p> : null}
          {view.facts?.length && !labelOnly ? (
            <ul className="idea-app__facts idea-app-peek__facts">
              {view.facts.map((fact) => (
                <li key={fact} className="idea-app__fact">
                  {fact}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {href ? (
        <a className="idea-app-peek__open" href={href} target="_blank" rel="noopener noreferrer">
          <SquareArrowOutUpRightIcon size={14} aria-hidden />
          {access.reason ? 'Open in the app to unlock' : `Open ${adapter.label.toLowerCase()}`}
        </a>
      ) : null}
    </aside>
  );
}

/** Mounted once by the board; renders the open peek, if any. */
export function IdeaAppEntityPeekHost() {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = peekStoreOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const getSnapshot = useCallback(() => peekStoreOf(runtime).current, [runtime]);
  const target = useSyncExternalStore(subscribe, getSnapshot, () => null);
  useEffect(() => () => setPeek(runtime, null), [runtime]);
  if (!target || typeof document === 'undefined') return null;
  const host = document.fullscreenElement ?? document.body;
  return createPortal(<PeekSheet key={`${target.type}:${target.id}`} target={target} />, host);
}
