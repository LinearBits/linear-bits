import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { Maximize2Icon, Minimize2Icon, XIcon } from 'lucide-react';
import { LoadingLine } from '@linearbits/design/ui/ChromePolish';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { focusRing, RADIUS_CTRL } from '@linearbits/design/ui/typography';
import { Btn, type BtnSize } from '@linearbits/design/ui/formControls';
import { cn } from '@linearbits/design/ui/cn';
import { Overlay } from './Overlay';
import { useUnsavedChanges } from './page/UnsavedChanges';

export { ConfirmDialog } from './ConfirmDialog';

const SheetCloseContext = createContext<{
  readonly close: (leave?: () => void) => void;
  readonly busy: boolean;
} | null>(null);

/**
 * The Cancel button of a `Sheet`: it closes the way Escape does, so a `dirty`
 * sheet asks first and a `busy` one stays open. `onLeave` runs in place of
 * closing, for a Back button that drops the form but keeps the sheet.
 */
export function SheetCancel({
  size,
  onLeave,
  children = 'Cancel',
}: {
  readonly size?: BtnSize | undefined;
  readonly onLeave?: (() => void) | undefined;
  readonly children?: ReactNode;
}) {
  const sheet = useContext(SheetCloseContext);
  return (
    <Btn
      variant="quiet"
      {...(size ? { size } : {})}
      onClick={() => sheet?.close(onLeave)}
      disabled={!sheet || sheet.busy}
    >
      {children}
    </Btn>
  );
}

const SHEET_WIDE_KEY = 'lb:sheet-wide';

function readSheetWide(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(SHEET_WIDE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * A side panel. Give it `dirty` when it holds a form: Escape, the backdrop, the
 * close icon and `SheetCancel` then ask before the edits are dropped. `busy`
 * keeps it open while a save runs.
 */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  footer,
  loading = false,
  dirty = false,
  discardBody,
  busy = false,
  restoreFocusTo,
  children,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly footer?: ReactNode;
  /** Subtle top-edge progress bar while saving or refreshing panel content. */
  readonly loading?: boolean | undefined;
  /** The form inside has edits that are not saved. */
  readonly dirty?: boolean | undefined;
  /** What the "Discard changes?" question says is lost. */
  readonly discardBody?: string | undefined;
  /** A save is running: closing waits for it. */
  readonly busy?: boolean | undefined;
  /** Focus lands here on close when the trigger is gone or disabled. */
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  readonly children: ReactNode;
}) {
  const id = useId();
  const [wide, setWide] = useState<boolean>(readSheetWide);
  const { guard, prompt } = useUnsavedChanges(open && dirty, {
    body: discardBody,
    cancelLabel: 'Keep editing',
  });
  const close = useCallback(
    (leave?: () => void) => {
      if (!busy) guard(leave ?? onClose);
    },
    [busy, guard, onClose],
  );
  const closing = useMemo(() => ({ close, busy }), [close, busy]);
  const toggleWide = () => {
    const next = !wide;
    setWide(next);
    try {
      window.localStorage.setItem(SHEET_WIDE_KEY, next ? '1' : '0');
    } catch {
      // The width control also works without storage.
    }
  };

  return (
    <SheetCloseContext.Provider value={closing}>
      <Overlay
        open={open}
        onClose={() => close()}
        labelledBy={id}
        describedBy={subtitle ? `${id}-subtitle` : undefined}
        restoreFocusTo={restoreFocusTo}
        className={cn(
          'erp-sheet ms-auto h-full w-full border-s border-edge transition-[max-width] duration-150 motion-reduce:transition-none',
          wide ? 'max-w-[min(56rem,100vw)]' : 'max-w-[min(34rem,100vw)]',
        )}
      >
        <header className="flex max-h-[32dvh] shrink-0 items-start gap-2 overflow-auto border-b border-edge px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 id={id} className={cn(chromeText.title, 'wrap-anywhere')}>
              {title}
            </h2>
            {subtitle && (
              <p
                id={`${id}-subtitle`}
                className={cn(chromeText.xs, 'mt-1 wrap-anywhere text-ink2')}
              >
                {subtitle}
              </p>
            )}
          </div>
          <div className="sticky top-0 flex shrink-0 items-center gap-0.5">
            <button
              tabIndex={0}
              type="button"
              onClick={toggleWide}
              aria-pressed={wide}
              aria-label={wide ? 'Compact panel width' : 'Expand panel width'}
              title={wide ? 'Compact panel width' : 'Expand panel width'}
              className={cn(
                'hidden size-7 place-items-center text-ink3 hover:bg-panel hover:text-ink sm:grid pointer-coarse:size-11',
                RADIUS_CTRL,
                focusRing,
              )}
            >
              {wide ? (
                <Minimize2Icon className="size-3.5" aria-hidden="true" />
              ) : (
                <Maximize2Icon className="size-3.5" aria-hidden="true" />
              )}
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => close()}
              aria-label="Close panel"
              className={cn(
                'grid size-7 place-items-center text-ink3 hover:bg-panel hover:text-ink pointer-coarse:size-11',
                RADIUS_CTRL,
                focusRing,
              )}
            >
              <XIcon className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </header>
        <LoadingLine loading={loading} label="Loading panel" className="-mt-px" />
        <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {children}
        </div>
        {footer && (
          <footer className="flex max-h-[40dvh] shrink-0 flex-wrap items-center justify-end gap-2 overflow-auto border-t border-edge bg-surface-75 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
            {footer}
          </footer>
        )}
      </Overlay>
      {prompt}
    </SheetCloseContext.Provider>
  );
}
