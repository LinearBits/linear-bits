import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ConfirmDialog } from '../ConfirmDialog';

interface UnsavedChangesOptions {
  readonly title?: string | undefined;
  readonly body?: string | undefined;
  /** The button that runs `leave` ("Discard changes"; "Submit anyway" for a non-close action). */
  readonly confirmLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  /** The prompt's direction when the form's language differs from the page's (an Arabic form). */
  readonly dir?: 'ltr' | 'rtl' | 'auto' | undefined;
}

/**
 * Protects unsaved edits in a long form (a `Sheet` does this itself through its
 * `dirty` prop). While `dirty`, closing or
 * reloading the tab asks first (the browser's own prompt), and `guard(leave)`
 * asks "Discard changes?" before running `leave`; when clean it runs `leave`
 * at once. Render `prompt` once beside the form. In-app links and the back
 * button are not intercepted (the app uses a plain `BrowserRouter`). Every
 * word of the prompt can be replaced for another language or action.
 */
export function useUnsavedChanges(
  dirty: boolean,
  opts: UnsavedChangesOptions = {},
): { readonly guard: (leave: () => void) => void; readonly prompt: ReactNode } {
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const pending = useRef<(() => void) | null>(null);
  const [asking, setAsking] = useState(false);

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
        leave?.();
      }}
      onClose={() => {
        pending.current = null;
        setAsking(false);
      }}
    />
  );
  return { guard, prompt };
}
