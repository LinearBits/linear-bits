/**
 * The study canvas's Tools: a compact menu of the session tools. Picking one
 * pins it to the board's rail and opens it beside the cards, so the board
 * keeps its place and nothing swaps the page. "All tools" opens the full
 * Tools view for browsing; from there, Board comes back.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { ArrowLeftIcon, ChevronDownIcon, LayoutGridIcon, WrenchIcon } from 'lucide-react';
import { TOOLKIT_SECTIONS, toolkitTool } from '../toolkit/toolkitCatalog';
import type { BoardView } from './BoardViewSwitch';
import { requestToolPanel } from './boardToolRail';

export function CanvasToolsMenu({
  boardView,
  onBoardViewChange,
}: {
  boardView: BoardView;
  onBoardViewChange: (view: BoardView) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    // Captured and consumed, like Reset's question: the one Esc closes this
    // menu only (not full window too), and focus goes back to Tools.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      if (wrap.current?.contains(document.activeElement)) trigger.current?.focus();
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', escape, true);
    wrap.current
      ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
      ?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  // Arrows walk the items in reading order (the grid's rows, then "All tools").
  const moveFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = [
      ...(wrap.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
    ];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const step =
      event.key === 'ArrowDown' || event.key === 'ArrowRight'
        ? 1
        : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
          ? -1
          : 0;
    const to =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : step
            ? (index + step + items.length) % items.length
            : null;
    if (to === null || !items.length) return;
    event.preventDefault();
    items[to]?.focus();
  };

  if (boardView === 'tools') {
    return (
      <button
        tabIndex={0}
        type="button"
        className="problem-canvas-bar__btn"
        aria-label="Board"
        onClick={() => onBoardViewChange('ideas')}
      >
        <ArrowLeftIcon size={15} aria-hidden /> <span>Board</span>
      </button>
    );
  }
  return (
    <div
      ref={wrap}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        tabIndex={0}
        ref={trigger}
        type="button"
        className="problem-canvas-bar__btn"
        aria-label="Tools"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <WrenchIcon size={15} aria-hidden /> <span>Tools</span>
        <ChevronDownIcon size={13} aria-hidden className="problem-canvas-tools__chevron" />
      </button>
      {open ? (
        <div
          id={menuId}
          className="problem-canvas-tools__menu"
          role="menu"
          aria-label="Session tools"
          onKeyDown={moveFocus}
        >
          <p className="problem-canvas-tools__head">Open a tool beside the canvas</p>
          {TOOLKIT_SECTIONS.map((section) => (
            <div key={section.id} role="group" aria-label={section.title}>
              <span className="problem-canvas-tools__section">{section.title}</span>
              <div className="problem-canvas-tools__grid">
                {section.tools.map((id) => {
                  const tool = toolkitTool(id);
                  if (!tool) return null;
                  const Icon = tool.icon;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="menuitem"
                      tabIndex={-1}
                      className="problem-canvas-tools__item"
                      title={tool.description}
                      style={{ ['--tool-accent' as string]: tool.accent } as CSSProperties}
                      onClick={() => {
                        setOpen(false);
                        trigger.current?.focus({ preventScroll: true });
                        requestToolPanel(id, { pin: true });
                      }}
                    >
                      <span className="problem-canvas-tools__art" aria-hidden>
                        <Icon size={14} />
                      </span>
                      <span className="problem-canvas-tools__name">{tool.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="problem-canvas-tools__all"
            onClick={() => {
              setOpen(false);
              onBoardViewChange('tools');
            }}
          >
            <LayoutGridIcon size={13} aria-hidden /> All tools, full size
          </button>
        </div>
      ) : null}
    </div>
  );
}
