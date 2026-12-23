/**
 * The board mode picker: the pill in the top island and, through
 * `BoardModeMenu`, the facilitator dock's own mode button. One plain menu of
 * the modes (radio rows) for both: arrows move, Enter picks, Escape or an
 * outside press closes, and focus goes back to the trigger.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { BOARD_MODES, type BoardModeDefinition, type BoardModeId } from './boardModeRegistry';
import { useChromeMenu } from './IdeaBoardInfoPopover';
import { menuKeyDown } from './IdeaNodeActionMenu';
import './idea-board-chrome.css';

export const SWITCHABLE_BOARD_MODES: readonly BoardModeDefinition[] = BOARD_MODES;

export interface BoardModeMenuProps {
  open: boolean;
  onClose: () => void;
  current: BoardModeId;
  onSelect: (modeId: BoardModeId) => void;
  /** The trigger: presses on it toggle instead of closing, and focus returns to it. */
  anchorRef: RefObject<HTMLElement | null>;
  /** Opens below the trigger (top island) or above it (bottom dock). */
  placement?: 'below' | 'above' | undefined;
}

export function BoardModeMenu({
  open,
  onClose,
  current,
  onSelect,
  anchorRef,
  placement = 'below',
}: BoardModeMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [islandOverhang, setIslandOverhang] = useState(0);
  const close = useChromeMenu(open, onClose, ref, anchorRef);
  useLayoutEffect(() => {
    if (!open || placement !== 'below') return;
    const anchor = anchorRef.current;
    const island = anchor?.closest<HTMLElement>('.idea-board__floating-actions');
    if (!anchor || !island) return;
    const measure = () => {
      setIslandOverhang(
        Math.max(0, island.getBoundingClientRect().bottom - anchor.getBoundingClientRect().bottom),
      );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, placement, anchorRef]);
  if (!open) return null;
  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Board modes"
      className="idea-menu board-mode-menu nodrag"
      data-placement={placement}
      style={
        placement === 'below'
          ? ({ ['--mode-menu-overhang' as string]: `${islandOverhang}px` } as CSSProperties)
          : undefined
      }
      onKeyDown={(event) => {
        menuKeyDown(event);
        // The menu's keys are its own, not board shortcuts.
        event.stopPropagation();
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {SWITCHABLE_BOARD_MODES.map((mode) => {
        const Icon = mode.icon;
        const checked = mode.id === current;
        return (
          <button
            tabIndex={0}
            key={mode.id}
            type="button"
            role="menuitemradio"
            aria-checked={checked}
            className="idea-menu__item"
            title={mode.description}
            data-autofocus={checked || undefined}
            onClick={() => {
              close();
              if (checked) return;
              onSelect(mode.id);
              // A mode without a dock takes the dock's trigger away with it:
              // focus then lands on the top bar's mode pill instead of <body>.
              requestAnimationFrame(() => {
                if (anchorRef.current?.isConnected) return;
                document
                  .querySelector<HTMLElement>('.idea-board__pill-btn--mode')
                  ?.focus({ preventScroll: true });
              });
            }}
          >
            <span className="idea-menu__icon">
              <Icon size={14} />
            </span>
            <span className="idea-menu__text">
              <strong>{mode.label}</strong>
              <small>{mode.tagline}</small>
            </span>
            {mode.requiresPro ? <span className="board-mode-menu__pro">Pro</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export interface BoardModeControlProps {
  mode?: BoardModeDefinition | undefined;
  currentMode?: BoardModeDefinition | undefined;
  onSelectMode?: ((modeId: BoardModeId) => void) | undefined;
  disabled?: boolean;
  persistent?: boolean;
  /** A guest in a live room: the pill shows the host's mode and does not open. */
  locked?: boolean;
}

export function BoardModeControl({
  mode,
  currentMode: propCurrentMode,
  onSelectMode,
  disabled = false,
  persistent = false,
  locked = false,
}: BoardModeControlProps) {
  const currentMode = mode ?? propCurrentMode;
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inactive = disabled || locked;

  useEffect(() => {
    if (inactive) setOpen(false);
  }, [inactive]);

  if (!currentMode) return null;
  const CurrentIcon = currentMode.icon;

  return (
    <div className="relative inline-flex items-center" data-keep={persistent || undefined}>
      <button
        tabIndex={inactive ? -1 : 0}
        ref={buttonRef}
        type="button"
        className="idea-board__pill-btn idea-board__pill-btn--mode"
        onClick={() => setOpen((prev) => !prev)}
        disabled={inactive}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={
          locked
            ? `Board mode: ${currentMode.label}. The host sets the mode for this room.`
            : `Current mode: ${currentMode.label}. Click to switch mode.`
        }
        title={
          locked
            ? `${currentMode.label} mode. The host sets the mode for this room.`
            : `Board mode: ${currentMode.label}`
        }
      >
        <CurrentIcon size={14} className="shrink-0 text-current" />
        <span className="idea-board__mode-label font-medium">{currentMode.label}</span>
        <ChevronDownIcon size={11} className="opacity-70" />
      </button>
      <BoardModeMenu
        open={open}
        onClose={() => setOpen(false)}
        current={currentMode.id}
        onSelect={(id) => onSelectMode?.(id)}
        anchorRef={buttonRef}
      />
    </div>
  );
}
