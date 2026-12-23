import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { hasAdminUnsavedChanges } from './forms/adminFormUi';
import { ConfirmDialog } from './overlays';

type GuardedNavigate = (to: string) => void;
type GuardedAction = (run: () => void) => void;

const AdminNavigationGuardContext = createContext<GuardedAction | null>(null);

/**
 * Run something that destroys the console's editors — prompting first when any
 * form in the console is dirty.
 *
 * `useUnsavedChangesWarning` only installs a `beforeunload` handler, which the
 * console's own router never triggers: switching modules unmounts the editor in
 * place, with no document unload and no prompt. Signing out is the same shape —
 * the session clears and the module tree unmounts without ever leaving the
 * document — so it is guarded through here rather than through the route.
 *
 * Falls back to running the action outside the provider, so callers still work
 * wherever they are mounted.
 */
export function useGuardedAction(): GuardedAction {
  const guarded = useContext(AdminNavigationGuardContext);
  const fallback = useCallback<GuardedAction>((run) => run(), []);
  return guarded ?? fallback;
}

/**
 * Navigate, prompting first when any form in the console is dirty. A sidebar
 * click or a ⌘K jump is how an operator actually loses edits, so every
 * in-console navigation goes through here.
 */
export function useGuardedNavigate(): GuardedNavigate {
  const navigate = useNavigate();
  const guard = useGuardedAction();
  return useCallback<GuardedNavigate>((to) => guard(() => void navigate(to)), [guard, navigate]);
}

/**
 * A `<Link>` that consults the unsaved-changes guard, for the in-module handoffs
 * (Revenue → Billing Catalog, Accounts → Revenue) that live outside the sidebar.
 * Written once here rather than per module: a plain `<Link>` changes the route
 * with no prompt, and `useUnsavedChangesWarning`'s `beforeunload` never fires on
 * an in-app navigation.
 *
 * Only a plain left click is intercepted — a modified click keeps the browser's
 * own open-in-new-tab, which loses nothing.
 */
export function GuardedLink({
  to,
  className,
  children,
  onClick,
}: {
  to: string;
  className?: string;
  children: ReactNode;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const runtime = useAppRuntime();
  const guardedNavigate = useGuardedNavigate();
  return (
    <Link
      to={to}
      {...(className ? { className } : {})}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!hasAdminUnsavedChanges(runtime)) return;
        event.preventDefault();
        guardedNavigate(to);
      }}
    >
      {children}
    </Link>
  );
}

/** The history index `BrowserRouter` stores on every entry; null outside it. */
function historyIndex(): number | null {
  const idx: unknown = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' ? idx : null;
}

/**
 * Browser Back/Forward while a form is dirty. The console mounts a plain
 * `BrowserRouter`, so react-router's `useBlocker` (data routers only) is not
 * available; this listens in the capture phase, ahead of the router's own
 * `popstate` listener, undoes the traversal and re-applies it once the operator
 * confirms. Outside a browser history (tests under `MemoryRouter`) it is inert.
 */
function usePopStateGuard(request: GuardedAction) {
  const runtime = useAppRuntime();
  const location = useLocation();
  const lastIndex = useRef<number | null>(null);
  useEffect(() => {
    lastIndex.current = historyIndex();
  }, [location]);
  useEffect(() => {
    let reverting = false;
    let releasing = false;
    const onPopState = (event: PopStateEvent) => {
      const next = historyIndex();
      if (reverting) {
        reverting = false;
        lastIndex.current = next;
        event.stopImmediatePropagation();
        return;
      }
      if (releasing) {
        releasing = false;
        return;
      }
      const previous = lastIndex.current;
      if (previous === null || next === null || next === previous) return;
      if (!hasAdminUnsavedChanges(runtime)) return;
      const delta = next - previous;
      event.stopImmediatePropagation();
      reverting = true;
      window.history.go(-delta);
      request(() => {
        releasing = true;
        window.history.go(delta);
      });
    };
    window.addEventListener('popstate', onPopState, true);
    return () => window.removeEventListener('popstate', onPopState, true);
  }, [request, runtime]);
}

export function AdminNavigationGuard({ children }: { children: ReactNode }) {
  const runtime = useAppRuntime();
  const [pending, setPending] = useState<{ run: () => void } | null>(null);

  const request = useCallback<GuardedAction>(
    (run) => {
      if (!hasAdminUnsavedChanges(runtime)) {
        run();
        return;
      }
      setPending({ run });
    },
    [runtime],
  );

  usePopStateGuard(request);

  return (
    <AdminNavigationGuardContext.Provider value={request}>
      {children}
      {/* Same wording as every other discard prompt in the console — the record
          sheet in Data Explorer and the content restore prompt — so the operator
          reads one sentence, not three variants of it. */}
      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title="Discard unsaved changes?"
        description="This module has edits that have not been saved. Leaving now discards them."
        confirmLabel="Discard changes"
        destructive
        onConfirm={() => {
          pending?.run();
          setPending(null);
        }}
      />
    </AdminNavigationGuardContext.Provider>
  );
}
