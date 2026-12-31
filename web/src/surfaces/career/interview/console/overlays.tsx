/**
 * Console overlay primitives — one popover, one modal dialog, one side sheet.
 * Every console menu/dialog builds on these three so dismiss behavior, z-order,
 * and styling stay identical everywhere. All three move focus in on open, trap
 * Tab, and restore focus on close (useFocusTrap); Escape is layered so a single
 * keypress only ever dismisses the topmost overlay.
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { createPortal } from 'react-dom';
import { Maximize2Icon, Minimize2Icon, XIcon, type LucideIcon } from 'lucide-react';
import {
  DialogShortcutHint,
  DialogTemplateToggle,
  useDialogSubmitShortcut,
} from '@linearbits/design/ui/DialogStudio';
import { ShadowScrollArea } from '@linearbits/design/ui/ChromePolish';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { chromeText } from '@/shell/chromeUi';

/**
 * Layered Escape — a single capture-phase listener dismisses only the topmost
 * open overlay, so a popover opened inside a dialog closes the popover first
 * (one Escape, one layer). This replaces per-overlay stopPropagation, which
 * could not order sibling listeners, and neutralizes lower Escape handlers
 * (including the anchored-popover hook's own) while any overlay is open.
 */
interface EscapeStackService {
  readonly stack: Array<() => void>;
  bound: boolean;
  onDocEscape: (e: KeyboardEvent) => void;
}

const ESCAPE_STACK_TOKEN = createRuntimeToken<EscapeStackService>('career/console-escape-stack');

function createEscapeStackService(runtime: AppRuntime): EscapeStackService {
  const stack: Array<() => void> = [];
  const service: EscapeStackService = {
    stack,
    bound: false,
    onDocEscape(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229 || stack.length === 0) return;
      // A search box with text in it takes the first Escape to clear itself.
      const { target } = e;
      if (target instanceof HTMLInputElement && target.type === 'search' && target.value) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      stack[stack.length - 1]!();
    },
  };
  onAccountDeparture(runtime, () => {
    stack.length = 0;
    if (service.bound) {
      document.removeEventListener('keydown', service.onDocEscape, true);
      service.bound = false;
    }
  });
  return service;
}

/**
 * Exported for a shared dialog opened over a console sheet: without its own
 * layer, Escape would close the sheet underneath instead.
 */
export function useLayeredEscape(open: boolean, onClose: () => void) {
  const runtime = useAppRuntime();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const service = runtime.get(ESCAPE_STACK_TOKEN, createEscapeStackService);
    const entry = () => onCloseRef.current();
    service.stack.push(entry);
    if (!service.bound) {
      document.addEventListener('keydown', service.onDocEscape, true);
      service.bound = true;
    }
    return () => {
      const i = service.stack.indexOf(entry);
      if (i >= 0) service.stack.splice(i, 1);
      if (service.stack.length === 0 && service.bound) {
        document.removeEventListener('keydown', service.onDocEscape, true);
        service.bound = false;
      }
    };
  }, [open, runtime]);
}

/**
 * Anchored popover portalled to document.body.
 * Render next to the trigger inside a `relative` wrapper — the wrapper is the
 * anchor for positioning and outside-click dismiss.
 */
export function ConsolePopover({
  open,
  onClose,
  align = 'right',
  width = 'w-64',
  label,
  children,
  className,
  anchorRef: customAnchorRef,
}: {
  open: boolean;
  onClose: () => void;
  align?: 'left' | 'right' | 'center';
  width?: string;
  label: string;
  children: ReactNode;
  className?: string;
  anchorRef?: RefObject<HTMLElement | null>;
}) {
  const markerRef = useRef<HTMLSpanElement>(null);
  const internalAnchorRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (!customAnchorRef) {
      internalAnchorRef.current = markerRef.current?.parentElement ?? null;
    }
  }, [open, customAnchorRef]);

  const activeAnchorRef = customAnchorRef ?? internalAnchorRef;

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose,
    align,
    anchorRef: activeAnchorRef as RefObject<HTMLElement | null>,
    gap: 6,
  });

  useLayeredEscape(open, onClose);
  useFocusTrap(open, panelRef);

  return (
    <>
      <span
        ref={markerRef}
        aria-hidden
        className="pointer-events-none absolute top-full left-0 h-0 w-0"
      />
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={label}
            style={panelStyle}
            className={cn(
              'console-popover fixed z-[80] rounded-theme border border-border bg-card p-2.5 shadow-theme-md',
              width,
              !pos && 'invisible',
              className,
            )}
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}

interface OverlayHeaderProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  titleId: string;
  actions?: ReactNode;
  onClose: () => void;
}

function OverlayHeader({
  icon: Icon,
  title,
  description,
  titleId,
  actions,
  onClose,
}: OverlayHeaderProps) {
  return (
    <header className="flex shrink-0 items-center gap-2.5 border-b border-border px-4 py-2.5">
      {Icon ? (
        <span className="grid size-7 shrink-0 place-items-center rounded-[var(--studio-control,6px)] border border-border bg-surface-75 text-accent">
          <Icon className="h-3.5 w-3.5" />
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <h2 id={titleId} className={cn('font-semibold text-ink', chromeText.base)}>
          {title}
        </h2>
        {description ? (
          <p className={cn('truncate text-muted-foreground', chromeText.xs)}>{description}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {actions}
        <button
          tabIndex={0}
          type="button"
          onClick={onClose}
          aria-label={`Close ${title}`}
          className="grid size-7 shrink-0 place-items-center rounded-[var(--studio-control,6px)] text-muted-foreground transition-colors hover:bg-muted hover:text-ink active:scale-[0.95] pointer-coarse:size-11"
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}

/** Centered modal dialog with scrim — confirmations and small focused tasks. */
export function ConsoleDialog({
  open,
  onClose,
  icon,
  title,
  description,
  headerActions,
  children,
  footer,
  shortcutHint,
  width = 'max-w-md',
  sideRail,
  sideRailOpen: controlledRailOpen,
  defaultSideRailOpen = false,
  onSideRailOpenChange,
  sideRailToggleLabel = 'Templates',
  sideRailCount,
  onSubmitShortcut,
  initialFocusSelector,
}: {
  open: boolean;
  onClose: () => void;
  icon?: LucideIcon;
  title: string;
  description?: string;
  headerActions?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  shortcutHint?: ReactNode;
  width?: string;
  sideRail?: ReactNode;
  sideRailOpen?: boolean;
  defaultSideRailOpen?: boolean;
  onSideRailOpenChange?: (open: boolean) => void;
  sideRailToggleLabel?: string;
  sideRailCount?: number;
  onSubmitShortcut?: () => void;
  /** Selector inside the dialog to focus on open (e.g. a safe, non-destructive button). */
  initialFocusSelector?: string;
}) {
  const titleId = useId();
  const railId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [uncontrolledRailOpen, setUncontrolledRailOpen] = useState(defaultSideRailOpen);
  const railOpen = controlledRailOpen ?? uncontrolledRailOpen;
  const showRail = Boolean(sideRail) && railOpen;
  const toggleRail = () => {
    const next = !railOpen;
    if (controlledRailOpen === undefined) setUncontrolledRailOpen(next);
    onSideRailOpenChange?.(next);
  };
  const submitFormOrHandler = useCallback(() => {
    if (onSubmitShortcut) {
      onSubmitShortcut();
      return;
    }
    const forms = panelRef.current?.querySelectorAll<HTMLFormElement>('form');
    if (forms?.length === 1) forms[0]!.requestSubmit();
  }, [onSubmitShortcut]);
  const handleSubmitKey = useDialogSubmitShortcut(submitFormOrHandler, {
    allowSaveChord: Boolean(onSubmitShortcut),
  });
  useLayeredEscape(open, onClose);
  useFocusTrap(open, panelRef, initialFocusSelector ? { initialFocusSelector } : undefined);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="console-dialog-scrim fixed inset-0 z-[80] flex items-center justify-center bg-bg/60 p-2 backdrop-blur-sm motion-safe:animate-fade-in sm:p-4"
      onPointerDown={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={handleSubmitKey}
        className={cn(
          'console-dialog flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-[var(--radius)] border border-border bg-card shadow-theme-xl overscroll-contain motion-safe:animate-dialog-in md:flex-row',
          showRail ? 'max-w-[64rem]' : width,
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <OverlayHeader
            {...(icon ? { icon } : {})}
            title={title}
            {...(description ? { description } : {})}
            titleId={titleId}
            actions={
              <>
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
              </>
            }
            onClose={onClose}
          />
          {children ? (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
          ) : null}
          {footer ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-surface-75 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              {shortcutHint ? (
                <div className="me-auto flex min-w-0 items-center gap-2">{shortcutHint}</div>
              ) : onSubmitShortcut ? (
                <DialogShortcutHint className="me-auto" />
              ) : null}
              {footer}
            </div>
          ) : null}
        </div>
        {showRail ? (
          <div
            id={railId}
            className="flex min-h-0 max-h-[38dvh] w-full shrink-0 flex-col border-t border-border md:max-h-none md:w-[20rem] md:border-s md:border-t-0"
          >
            {sideRail}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/** Right-side sheet — settings, shortcut reference, and other browse surfaces. */
export function ConsoleSheet({
  open,
  onClose,
  icon,
  title,
  description,
  headerActions,
  children,
  footer,
  shortcutHint,
  width = 'w-[min(94vw,26rem)]',
  expandable = true,
  sideRail,
  sideRailOpen: controlledRailOpen,
  defaultSideRailOpen = false,
  onSideRailOpenChange,
  sideRailToggleLabel = 'Templates',
  sideRailCount,
  onSubmitShortcut,
}: {
  open: boolean;
  onClose: () => void;
  icon?: LucideIcon;
  title: string;
  description?: string;
  headerActions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  shortcutHint?: ReactNode;
  width?: string;
  expandable?: boolean;
  sideRail?: ReactNode;
  sideRailOpen?: boolean;
  defaultSideRailOpen?: boolean;
  onSideRailOpenChange?: (open: boolean) => void;
  sideRailToggleLabel?: string;
  sideRailCount?: number;
  onSubmitShortcut?: () => void;
}) {
  const titleId = useId();
  const railId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [uncontrolledRailOpen, setUncontrolledRailOpen] = useState(defaultSideRailOpen);
  const railOpen = controlledRailOpen ?? uncontrolledRailOpen;
  const showRail = Boolean(sideRail) && railOpen;
  const toggleRail = () => {
    const next = !railOpen;
    if (controlledRailOpen === undefined) setUncontrolledRailOpen(next);
    onSideRailOpenChange?.(next);
  };
  const submitFormOrHandler = useCallback(() => {
    if (onSubmitShortcut) {
      onSubmitShortcut();
      return;
    }
    const forms = panelRef.current?.querySelectorAll<HTMLFormElement>('form');
    if (forms?.length === 1) forms[0]!.requestSubmit();
  }, [onSubmitShortcut]);
  const handleSubmitKey = useDialogSubmitShortcut(submitFormOrHandler, {
    allowSaveChord: Boolean(onSubmitShortcut),
  });
  useLayeredEscape(open, onClose);
  useFocusTrap(open, panelRef);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="console-sheet-scrim fixed inset-0 z-[80] bg-bg/50 backdrop-blur-[2px] motion-safe:animate-fade-in"
      onPointerDown={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={handleSubmitKey}
        className={cn(
          'console-sheet console-sheet--in absolute inset-y-0 end-0 flex flex-col border-s border-border bg-card shadow-theme-xl transition-[width] duration-200 motion-reduce:transition-none md:flex-row',
          showRail ? 'w-[min(96vw,64rem)]' : expanded ? 'w-[min(96vw,54rem)]' : width,
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <OverlayHeader
            {...(icon ? { icon } : {})}
            title={title}
            {...(description ? { description } : {})}
            titleId={titleId}
            actions={
              <>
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
                {expandable ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    aria-pressed={expanded}
                    aria-label={expanded ? 'Compact panel width' : 'Expand panel width'}
                    title={expanded ? 'Compact panel width' : 'Expand panel width'}
                    className="hidden size-7 shrink-0 place-items-center rounded-[var(--studio-control,6px)] text-muted-foreground transition-colors hover:bg-muted hover:text-ink active:scale-[0.95] sm:grid"
                  >
                    {expanded ? (
                      <Minimize2Icon className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <Maximize2Icon className="h-3.5 w-3.5" aria-hidden />
                    )}
                  </button>
                ) : null}
              </>
            }
            onClose={onClose}
          />
          <ShadowScrollArea viewportClassName="p-4">{children}</ShadowScrollArea>
          {footer ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-surface-75 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              {shortcutHint ? (
                <div className="me-auto flex min-w-0 items-center gap-2">{shortcutHint}</div>
              ) : onSubmitShortcut ? (
                <DialogShortcutHint className="me-auto" />
              ) : null}
              {footer}
            </div>
          ) : null}
        </div>
        {showRail ? (
          <div
            id={railId}
            className="flex min-h-0 max-h-[38dvh] w-full shrink-0 flex-col border-t border-border md:max-h-none md:w-[20rem] md:border-s md:border-t-0"
          >
            {sideRail}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
