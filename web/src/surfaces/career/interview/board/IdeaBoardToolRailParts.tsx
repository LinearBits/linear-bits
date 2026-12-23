import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { CheckIcon, type LucideIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import {
  TOOLKIT_ICONS,
  TOOLKIT_SECTIONS,
  toolkitTool,
  type ToolkitToolConfig,
  type ToolkitToolId,
} from '../toolkit/toolkitCatalog';
import { summarizeTool } from '../toolkit/toolkitSummary';
import { remainingMs, type TimerState } from '../toolkit/timer/timerLogic';
import { useNow } from '../toolkit/useNow';
import { pickerPlacement } from './boardToolRail';

/** The rail's clocks tick with the open timer and the transport (one shared interval). */
const CLOCK_MS = 500;

/** Live clock under the timer's button while a stage is running or paused mid-way. */
function TimerReadout({ state }: { state: TimerState | undefined }) {
  const running = !!state?.running;
  const now = useNow(running, CLOCK_MS);
  if (!state || state.finished || !state.stages[state.idx]) return null;
  const left = Math.max(0, Math.round(remainingMs(state, now) / 1000));
  const total = (state.stages[state.idx]?.minutes ?? 0) * 60;
  if (!running && left >= total) return null;
  const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <span className="idea-tool-rail__clock" data-paused={!running || undefined}>
      {text}
    </span>
  );
}

function ToolPeek({
  tool,
  states,
}: {
  tool: ToolkitToolConfig;
  states: Record<string, unknown> | null;
}) {
  const isLiveTimer =
    tool.id === 'timer' && Boolean((states?.timer as { running?: boolean } | undefined)?.running);
  const now = useNow(isLiveTimer, CLOCK_MS);
  const summary = states ? summarizeTool(tool.id, states, now) : null;
  return (
    <span className="idea-tool-rail__peek">
      <strong>{tool.title}</strong>
      <span>{summary?.headline ?? tool.eyebrow}</span>
      {summary?.details.slice(0, 2).map((line) => (
        <small key={line}>{line}</small>
      ))}
    </span>
  );
}

interface RailButtonProps {
  tool: ToolkitToolConfig;
  /** This tool's own slot of the toolkit store (it only re-renders when that changes). */
  slotState: unknown;
  hasStore: boolean;
  open: boolean;
  pinned: boolean;
  sharedPin: boolean;
  unread: boolean;
  spotlit: boolean;
  /** Its hover preview may show (not while a panel sits where it would pop up). */
  peek: boolean;
  onToggle: (tool: ToolkitToolId) => void;
  onMenu: (tool: ToolkitToolId, x: number, y: number) => void;
  onKeyNav: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
}

export const RailButton = memo(function RailButton({
  tool,
  slotState,
  hasStore,
  open,
  pinned,
  sharedPin,
  unread,
  spotlit,
  peek,
  onToggle,
  onMenu,
  onKeyNav,
}: RailButtonProps) {
  const Icon = tool.icon;
  const states = useMemo(
    () => (hasStore ? { [tool.id]: slotState } : null),
    [hasStore, tool.id, slotState],
  );
  const active = useMemo(
    () => (states ? !!summarizeTool(tool.id, states, Date.now())?.active : false),
    [states, tool.id],
  );
  return (
    <Tooltip label={<ToolPeek tool={tool} states={states} />} side="left" disabled={open || !peek}>
      <button
        tabIndex={0}
        type="button"
        className="idea-tool-rail__btn"
        data-tool={tool.id}
        data-open={open || undefined}
        data-visiting={!pinned || undefined}
        data-active={active || undefined}
        data-unread={unread || undefined}
        data-spotlit={spotlit || undefined}
        style={{ ['--tool-accent' as string]: tool.accent } as CSSProperties}
        aria-pressed={open}
        aria-label={`${tool.title}${sharedPin ? ' (pinned for everyone)' : ''}${unread ? ' — new activity' : ''}`}
        onClick={() => onToggle(tool.id)}
        onKeyDown={onKeyNav}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          // The menu key (no pointer) opens it beside the button.
          const rect = event.currentTarget.getBoundingClientRect();
          const keyboard = event.clientX === 0 && event.clientY === 0;
          onMenu(
            tool.id,
            keyboard ? rect.left : event.clientX,
            keyboard ? rect.top : event.clientY,
          );
        }}
      >
        <Icon size={18} aria-hidden />
        {tool.id === 'timer' && hasStore ? (
          <TimerReadout state={slotState as TimerState | undefined} />
        ) : null}
        {sharedPin ? (
          <span className="idea-tool-rail__shared" aria-hidden>
            <TOOLKIT_ICONS.forEveryone size={8} />
          </span>
        ) : null}
        {unread ? <span className="idea-tool-rail__unread" aria-hidden /> : null}
      </button>
    </Tooltip>
  );
});

/** "+": every tool, pinned or not, grouped like the Tools view. */
export function RailPicker({
  anchor,
  pins,
  sharedPins,
  hiddenTools,
  onClose,
  onOpen,
  onUnpin,
}: {
  /** The "+" button: the picker opens beside it. */
  anchor: DOMRect;
  pins: readonly ToolkitToolId[];
  sharedPins: readonly ToolkitToolId[];
  /** Tools the host keeps from guests (share settings): not offered. */
  hiddenTools: ReadonlySet<string>;
  onClose: () => void;
  onOpen: (tool: ToolkitToolId, pin: boolean) => void;
  onUnpin: (tool: ToolkitToolId) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      // The "+" toggles it itself.
      if (target?.closest('.idea-tool-rail__add')) return;
      if (!ref.current?.contains(target)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div
      ref={ref}
      className="idea-tool-rail__picker"
      role="dialog"
      aria-label="Pin tools"
      style={pickerPlacement(anchor)}
    >
      <p className="idea-tool-rail__picker-head">
        Open a session tool
        <small>Tools open beside the board; pin one to keep it on the rail</small>
      </p>
      {TOOLKIT_SECTIONS.map((section) => (
        <div key={section.id} role="group" aria-label={section.title}>
          <span className="idea-tool-rail__picker-section">{section.title}</span>
          {section.tools.map((id) => {
            if (hiddenTools.has(id)) return null;
            const tool = toolkitTool(id)!;
            const Icon = tool.icon;
            const pinned = pins.includes(id);
            const forEveryone = sharedPins.includes(id);
            return (
              <div
                key={id}
                className="idea-tool-rail__pick"
                style={{ ['--tool-accent' as string]: tool.accent } as CSSProperties}
              >
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-tool-rail__pick-open"
                  aria-label={tool.title}
                  onClick={() => onOpen(id, !pinned && !forEveryone)}
                >
                  <span className="idea-tool-rail__pick-art">
                    <Icon size={15} aria-hidden />
                  </span>
                  <span className="idea-tool-rail__pick-text">
                    <strong>{tool.title}</strong>
                    <small>{tool.description}</small>
                  </span>
                </button>
                {pinned && !forEveryone ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="idea-tool-rail__pick-unpin"
                    aria-label={`Unpin ${tool.title}`}
                    title="Unpin from your rail"
                    onClick={() => onUnpin(id)}
                  >
                    <CheckIcon size={15} aria-hidden />
                  </button>
                ) : (
                  <span
                    className="idea-tool-rail__pick-status"
                    title={
                      forEveryone ? 'Pinned for everyone by the host' : 'Opens and pins to rail'
                    }
                  >
                    {forEveryone ? (
                      <TOOLKIT_ICONS.forEveryone size={14} aria-hidden />
                    ) : (
                      <TOOLKIT_ICONS.pin size={13} aria-hidden />
                    )}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export interface MenuState {
  tool: ToolkitToolId;
  x: number;
  y: number;
}

export interface MenuItem {
  id: string;
  label: string;
  icon: LucideIcon;
  run: () => void;
  disabled?: boolean;
}

export function RailMenu({
  menu,
  items,
  onClose,
}: {
  menu: MenuState;
  items: MenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Below the pointer while it fits, else lifted so its last item stays on screen.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const overflow = el.getBoundingClientRect().bottom - (window.innerHeight - 8);
    if (overflow > 0) el.style.top = `${Math.max(8, menu.y - overflow)}px`;
  }, [menu.y, items.length]);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const onDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div
      ref={ref}
      className="idea-tool-rail__menu"
      role="menu"
      aria-label={`${toolkitTool(menu.tool)?.title ?? 'Tool'} options`}
      style={{ top: menu.y, right: Math.max(8, window.innerWidth - menu.x) }}
      onKeyDown={(event) => {
        const buttons = [
          ...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []),
        ];
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const to =
          event.key === 'ArrowDown'
            ? (index + 1) % buttons.length
            : event.key === 'ArrowUp'
              ? (index - 1 + buttons.length) % buttons.length
              : event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? buttons.length - 1
                  : null;
        if (to === null || !buttons.length) return;
        event.preventDefault();
        buttons[to]?.focus();
      }}
    >
      {items.map((item) => (
        <button
          tabIndex={item.disabled ? -1 : 0}
          key={item.id}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            onClose();
            item.run();
          }}
        >
          <item.icon size={14} aria-hidden /> {item.label}
        </button>
      ))}
    </div>
  );
}
