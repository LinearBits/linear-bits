/**
 * Bottom-center dock of pinned cards (browser tab pins): a progress ring that
 * jumps to the next unfinished card, then one tiny chip per pin. Keys 1–9
 * mirror the chip order.
 */
import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { ChevronDownIcon, ChevronUpIcon, XIcon } from 'lucide-react';
import type { IdeaNote } from './ideaBoardDocument';
import { boardProgress, pinnedNotes } from './ideaBoardNavigation';
import { nodeKind } from './ideaNodeKinds';
import { IDEA_COLOR_OPTIONS } from './IdeaNodeTopPanel';
import { shortcutFor, useChromeMenu } from './IdeaBoardInfoPopover';
import { BoardCaret } from './BoardCaret';
import './idea-board-pins.css';
import { memoWithLatestHandlers } from './memoWithLatestHandlers';

const COLLAPSED_KEY = 'linear-pad:idea-pin-tray-collapsed';
const TITLE_MAX = 18;
/** Pins past this sit in the tray's dropdown. */
const FACE = 4;
const RING_R = 7;
const RING_C = 2 * Math.PI * RING_R;

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeCollapsed(value: boolean) {
  try {
    localStorage.setItem(COLLAPSED_KEY, value ? '1' : '0');
  } catch {
    // Private mode: the tray just opens next time.
  }
}

export function truncateTitle(title: string, max = TITLE_MAX): string {
  const text = title.trim() || 'Untitled';
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

const STATUS_GLYPH = { open: '○', working: '◐', done: '✓' } as const;

export interface IdeaBoardPinTrayProps {
  notes: readonly IdeaNote[];
  selectedId: string | null;
  canEdit: boolean;
  /** Select, reveal and flash a card. */
  onJump: (id: string) => void;
  onUnpin: (id: string) => void;
  /** No unfinished card is left: say so. */
  onAllDone?: (() => void) | undefined;
  /** Next card in reading order that is not done, after the selection. */
  nextOpenId: () => string | null;
  /** A candidate under hidden hints: a memory room's name can give its pattern away. */
  hideRoomNames?: boolean | undefined;
}

function IdeaBoardPinTrayView({
  notes,
  selectedId,
  canEdit,
  onJump,
  onUnpin,
  onAllDone,
  nextOpenId,
  hideRoomNames = false,
}: IdeaBoardPinTrayProps) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [moreOpen, setMoreOpen] = useState(false);
  const pins = pinnedNotes(notes);
  const face = pins.slice(0, FACE);
  const extra = pins.slice(FACE);
  const progress = boardProgress(notes);
  const moreRef = useRef<HTMLSpanElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  // Escape and a press anywhere else close the overflow pins, as every board menu does.
  const closeMore = useChromeMenu(
    moreOpen && !collapsed && extra.length > 0,
    () => setMoreOpen(false),
    moreRef,
    moreButtonRef,
  );
  if (!pins.length && progress.total < 2) return null;
  const moveInMore = (event: KeyboardEvent<HTMLSpanElement>) => {
    const items = [...(moreRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const to =
      event.key === 'ArrowDown'
        ? (at + 1) % items.length
        : event.key === 'ArrowUp'
          ? (at - 1 + items.length) % items.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : null;
    if (to === null || !items.length) return;
    event.preventDefault();
    items[to]?.focus();
  };
  const stop = (event: MouseEvent) => event.stopPropagation();
  const ratio = progress.total ? progress.done / progress.total : 0;
  const toggle = () => {
    setCollapsed((current) => {
      writeCollapsed(!current);
      return !current;
    });
  };

  return (
    <div
      className="idea-pins nodrag"
      role="toolbar"
      aria-label="Pinned cards"
      data-collapsed={collapsed || undefined}
      onPointerDown={stop}
      onClick={stop}
      onDoubleClick={stop}
    >
      <button
        tabIndex={0}
        type="button"
        className="idea-pins__progress"
        aria-label={`${progress.done} of ${progress.total} cards done — jump to the next unfinished card`}
        title={`Next unfinished card (${shortcutFor('Done, then next unfinished')} after finishing one)`}
        data-complete={progress.total > 0 && progress.done === progress.total ? '' : undefined}
        onClick={() => {
          const id = nextOpenId();
          if (id) onJump(id);
          else onAllDone?.();
        }}
      >
        <svg className="idea-pins__ring" viewBox="0 0 18 18" aria-hidden="true">
          <circle className="idea-pins__ring-track" cx="9" cy="9" r={RING_R} />
          <circle
            className="idea-pins__ring-value"
            cx="9"
            cy="9"
            r={RING_R}
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C * (1 - ratio)}
          />
        </svg>
        <span className="idea-pins__count">
          {progress.done}/{progress.total}
        </span>
      </button>
      {pins.length && !collapsed ? <span className="idea-pins__sep" aria-hidden /> : null}
      {!collapsed
        ? face.map((note, index) => {
            const module = nodeKind(note.kind);
            const Icon = module.icon;
            const color = IDEA_COLOR_OPTIONS.find((option) => option.id === note.color);
            const name =
              hideRoomNames && note.kind === 'room' ? 'Memory room' : note.title || 'Untitled';
            const current = note.id === selectedId;
            return (
              <span
                key={note.id}
                className="idea-pins__chip"
                data-current={current || undefined}
                data-status={note.status}
              >
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-pins__jump"
                  aria-label={`Go to ${name}${index < 9 ? ` (${index + 1})` : ''}`}
                  aria-current={current ? 'true' : undefined}
                  title={`${module.label}: ${name} · ${note.status}`}
                  onClick={() => onJump(note.id)}
                  onAuxClick={(event) => {
                    if (event.button === 1 && canEdit) {
                      event.preventDefault();
                      onUnpin(note.id);
                    }
                  }}
                >
                  {index < 9 ? <kbd className="idea-pins__key">{index + 1}</kbd> : null}
                  <Icon size={11} strokeWidth={2.2} aria-hidden />
                  <span
                    className="idea-pins__dot"
                    style={{ backgroundColor: color?.hex }}
                    aria-hidden
                  />
                  <span className="idea-pins__title">{truncateTitle(name)}</span>
                  <span className="idea-pins__status" aria-hidden>
                    {STATUS_GLYPH[note.status]}
                  </span>
                </button>
                {canEdit ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="idea-pins__unpin"
                    aria-label={`Unpin ${name}`}
                    title="Unpin"
                    onClick={() => onUnpin(note.id)}
                  >
                    <XIcon size={9} strokeWidth={2.6} aria-hidden />
                  </button>
                ) : null}
              </span>
            );
          })
        : null}
      {!collapsed && extra.length ? (
        <span className="idea-pins__more">
          <button
            tabIndex={0}
            ref={moreButtonRef}
            type="button"
            className="idea-pins__toggle"
            aria-label={`${extra.length} more pinned cards`}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            onClick={() => setMoreOpen((open) => !open)}
          >
            +{extra.length}
            <BoardCaret open={moreOpen} />
          </button>
          {moreOpen ? (
            <span
              ref={moreRef}
              className="idea-pins__more-menu"
              role="menu"
              aria-label="More pinned cards"
              onKeyDown={moveInMore}
            >
              {extra.map((note, index) => {
                const name =
                  hideRoomNames && note.kind === 'room' ? 'Memory room' : note.title || 'Untitled';
                return (
                  <button
                    tabIndex={0}
                    key={note.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMore();
                      onJump(note.id);
                    }}
                  >
                    {truncateTitle(name)}
                    {index + FACE < 9 ? ` (${index + FACE + 1})` : ''}
                  </button>
                );
              })}
            </span>
          ) : null}
        </span>
      ) : null}
      {collapsed && pins.length ? (
        <span className="idea-pins__hidden" aria-hidden>
          {pins.length}
        </span>
      ) : null}
      {pins.length ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-pins__toggle"
          aria-label={collapsed ? 'Show pinned cards' : 'Hide pinned cards'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Show pins' : 'Hide pins'}
          onClick={toggle}
        >
          {collapsed ? (
            <ChevronUpIcon size={12} aria-hidden />
          ) : (
            <ChevronDownIcon size={12} aria-hidden />
          )}
        </button>
      ) : null}
    </div>
  );
}

/** Memoised: the surface re-renders on every pan frame; this redraws only when what it shows changes. */
export const IdeaBoardPinTray = memoWithLatestHandlers(IdeaBoardPinTrayView);
