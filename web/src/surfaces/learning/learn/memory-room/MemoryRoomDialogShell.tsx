import './memory-room-dialog-shell.css';

import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type HTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { Maximize2Icon, Minimize2Icon, MonitorUpIcon, XIcon } from 'lucide-react';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useMemoryRoomPresentation } from './useMemoryRoomPresentation';

export type MemoryRoomDialogVariant = 'corner' | 'dialog' | 'gallery';
export type MemoryRoomDialogMode = 'notice' | 'modal';

export type MemoryRoomDialogContext = Readonly<{
  expanded: boolean;
  nativeFullscreen: boolean;
  showExpandedContent: boolean;
}>;

type MemoryRoomDialogSlot = ReactNode | ((context: MemoryRoomDialogContext) => ReactNode);

type MemoryRoomDialogPanelProps = Omit<
  HTMLAttributes<HTMLDivElement>,
  'children' | 'className' | 'role'
> & {
  [attribute: `data-${string}`]: string | number | undefined;
};

function renderSlot(slot: MemoryRoomDialogSlot | undefined, context: MemoryRoomDialogContext) {
  return typeof slot === 'function' ? slot(context) : slot;
}

function isVerticallyScrollable(element: HTMLElement): boolean {
  if (element.scrollHeight <= element.clientHeight) return false;
  const style = getComputedStyle(element);
  const overflowY = style.overflowY || style.overflow;
  return overflowY !== 'hidden' && overflowY !== 'clip';
}

function findScrollablePrimary(primary: HTMLElement | null): HTMLElement | null {
  if (!primary) return null;
  if (isVerticallyScrollable(primary)) return primary;
  const child = primary.firstElementChild;
  if (child instanceof HTMLElement && isVerticallyScrollable(child)) return child;
  return null;
}

export function MemoryRoomDialogShell({
  open,
  onClose,
  header,
  actions,
  children,
  expandedContent,
  labelledBy,
  describedBy,
  ariaLabel,
  closeLabel = 'Close memory room',
  expandLabel = 'Expand memory room',
  collapseLabel = 'Return memory room to compact view',
  variant = 'dialog',
  mode = 'modal',
  className = '',
  scrimClassName = '',
  scrimTestId,
  panelRef: suppliedPanelRef,
  panelProps,
  dismissOnScrim = true,
  onPresentationChange,
  nativeFullscreen = true,
  beforeEscape,
}: Readonly<{
  open: boolean;
  onClose: () => void;
  header: MemoryRoomDialogSlot;
  actions?: MemoryRoomDialogSlot;
  children: MemoryRoomDialogSlot;
  expandedContent?: MemoryRoomDialogSlot;
  labelledBy?: string;
  describedBy?: string;
  ariaLabel?: string;
  closeLabel?: string;
  /** Accessible names for the expand toggle, for hosts that are not a room. */
  expandLabel?: string;
  collapseLabel?: string;
  variant?: MemoryRoomDialogVariant;
  mode?: MemoryRoomDialogMode;
  className?: string;
  scrimClassName?: string;
  scrimTestId?: string;
  panelRef?: RefObject<HTMLDivElement | null>;
  panelProps?: MemoryRoomDialogPanelProps;
  dismissOnScrim?: boolean;
  onPresentationChange?: (context: MemoryRoomDialogContext) => void;
  /** False for a host that offers its own way to fill the screen. */
  nativeFullscreen?: boolean;
  /**
   * Consulted before Escape collapses or closes; return true to consume the
   * key (a host with a pinned cue lets go of the cue first).
   */
  beforeEscape?: () => boolean;
}>) {
  const internalPanelRef = useRef<HTMLDivElement>(null);
  const panelRef = suppliedPanelRef ?? internalPanelRef;
  const primaryRef = useRef<HTMLDivElement>(null);
  const expandedRef = useRef<HTMLElement>(null);
  const presentation = useMemoryRoomPresentation(panelRef, open);
  const blocking = mode === 'modal' || presentation.showExpandedContent;

  const context: MemoryRoomDialogContext = {
    expanded: presentation.expanded,
    nativeFullscreen: presentation.nativeFullscreen,
    showExpandedContent: presentation.showExpandedContent,
  };

  useEffect(() => {
    onPresentationChange?.({
      expanded: presentation.expanded,
      nativeFullscreen: presentation.nativeFullscreen,
      showExpandedContent: presentation.showExpandedContent,
    });
  }, [
    onPresentationChange,
    presentation.expanded,
    presentation.nativeFullscreen,
    presentation.showExpandedContent,
  ]);

  const collapse = useCallback(() => {
    if (presentation.nativeFullscreen) {
      void presentation.exitNativeFullscreen().finally(() => presentation.setExpanded(false));
      return;
    }
    presentation.setExpanded(false);
  }, [presentation]);

  const closeDialog = useCallback(() => {
    if (presentation.nativeFullscreen) {
      void presentation.exitNativeFullscreen().finally(onClose);
      return;
    }
    onClose();
  }, [onClose, presentation]);

  const beforeEscapeRef = useRef(beforeEscape);
  beforeEscapeRef.current = beforeEscape;
  const handleEscape = useCallback(() => {
    if (beforeEscapeRef.current?.()) return;
    if (presentation.showExpandedContent) collapse();
    else closeDialog();
  }, [closeDialog, collapse, presentation.showExpandedContent]);

  // Declared before useFocusTrap so this cleanup (which clears `inert`) runs
  // first: focusing a trigger still inside an inert subtree is a no-op, and
  // removing `inert` afterwards does not retroactively apply the focus.
  useEffect(() => {
    if (!open || !blocking || typeof document === 'undefined') return;
    const appRoot = document.getElementById('root');
    if (!appRoot) return;
    const previousAriaHidden = appRoot.getAttribute('aria-hidden');
    const wasInert = appRoot.hasAttribute('inert');
    appRoot.setAttribute('aria-hidden', 'true');
    appRoot.setAttribute('inert', '');
    return () => {
      if (previousAriaHidden === null) appRoot.removeAttribute('aria-hidden');
      else appRoot.setAttribute('aria-hidden', previousAriaHidden);
      if (!wasInert) appRoot.removeAttribute('inert');
    };
  }, [blocking, open]);

  useFocusTrap(open && blocking, panelRef, {
    onEscape: handleEscape,
    initialFocusSelector: '[data-memory-room-close]',
  });
  useBodyScrollLock(open && blocking);

  useEffect(() => {
    if (!open || blocking || !dismissOnScrim || typeof document === 'undefined') return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || panelRef.current?.contains(event.target)) return;
      onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [blocking, dismissOnScrim, onClose, open, panelRef]);

  const panelOnKeyDown = panelProps?.onKeyDown;
  const handlePanelKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      panelOnKeyDown?.(event);
      if (event.defaultPrevented) return;
      if (
        (event.key !== 'PageDown' && event.key !== 'PageUp') ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      ) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Node)) return;
      // Preserve native keyboard scrolling when focus is already inside a pane
      // or an editable form control.
      if (primaryRef.current?.contains(target) || expandedRef.current?.contains(target)) return;
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      const scroller = findScrollablePrimary(primaryRef.current);
      if (!scroller) return;
      event.preventDefault();
      const direction = event.key === 'PageDown' ? 1 : -1;
      const step = Math.max(120, Math.round(scroller.clientHeight * 0.85));
      if (typeof scroller.scrollBy === 'function') {
        scroller.scrollBy({ top: direction * step });
      } else {
        scroller.scrollTop += direction * step;
      }
    },
    [panelOnKeyDown],
  );

  if (!open || typeof document === 'undefined') return null;

  const presentationName = presentation.showExpandedContent ? 'expanded' : 'compact';
  const hasExpandedContent = expandedContent !== undefined && expandedContent !== null;

  return createPortal(
    <div
      className={`memory-room-dialog-shell__scrim ${scrimClassName}`.trim()}
      data-shell-variant={variant}
      data-shell-mode={blocking ? 'modal' : 'notice'}
      data-presentation={presentationName}
      data-testid={scrimTestId}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => {
        event.stopPropagation();
        if (!dismissOnScrim || event.target !== event.currentTarget) return;
        if (presentation.showExpandedContent) collapse();
        else onClose();
      }}
    >
      <div
        {...panelProps}
        ref={panelRef as RefObject<HTMLDivElement | null>}
        className={`memory-room-dialog-shell ${className}`.trim()}
        onKeyDown={handlePanelKeyDown}
        role="dialog"
        aria-modal={blocking ? 'true' : undefined}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-label={ariaLabel}
        data-memory-room-dialog-shell
        data-presentation={presentationName}
        data-native-fullscreen={presentation.nativeFullscreen ? 'true' : 'false'}
        data-has-expanded-content={hasExpandedContent ? 'true' : 'false'}
      >
        <header className="memory-room-dialog-shell__chrome">
          <div className="memory-room-dialog-shell__heading">{renderSlot(header, context)}</div>
          <div className="memory-room-dialog-shell__actions">
            {renderSlot(actions, context)}
            <button
              tabIndex={0}
              type="button"
              className="memory-room-dialog-shell__control"
              aria-label={presentation.showExpandedContent ? collapseLabel : expandLabel}
              aria-pressed={presentation.showExpandedContent}
              onClick={() => {
                if (presentation.showExpandedContent) collapse();
                else presentation.setExpanded(true);
              }}
            >
              {presentation.showExpandedContent ? (
                <Minimize2Icon aria-hidden="true" />
              ) : (
                <Maximize2Icon aria-hidden="true" />
              )}
            </button>
            {nativeFullscreen ? (
              <button
                tabIndex={0}
                type="button"
                className="memory-room-dialog-shell__control"
                aria-label={
                  presentation.nativeFullscreen
                    ? 'Exit computer fullscreen'
                    : 'Use computer fullscreen'
                }
                aria-pressed={presentation.nativeFullscreen}
                title="Let this dialog use the whole computer screen"
                onClick={presentation.toggleNativeFullscreen}
              >
                <MonitorUpIcon aria-hidden="true" />
              </button>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              className="memory-room-dialog-shell__control memory-room-dialog-shell__close"
              data-memory-room-close
              aria-label={closeLabel}
              onClick={closeDialog}
            >
              <XIcon aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="memory-room-dialog-shell__body">
          <div ref={primaryRef} className="memory-room-dialog-shell__primary">
            {renderSlot(children, context)}
          </div>
          {presentation.showExpandedContent && hasExpandedContent ? (
            <aside
              ref={expandedRef}
              className="memory-room-dialog-shell__expanded"
              aria-label="Memory room details"
            >
              {renderSlot(expandedContent, context)}
            </aside>
          ) : null}
        </div>

        {presentation.fullscreenMessage ? (
          <p className="memory-room-dialog-shell__status" role="status">
            {presentation.fullscreenMessage}
          </p>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
