/**
 * Enlargeable — shows content in place and lets the reader lift it into a
 * large modal for more room, then drop it back where it was.
 *
 * The content is a render function, so it can adapt to the room it has (fill
 * the dialog, show more chrome). It remounts when it changes homes: state that
 * must survive the move belongs above this component or in a store. While the
 * content is up in the dialog, a placeholder holds its inline footprint so the
 * page underneath does not reflow.
 *
 * Place {@link EnlargeToggle} anywhere inside the content (usually its header);
 * it reads the nearest Enlargeable and flips between enlarge and restore.
 *
 * The dialog portals to <body>, outside any themed subtree the content sat in
 * (a book spread, a skin). The host's scoped custom properties ride along, so
 * the content looks the same in both homes, and it stacks above any layer the
 * host sits in (a modal). Inside a transient layer — a non-modal popover,
 * menu, or tooltip that dismisses on outside presses — the toggle stays
 * hidden: the dialog would sit outside that layer and dismiss it.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  type CSSProperties,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Maximize2Icon, Minimize2Icon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import './enlargeable.css';

type EnlargeableSize = 'lg' | 'xl' | 'full';

export interface EnlargeableState {
  enlarged: boolean;
  enlarge: () => void;
  restore: () => void;
  toggle: () => void;
}

interface EnlargeableContextValue extends EnlargeableState {
  /** Shared by both toggles so focus can return to the inline one. */
  toggleKey: string;
}

const EnlargeableContext = createContext<EnlargeableContextValue | null>(null);

/** Layers that close when focus or a press lands outside their own DOM. */
const TRANSIENT_LAYERS =
  '[role="dialog"]:not([aria-modal="true"]), [role="menu"], [role="tooltip"]';
/** The dialog layer's floor: `--z-modal` in `src/index.css`. */
const MODAL_Z = 100;

/** Above the highest stacking layer the host sits in, never below the modal floor. */
function layerAbove(host: Element): number {
  const view = host.ownerDocument.defaultView;
  let top = MODAL_Z - 1;
  for (let node = host.parentElement; node && view; node = node.parentElement) {
    const z = Number.parseInt(view.getComputedStyle(node).zIndex, 10);
    if (Number.isFinite(z)) top = Math.max(top, z);
  }
  return top + 1;
}

/** Custom properties `source` resolves differently from the document root. */
function scopedTokens(source: Element): CSSProperties {
  const view = source.ownerDocument.defaultView;
  if (!view) return {};
  const here = view.getComputedStyle(source);
  const root = view.getComputedStyle(source.ownerDocument.documentElement);
  const tokens: Record<string, string> = {};
  for (let i = 0; i < here.length; i++) {
    const name = here.item(i);
    if (!name.startsWith('--')) continue;
    const value = here.getPropertyValue(name);
    if (value !== root.getPropertyValue(name)) tokens[name] = value;
  }
  return tokens as CSSProperties;
}

/** The nearest enabled Enlargeable's state, or null outside one. */
export function useEnlargeable(): EnlargeableState | null {
  return useContext(EnlargeableContext);
}

export interface EnlargeableProps {
  /** Accessible name of the enlarged dialog. */
  label: string;
  children: (state: EnlargeableState) => ReactNode;
  /** False renders the content inline only; toggles inside it hide. */
  enabled?: boolean;
  /** Dialog footprint: `lg` reading width, `xl` workspace, `full` the viewport. */
  size?: EnlargeableSize;
  /** Focus this selector inside the dialog when it opens (first focusable otherwise). */
  initialFocusSelector?: string;
  /** Controlled open state; pair with `onEnlargedChange`. */
  enlarged?: boolean;
  onEnlargedChange?: (enlarged: boolean) => void;
  /** Replaces the default "open in a larger view" card left inline. */
  placeholder?: ReactNode;
  dialogClassName?: string;
}

export function Enlargeable({
  label,
  children,
  enabled = true,
  size = 'xl',
  initialFocusSelector,
  enlarged: controlled,
  onEnlargedChange,
  placeholder,
  dialogClassName,
}: EnlargeableProps) {
  const [uncontrolled, setUncontrolled] = useState(false);
  const [transient, setTransient] = useState(false);
  const available = enabled && !transient;
  const enlarged = available && (controlled ?? uncontrolled);
  const toggleKey = useId();
  const hostRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [footprint, setFootprint] = useState<number | null>(null);
  const [layer, setLayer] = useState<CSSProperties>({});

  useLayoutEffect(() => {
    setTransient(Boolean(hostRef.current?.closest(TRANSIENT_LAYERS)));
  }, []);

  const setEnlarged = useCallback(
    (next: boolean) => {
      if (next) {
        // Hold the inline height before the content leaves for the dialog.
        const content = hostRef.current?.firstElementChild;
        setFootprint(content instanceof HTMLElement ? content.offsetHeight : null);
      }
      if (controlled === undefined) setUncontrolled(next);
      onEnlargedChange?.(next);
    },
    [controlled, onEnlargedChange],
  );

  const value = useMemo<EnlargeableContextValue>(
    () => ({
      enlarged,
      enlarge: () => setEnlarged(true),
      restore: () => setEnlarged(false),
      toggle: () => setEnlarged(!enlarged),
      toggleKey,
    }),
    [enlarged, setEnlarged, toggleKey],
  );

  // The host stays mounted (it holds the placeholder), so its scope and
  // stacking are readable however the dialog was opened; before paint, so no
  // flash of the root theme.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!enlarged || !host) return;
    setLayer({ ...scopedTokens(host), zIndex: layerAbove(host) });
  }, [enlarged]);

  // The page behind is out of reach while the dialog is up. Portaled layers
  // (tooltips, menus) live outside #root and stay usable. Declared before
  // useFocusTrap so this cleanup runs first: focus cannot return to a toggle
  // that is still inside an inert subtree.
  useEffect(() => {
    if (!enlarged || typeof document === 'undefined') return;
    const appRoot = document.getElementById('root');
    if (!appRoot || appRoot.hasAttribute('inert')) return;
    appRoot.setAttribute('inert', '');
    return () => appRoot.removeAttribute('inert');
  }, [enlarged]);

  useBodyScrollLock(enlarged);
  useFocusTrap(enlarged, panelRef, {
    onEscape: value.restore,
    ...(initialFocusSelector ? { initialFocusSelector } : {}),
    // The trigger unmounts with the inline content; its twin comes back.
    restoreFocusSelector: `[data-enlarge-toggle="${toggleKey}"]`,
  });

  const content = children(value);

  return (
    <EnlargeableContext.Provider value={available ? value : null}>
      <div ref={hostRef} className="enlargeable" data-enlarged={enlarged || undefined}>
        {enlarged
          ? (placeholder ?? (
              <EnlargedPlaceholder label={label} height={footprint} onRestore={value.restore} />
            ))
          : content}
      </div>
      {enlarged && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="enlargeable-dialog__scrim nodrag nopan nowheel"
              style={layer}
              onPointerDown={(event) => {
                if (event.target === event.currentTarget) value.restore();
              }}
            >
              <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label={label}
                className={cn('enlargeable-dialog', `enlargeable-dialog--${size}`, dialogClassName)}
                onKeyDown={(event) => {
                  // React bubbles portal events to the host's ancestors; a host
                  // that closes on Escape must not see the one closing this.
                  if (event.key !== 'Escape' || event.defaultPrevented) return;
                  const modal =
                    event.target instanceof Element
                      ? event.target.closest('[aria-modal="true"]')
                      : null;
                  if (modal && modal !== panelRef.current) return;
                  event.preventDefault();
                  event.stopPropagation();
                  value.restore();
                }}
              >
                {content}
              </div>
            </div>,
            document.body,
          )
        : null}
    </EnlargeableContext.Provider>
  );
}

function EnlargedPlaceholder({
  label,
  height,
  onRestore,
}: {
  label: string;
  height: number | null;
  onRestore: () => void;
}) {
  return (
    <div
      className="enlargeable__placeholder"
      style={height ? { height } : undefined}
      role="note"
      aria-label={`${label} is open in a larger view`}
    >
      <Maximize2Icon className="enlargeable__placeholder-icon" aria-hidden />
      <span>Open in a larger view</span>
      <button
        tabIndex={0}
        type="button"
        className="enlargeable__placeholder-action"
        onClick={onRestore}
      >
        Bring it back
      </button>
    </div>
  );
}

/**
 * Enlarge / restore button for the nearest {@link Enlargeable}. Renders
 * nothing outside one, or when it is disabled.
 */
export function EnlargeToggle({
  className,
  enlargeLabel = 'Enlarge',
  restoreLabel = 'Exit enlarged view',
}: {
  className?: string;
  enlargeLabel?: string;
  restoreLabel?: string;
}) {
  const ctx = useContext(EnlargeableContext);
  if (!ctx) return null;
  const label = ctx.enlarged ? restoreLabel : enlargeLabel;
  const Icon = ctx.enlarged ? Minimize2Icon : Maximize2Icon;
  return (
    <Tooltip label={ctx.enlarged ? `${restoreLabel} (Esc)` : enlargeLabel}>
      <button
        tabIndex={0}
        type="button"
        className={cn('enlarge-toggle', className)}
        aria-label={label}
        aria-haspopup={ctx.enlarged ? undefined : 'dialog'}
        aria-keyshortcuts={ctx.enlarged ? 'Escape' : undefined}
        data-enlarge-toggle={ctx.toggleKey}
        data-enlarged={ctx.enlarged || undefined}
        onClick={ctx.toggle}
      >
        <Icon aria-hidden />
      </button>
    </Tooltip>
  );
}
