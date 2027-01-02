import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { Maximize2Icon, Minimize2Icon, XIcon } from 'lucide-react';
import {
  DialogShortcutHint,
  DialogTemplateToggle,
  useDialogSubmitShortcut,
} from '@linearbits/design/ui/DialogStudio';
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

function readStorageFlag(key: string, fallback: boolean): boolean {
  try {
    const stored = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
    return stored === null ? fallback : stored === '1';
  } catch {
    // Storage may be unavailable in private browsing or sandboxed iframes.
    return fallback;
  }
}

function writeStorageFlag(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // The control also works without persistent storage.
  }
}

function readSheetWide(): boolean {
  return readStorageFlag(SHEET_WIDE_KEY, false);
}

export type SheetSize = 'md' | 'lg' | 'xl';

const SHEET_SIZE_WIDTH: Record<
  SheetSize,
  { readonly base: string; readonly wide: string; readonly rail: string }
> = {
  md: {
    base: 'max-w-[min(34rem,100vw)]',
    wide: 'max-w-[min(56rem,100vw)]',
    rail: 'max-w-[min(68rem,100vw)]',
  },
  lg: {
    base: 'max-w-[min(52rem,100vw)]',
    wide: 'max-w-[min(64rem,100vw)]',
    rail: 'max-w-[min(72rem,100vw)]',
  },
  xl: {
    base: 'max-w-[min(62rem,100vw)]',
    wide: 'max-w-[min(72rem,100vw)]',
    rail: 'max-w-[min(78rem,100vw)]',
  },
};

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
  leading,
  headerActions,
  tabs,
  scrollResetKey,
  footer,
  shortcutHint,
  size = 'md',
  sideRail,
  sideRailOpen: controlledRailOpen,
  defaultSideRailOpen = true,
  onSideRailOpenChange,
  sideRailToggleLabel = 'Templates',
  sideRailCount,
  sideRailPersistKey,
  onSubmitShortcut,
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
  readonly leading?: ReactNode;
  readonly headerActions?: ReactNode;
  /** Optional flush tab bar rendered sticky directly below the header (e.g. `DialogStepTabs`). */
  readonly tabs?: ReactNode;
  /** Changing this value scrolls the sheet body back to the top (e.g. active tab id). */
  readonly scrollResetKey?: unknown;
  readonly footer?: ReactNode;
  readonly shortcutHint?: ReactNode;
  /** Base panel width preset (`md` = 34rem, `lg` = 52rem, `xl` = 62rem). */
  readonly size?: SheetSize | undefined;
  /** Optional collapsible side-by-side rail (e.g. searchable `DialogTemplateRail`). */
  readonly sideRail?: ReactNode;
  readonly sideRailOpen?: boolean | undefined;
  readonly defaultSideRailOpen?: boolean | undefined;
  readonly onSideRailOpenChange?: ((open: boolean) => void) | undefined;
  readonly sideRailToggleLabel?: string | undefined;
  readonly sideRailCount?: number | undefined;
  readonly sideRailPersistKey?: string | undefined;
  /** Triggered by `⌘/Ctrl+Enter` or `⌘/Ctrl+S` (IME-safe). */
  readonly onSubmitShortcut?: (() => void) | undefined;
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
  const railId = useId();
  const [storedWide, setStoredWide] = useState<boolean>(readSheetWide);
  const [sizedWide, setSizedWide] = useState(false);
  const wide = size === 'md' ? storedWide : sizedWide;
  const [uncontrolledRailOpen, setUncontrolledRailOpen] = useState<boolean>(() => {
    if (!sideRailPersistKey) return defaultSideRailOpen;
    return readStorageFlag(sideRailPersistKey, defaultSideRailOpen);
  });
  const railOpen = controlledRailOpen ?? uncontrolledRailOpen;
  const showRail = Boolean(sideRail) && railOpen;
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
  const contentRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollResetKey !== undefined && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [scrollResetKey]);
  const autoSubmit = useCallback(() => {
    if (onSubmitShortcut) {
      onSubmitShortcut();
      return;
    }
    const forms = contentRef.current?.querySelectorAll<HTMLFormElement>('form');
    if (forms?.length === 1) {
      forms[0]!.requestSubmit();
    }
  }, [onSubmitShortcut]);
  const handleSubmitKey = useDialogSubmitShortcut(autoSubmit, {
    allowSaveChord: Boolean(onSubmitShortcut),
    disabled: busy,
  });
  const toggleWide = () => {
    if (size === 'md') {
      const next = !storedWide;
      setStoredWide(next);
      writeStorageFlag(SHEET_WIDE_KEY, next);
    } else {
      setSizedWide((prev) => !prev);
    }
  };
  const toggleRail = () => {
    const next = !railOpen;
    if (controlledRailOpen === undefined) setUncontrolledRailOpen(next);
    onSideRailOpenChange?.(next);
    if (sideRailPersistKey) writeStorageFlag(sideRailPersistKey, next);
  };
  const sizeWidths = SHEET_SIZE_WIDTH[size];

  return (
    <SheetCloseContext.Provider value={closing}>
      <Overlay
        open={open}
        onClose={() => close()}
        labelledBy={id}
        describedBy={subtitle ? `${id}-subtitle` : undefined}
        restoreFocusTo={restoreFocusTo}
        className={cn(
          'erp-sheet ms-auto h-full w-full flex-col border-s border-edge bg-overlay transition-[max-width] duration-150 motion-reduce:transition-none md:flex-row',
          showRail ? sizeWidths.rail : wide ? sizeWidths.wide : sizeWidths.base,
        )}
      >
        <div
          ref={contentRef}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          onKeyDown={handleSubmitKey}
        >
          <div className="relative shrink-0">
            <header className="flex max-h-[32dvh] items-start gap-2 overflow-auto border-b border-edge bg-overlay px-4 py-3">
              {leading ? <div className="shrink-0 self-center">{leading}</div> : null}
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
              <div className="sticky top-0 flex shrink-0 items-center gap-1">
                {headerActions}
                {sideRail ? (
                  <DialogTemplateToggle
                    open={railOpen}
                    onToggle={toggleRail}
                    label={sideRailToggleLabel}
                    controlsId={railId}
                    count={sideRailCount}
                  />
                ) : null}
                <button
                  tabIndex={0}
                  type="button"
                  onClick={toggleWide}
                  aria-pressed={wide}
                  aria-label={wide ? 'Compact panel width' : 'Expand panel width'}
                  title={wide ? 'Compact panel width' : 'Expand panel width'}
                  className={cn(
                    'hidden size-7 place-items-center text-ink3 transition-colors hover:bg-panel2 hover:text-ink active:scale-[0.95] sm:grid pointer-coarse:size-11',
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
                    'grid size-7 place-items-center text-ink3 transition-colors hover:bg-panel2 hover:text-ink active:scale-[0.95] pointer-coarse:size-11',
                    RADIUS_CTRL,
                    focusRing,
                  )}
                >
                  <XIcon className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </header>
            <LoadingLine
              loading={loading}
              label="Loading panel"
              className="absolute inset-x-0 bottom-0 z-20"
            />
          </div>
          {tabs}
          <div
            ref={bodyRef}
            className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5"
          >
            {children}
          </div>
          {footer && (
            <footer className="flex max-h-[40dvh] shrink-0 flex-wrap items-center justify-end gap-2 overflow-auto border-t border-edge bg-surface-75 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              {shortcutHint !== undefined ? (
                shortcutHint ? (
                  <div className="me-auto flex min-w-0 items-center gap-2">{shortcutHint}</div>
                ) : null
              ) : onSubmitShortcut ? (
                <DialogShortcutHint className="me-auto" />
              ) : null}
              {footer}
            </footer>
          )}
        </div>
        {showRail ? (
          <div
            id={railId}
            data-slot="sheet-side-rail"
            className="flex min-h-0 max-h-[38dvh] w-full shrink-0 flex-col border-t border-edge md:max-h-none md:w-[20rem] md:border-s md:border-t-0"
          >
            {sideRail}
          </div>
        ) : null}
      </Overlay>
      {prompt}
    </SheetCloseContext.Provider>
  );
}
