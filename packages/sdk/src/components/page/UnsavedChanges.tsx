import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  UNSAFE_LocationContext as LocationContext,
  UNSAFE_NavigationContext as NavigationContext,
} from 'react-router-dom';
import { ConfirmDialog } from '../ConfirmDialog';

interface UnsavedChangesOptions {
  readonly title?: string | undefined;
  readonly body?: string | undefined;
  /** The button that runs `leave` ("Discard changes"; "Submit anyway" for a non-close action). */
  readonly confirmLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  /** The prompt's direction when the form's language differs from the page's (an Arabic form). */
  readonly dir?: 'ltr' | 'rtl' | 'auto' | undefined;
  /** The edits are still there when the person comes back to the page, so links leave without asking. */
  readonly keptOnLeave?: boolean | undefined;
}

interface Leaving {
  /** Counts a form with unsaved edits until the returned function runs. */
  readonly hold: () => () => void;
  /** Runs what the person already agreed to, without asking again. */
  readonly allow: (leave: () => void) => void;
}

const LeavingContext = createContext<Leaving | null>(null);

/** What a person does; a save navigates later, once its request answered. */
const PERSON_EVENTS = new Set([
  'click',
  'keydown',
  'keyup',
  'mousedown',
  'mouseup',
  'pointerdown',
  'pointerup',
  'change',
  'input',
]);

const BACK_FORWARD_EVENT = 'linearbits:back-forward';

function historyIndex(): number | null {
  const idx: unknown = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' ? idx : null;
}

/**
 * Asks "Discard changes?" when a link, button, key, or browser Back/Forward
 * below it would leave a page that holds unsaved edits (`useUnsavedChanges`). A
 * `BrowserRouter` has no `useBlocker`, so the router's navigator is replaced
 * and browser history steps are held at the app Back/Forward gate. Navigation
 * by code (a form that opens its record once saved) and changes within the
 * same page never ask.
 */
export function LeaveGuard({ children }: { readonly children: ReactNode }) {
  const navigation = useContext(NavigationContext);
  const pathname = useContext(LocationContext)?.location.pathname;
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const lastIndex = useRef<number | null>(historyIndex());
  const lastBrowserPath = useRef(
    typeof window !== 'undefined' ? window.location.pathname : undefined,
  );
  useEffect(() => {
    lastIndex.current = historyIndex();
    lastBrowserPath.current = window.location.pathname;
  }, [pathname]);
  const held = useRef(0);
  const allowed = useRef(false);
  const personActingRef = useRef(false);
  const [pending, setPending] = useState<{ readonly run: () => void } | null>(null);

  useEffect(() => {
    let token = 0;
    let clearTimer: number | null = null;
    const cancelTimer = () => {
      if (clearTimer !== null) {
        window.clearTimeout(clearTimer);
        clearTimer = null;
      }
    };
    const onPersonStart = () => {
      const current = ++token;
      cancelTimer();
      personActingRef.current = true;
      // Fallback if a target listener stops propagation before bubble phase.
      clearTimer = window.setTimeout(() => {
        clearTimer = null;
        if (token === current) personActingRef.current = false;
      }, 0);
    };
    const onPersonEnd = () => {
      cancelTimer();
      personActingRef.current = false;
    };
    for (const type of PERSON_EVENTS) {
      window.addEventListener(type, onPersonStart, true);
      window.addEventListener(type, onPersonEnd, false);
    }
    return () => {
      cancelTimer();
      personActingRef.current = false;
      for (const type of PERSON_EVENTS) {
        window.removeEventListener(type, onPersonStart, true);
        window.removeEventListener(type, onPersonEnd, false);
      }
    };
  }, []);

  useEffect(() => {
    let revertingTo: number | null = null;
    let releasingTo: number | null = null;
    const onTraverse = (event: Event) => {
      const next = historyIndex();
      if (revertingTo !== null && next === revertingTo) {
        revertingTo = null;
        lastIndex.current = next;
        lastBrowserPath.current = window.location.pathname;
        event.preventDefault();
        return;
      }
      revertingTo = null;
      if (releasingTo !== null && next === releasingTo) {
        releasingTo = null;
        return;
      }
      releasingTo = null;
      const previous = lastIndex.current;
      if (previous === null || next === null || next === previous) return;
      if (held.current <= 0 || allowed.current) return;
      if (window.location.pathname === lastBrowserPath.current) return;
      const delta = next - previous;
      revertingTo = previous;
      window.history.go(-delta);
      event.preventDefault();
      setPending({
        run: () => {
          releasingTo = next;
          window.history.go(delta);
        },
      });
    };
    window.addEventListener(BACK_FORWARD_EVENT, onTraverse);
    return () => window.removeEventListener(BACK_FORWARD_EVENT, onTraverse);
  }, []);

  const leaving = useMemo<Leaving>(
    () => ({
      hold: () => {
        held.current += 1;
        return () => {
          held.current -= 1;
        };
      },
      allow: (leave) => {
        const before = allowed.current;
        allowed.current = true;
        try {
          leave();
        } finally {
          allowed.current = before;
        }
      },
    }),
    [],
  );

  const guarded = useMemo(() => {
    const { navigator } = navigation;
    const ask =
      (go: typeof navigator.push): typeof navigator.push =>
      (to, state, opts) => {
        const run = () => go.call(navigator, to, state, opts);
        const target = typeof to === 'string' ? to.split(/[?#]/)[0] : to.pathname;
        const leaves = Boolean(target) && target !== pathRef.current;
        if (leaves && held.current > 0 && !allowed.current && personActingRef.current)
          setPending({ run });
        else run();
      };
    return {
      ...navigation,
      navigator: { ...navigator, push: ask(navigator.push), replace: ask(navigator.replace) },
    };
  }, [navigation]);

  return (
    <LeavingContext.Provider value={leaving}>
      <NavigationContext.Provider value={guarded}>{children}</NavigationContext.Provider>
      <ConfirmDialog
        open={pending !== null}
        title="Discard changes?"
        body="Your edits on this page have not been saved."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onConfirm={() => {
          const next = pending;
          setPending(null);
          if (next) leaving.allow(next.run);
        }}
        onClose={() => setPending(null)}
      />
    </LeavingContext.Provider>
  );
}

/**
 * Protects unsaved edits in a long form (a `Sheet` does this itself through its
 * `dirty` prop). While `dirty`, closing or
 * reloading the tab asks first (the browser's own prompt), and `guard(leave)`
 * asks "Discard changes?" before running `leave`; when clean it runs `leave`
 * at once. Render `prompt` once beside the form. Links and buttons that leave
 * the page ask by themselves below a `LeaveGuard`. Every word of the prompt can
 * be replaced for another language or action.
 */
export function useUnsavedChanges(
  dirty: boolean,
  opts: UnsavedChangesOptions = {},
): { readonly guard: (leave: () => void) => void; readonly prompt: ReactNode } {
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const pending = useRef<(() => void) | null>(null);
  const [asking, setAsking] = useState(false);
  const leaving = useContext(LeavingContext);
  const holds = dirty && !opts.keptOnLeave;

  useEffect(() => (holds ? leaving?.hold() : undefined), [holds, leaving]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const guard = useCallback((leave: () => void) => {
    if (!dirtyRef.current) {
      leave();
      return;
    }
    pending.current = leave;
    setAsking(true);
  }, []);

  const prompt = (
    <ConfirmDialog
      open={asking}
      title={opts.title ?? 'Discard changes?'}
      body={opts.body ?? 'Your edits have not been saved.'}
      confirmLabel={opts.confirmLabel ?? 'Discard changes'}
      cancelLabel={opts.cancelLabel}
      dir={opts.dir}
      onConfirm={() => {
        const leave = pending.current;
        pending.current = null;
        setAsking(false);
        if (leave) (leaving ? leaving.allow : (run: () => void) => run())(leave);
      }}
      onClose={() => {
        pending.current = null;
        setAsking(false);
      }}
    />
  );
  return { guard, prompt };
}
