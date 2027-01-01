/**
 * Supabase Studio slide-over Sheet drawer extracted from SectionedDialog.tsx.
 */
import { Maximize2Icon, Minimize2Icon } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from './cn';
import {
  DialogDiscardBar,
  DialogShortcutHint,
  DialogTemplateToggle,
  useDialogSubmitShortcut,
} from './DialogStudio';
import { DialogFooter, DialogHeader } from './DialogChrome';
import { focusRing, RADIUS_CTRL } from './typography';
import { useBodyScrollLock } from './useBodyScrollLock';
import { useFocusTrap } from './useFocusTrap';

export type SidePanelSize = 'small' | 'medium' | 'large' | 'xlarge';

const SIDE_PANEL_SIZE: Record<SidePanelSize, string> = {
  small: 'max-w-[24rem]',
  medium: 'max-w-[32rem]',
  large: 'max-w-[44rem]',
  xlarge: 'max-w-[58rem]',
};

export interface SidePanelProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly leading?: ReactNode;
  readonly headerActions?: ReactNode;
  /** Optional flush tab bar rendered sticky directly below the header (e.g. `DialogStepTabs`). */
  readonly tabs?: ReactNode;
  /** Changing this value scrolls the panel body back to the top (e.g. active tab id). */
  readonly scrollResetKey?: unknown;
  readonly side?: 'right' | 'left' | undefined;
  readonly size?: SidePanelSize | undefined;
  readonly expandable?: boolean | undefined;
  readonly defaultExpanded?: boolean | undefined;
  /** Optional collapsible side-by-side rail (e.g. searchable `DialogTemplateRail`). */
  readonly sideRail?: ReactNode;
  readonly sideRailOpen?: boolean | undefined;
  readonly defaultSideRailOpen?: boolean | undefined;
  readonly onSideRailOpenChange?: ((open: boolean) => void) | undefined;
  readonly sideRailToggleLabel?: string | undefined;
  readonly sideRailCount?: number | undefined;
  readonly sideRailClassName?: string | undefined;
  readonly footer?: ReactNode;
  readonly shortcutHint?: ReactNode;
  /** When true, dismiss attempts show an inline discard bar instead of closing immediately. */
  readonly dirty?: boolean | undefined;
  readonly busy?: boolean | undefined;
  readonly discardMessage?: ReactNode;
  readonly discardKeepLabel?: string | undefined;
  readonly discardConfirmLabel?: string | undefined;
  readonly onSubmitShortcut?: (() => void) | undefined;
  readonly closeOnBackdrop?: boolean | undefined;
  readonly closeOnEscape?: boolean | undefined;
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  readonly className?: string | undefined;
  readonly bodyClassName?: string | undefined;
  readonly children: ReactNode;
}

/** Supabase Studio slide-over drawer with sticky header, optional template rail, expand toggle, inline dirty guard, and pinned footer. */
export function SidePanel({
  open,
  onClose,
  title,
  description,
  leading,
  headerActions,
  tabs,
  scrollResetKey,
  side = 'right',
  size = 'medium',
  expandable = false,
  defaultExpanded = false,
  sideRail,
  sideRailOpen: controlledRailOpen,
  defaultSideRailOpen = true,
  onSideRailOpenChange,
  sideRailToggleLabel = 'Templates',
  sideRailCount,
  sideRailClassName,
  footer,
  shortcutHint,
  dirty = false,
  busy = false,
  discardMessage,
  discardKeepLabel,
  discardConfirmLabel,
  onSubmitShortcut,
  closeOnBackdrop = true,
  closeOnEscape = true,
  restoreFocusTo,
  className,
  bodyClassName,
  children,
}: SidePanelProps) {
  const titleId = useId();
  const descriptionId = useId();
  const railId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [uncontrolledRailOpen, setUncontrolledRailOpen] = useState(defaultSideRailOpen);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  const railOpen = controlledRailOpen ?? uncontrolledRailOpen;
  const showRail = Boolean(sideRail) && railOpen;
  const toggleRail = () => {
    const next = !railOpen;
    if (controlledRailOpen === undefined) setUncontrolledRailOpen(next);
    onSideRailOpenChange?.(next);
  };

  useEffect(() => {
    if (!open || !dirty) setConfirmingDiscard(false);
  }, [open, dirty]);

  useEffect(() => {
    if (scrollResetKey !== undefined && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [scrollResetKey]);

  const requestClose = useCallback(() => {
    if (busy) return;
    if (dirty) {
      setConfirmingDiscard((showing) => !showing);
      return;
    }
    onClose();
  }, [busy, dirty, onClose]);

  const handleSubmitKey = useDialogSubmitShortcut(onSubmitShortcut, { disabled: busy });

  useFocusTrap(open, panelRef, {
    ...(closeOnEscape ? { onEscape: requestClose } : {}),
    ...(restoreFocusTo ? { fallbackFocusRef: restoreFocusTo } : {}),
  });
  useBodyScrollLock(open);

  if (!open || typeof document === 'undefined') return null;

  const widthClass = showRail
    ? size === 'large' || size === 'xlarge'
      ? 'max-w-[min(72rem,100vw)]'
      : 'max-w-[min(68rem,100vw)]'
    : expanded
      ? 'max-w-[min(60rem,100vw)]'
      : SIDE_PANEL_SIZE[size];

  return createPortal(
    <div
      data-slot="side-panel-overlay"
      className={cn(
        'fixed inset-0 z-[var(--z-modal,100)] flex',
        side === 'left' ? 'justify-start' : 'justify-end',
      )}
    >
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        onClick={closeOnBackdrop ? requestClose : undefined}
        className="absolute inset-0 cursor-default bg-[color:color-mix(in_srgb,var(--bg)_62%,transparent)] backdrop-blur-[1px] motion-safe:animate-fade-in"
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        data-slot="side-panel"
        data-side={side}
        onKeyDown={onSubmitShortcut ? handleSubmitKey : undefined}
        className={cn(
          'relative flex h-full w-full flex-col bg-studio text-ink shadow-xl overscroll-contain transition-[max-width] duration-200 motion-reduce:transition-none md:flex-row',
          side === 'left'
            ? 'border-e border-border-default motion-safe:animate-sheet-in-left'
            : 'border-s border-border-default motion-safe:animate-sheet-in-right',
          widthClass,
          className,
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <DialogHeader
            id={titleId}
            title={title}
            description={description}
            descriptionId={description ? descriptionId : undefined}
            leading={leading}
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
                    className={cn(
                      focusRing,
                      RADIUS_CTRL,
                      'hidden size-7 shrink-0 place-items-center text-ink3 transition-colors hover:bg-panel2 hover:text-ink active:scale-[0.95] sm:grid pointer-coarse:size-11',
                    )}
                  >
                    {expanded ? (
                      <Minimize2Icon className="size-3.5" aria-hidden="true" />
                    ) : (
                      <Maximize2Icon className="size-3.5" aria-hidden="true" />
                    )}
                  </button>
                ) : null}
              </>
            }
            onClose={busy ? undefined : requestClose}
            closeLabel="Close panel"
            className="bg-surface-100"
          />
          {tabs}
          <div
            ref={bodyRef}
            data-slot="side-panel-body"
            className={cn('min-h-0 flex-1 overflow-y-auto px-4 py-4', bodyClassName)}
          >
            {children}
          </div>
          {confirmingDiscard ? (
            <DialogDiscardBar
              message={discardMessage}
              keepLabel={discardKeepLabel}
              discardLabel={discardConfirmLabel}
              onKeepEditing={() => setConfirmingDiscard(false)}
              onDiscard={() => {
                setConfirmingDiscard(false);
                onClose();
              }}
            />
          ) : footer ? (
            <DialogFooter className="pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              {shortcutHint !== undefined ? (
                shortcutHint ? (
                  <div className="me-auto flex min-w-0 items-center gap-2">{shortcutHint}</div>
                ) : null
              ) : onSubmitShortcut ? (
                <DialogShortcutHint className="me-auto" />
              ) : null}
              {footer}
            </DialogFooter>
          ) : null}
        </div>
        {showRail ? (
          <div
            id={railId}
            data-slot="side-panel-rail"
            className={cn(
              'flex min-h-0 max-h-[38dvh] w-full shrink-0 flex-col border-t border-edge md:max-h-none md:w-[20rem] md:border-s md:border-t-0',
              sideRailClassName,
            )}
          >
            {sideRail}
          </div>
        ) : null}
      </aside>
    </div>,
    document.body,
  );
}
