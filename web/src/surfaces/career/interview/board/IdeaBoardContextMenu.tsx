import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDownFromLineIcon,
  ArrowRightFromLineIcon,
  ArrowUpRightIcon,
  BoxSelectIcon,
  CheckIcon,
  ClipboardPasteIcon,
  CrosshairIcon,
  DoorOpenIcon,
  EraserIcon,
  FilmIcon,
  Link2Icon,
  MoveRightIcon,
  PencilIcon,
  PlusIcon,
  Settings2Icon,
  ShrinkIcon,
  Trash2Icon,
  UnlinkIcon,
  WavesIcon,
} from 'lucide-react';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { IDEA_COLOR_OPTIONS } from './IdeaNodeTopPanel';
import type {
  IdeaColor,
  IdeaLink,
  IdeaNote,
  IdeaNotePreset,
  IdeaSection,
  IdeaStatus,
} from './ideaBoardDocument';
import { ideaNoteUrl } from './ideaBoardLinks';
import { useBoardViewer } from './ideaBoardViewer';
import { IdeaNodeActionItems, MenuItem, menuKeyDown } from './IdeaNodeActionMenu';
import { isLocked } from './ideaBoardNavigation';
import { batchBoardWrites, hasBoardEditAccess } from './ideaBoardPresets';
import { catalogItem, type IdeaCatalogItem } from './ideaNodeCatalog';
import type { IdeaNodeAction } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { useStableCallbacks } from './useStableCallbacks';

/** What was right-clicked. Every surface on the board answers with a menu. */
export type IdeaMenuTarget =
  | { kind: 'stage'; point: { x: number; y: number } }
  | { kind: 'note'; note: IdeaNote }
  | { kind: 'section'; section: IdeaSection }
  | { kind: 'link'; link: IdeaLink };

export interface IdeaBoardContextMenuProps {
  x: number;
  y: number;
  target: IdeaMenuTarget;
  board: IdeaBoardApi;
  pendingSource: string | null;
  onClose: () => void;
  onAddNote: (preset: IdeaNotePreset, point: { x: number; y: number }) => void;
  /** A catalog card (or section / library pick) at `point`: the quick-insert tiles. */
  onAddCatalog: (item: IdeaCatalogItem, point: { x: number; y: number }) => void;
  onAddAnimation?: ((point: { x: number; y: number }) => void) | undefined;
  onAddNoteToSection: (section: IdeaSection) => void;
  onOpenLibrary: (tab: 'problem' | 'room') => void;
  onConnect: (id: string) => void;
  onReveal: (target: IdeaMenuTarget) => void;
  onEditLink: (id: string) => void;
  /** Board settings (⌘,), on the right-clicked section's tab when one is given. */
  onOpenSettings: (section?: IdeaSection) => void;
  /**
   * A card's full action list — its kind's features plus the shared ones
   * (`allNodeActions`), the same list as the toolbar's ⋯ menu.
   */
  nodeActions: (note: IdeaNote) => IdeaNodeAction[];
  /** Extra section actions (who sees it: share / private / host only). */
  sectionActions?: ((section: IdeaSection) => IdeaNodeAction[]) | undefined;
  /** Board-wide arrangement actions offered on the empty canvas. */
  arrange?: {
    autoLayout: (direction: 'LR' | 'TB') => void;
    spread: () => void;
    selectAll: () => void;
    /** Present when there is something on the board clipboard. */
    paste?: ((point: { x: number; y: number }) => void) | undefined;
    removeEmptySections: () => void;
    /** Every unlocked card and every section, one undo step (absent on a study canvas). */
    clear?: (() => void) | undefined;
  };
}

/** Quick-insert tiles on the empty canvas, straight from the catalog. */
const QUICK_INSERTS: readonly { id: string; label: string }[] = [
  { id: 'idea', label: 'Note' },
  { id: 'section', label: 'Section' },
  { id: 'code', label: 'Code' },
  { id: 'sketch', label: 'Sketch' },
  { id: 'doc', label: 'Doc' },
  { id: 'image', label: 'Image' },
  { id: 'problem', label: 'Problem' },
];

/** The status segment replaces the "Mark done" action in this menu. */
const MENU_SKIPS_ACTIONS = new Set(['status']);

const STATUS_LABEL: Record<IdeaStatus, string> = {
  open: 'Open',
  working: 'Working',
  done: 'Done',
};

function Swatches({
  label,
  active,
  disabled,
  onPick,
}: {
  label: string;
  active: IdeaColor | null;
  disabled: boolean;
  onPick: (color: IdeaColor) => void;
}) {
  return (
    <div className="idea-menu__swatches" role="group" aria-label={label}>
      {IDEA_COLOR_OPTIONS.map((c) => (
        <button
          tabIndex={disabled ? -1 : 0}
          key={c.id}
          type="button"
          className="idea-menu__swatch"
          data-active={active === c.id || undefined}
          style={{ backgroundColor: c.hex }}
          title={`${c.label}`}
          aria-label={`${label}: ${c.label}`}
          disabled={disabled}
          onClick={() => onPick(c.id)}
        />
      ))}
    </div>
  );
}

/**
 * The board's list context menu. Right-click opens it at the pointer on a
 * card (its actions and colors), a section (colors and membership) or a link
 * (its label); empty canvas answers with the radial menu, and Shift+right-click
 * there opens this list with quick creation and arrangement.
 */
export function IdeaBoardContextMenu({
  x,
  y,
  target,
  board,
  pendingSource,
  onClose,
  onAddNote,
  onAddCatalog,
  onAddAnimation,
  onAddNoteToSection,
  onOpenLibrary,
  onConnect,
  onReveal,
  onEditLink,
  onOpenSettings,
  nodeActions,
  sectionActions,
  arrange,
}: IdeaBoardContextMenuProps) {
  // Studio links show solutions; a candidate loses them when the host hides solutions.
  const { hideSolutions: hideLinks, hideHints } = useBoardViewer().policy;
  const roomsStudioEnabled = useFeatureFlag('rooms_studio');
  const menuRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: x, top: y });
  const stable = useStableCallbacks({ onClose });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        stable.onClose();
        return;
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) stable.onClose();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    const timeout = setTimeout(() => {
      window.addEventListener('pointerdown', handlePointerDown, true);
      window.addEventListener('contextmenu', handlePointerDown as EventListener, true);
    }, 10);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('contextmenu', handlePointerDown as EventListener, true);
    };
  }, [stable]);

  // Keep the menu inside the viewport: measured when it opens, and again when
  // it grows or shrinks (opening a folded group adds rows).
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const fit = () => {
      const rect = el.getBoundingClientRect();
      const pad = 8;
      const left = Math.max(pad, Math.min(window.innerWidth - rect.width - pad, x));
      let top = y;
      if (y + rect.height > window.innerHeight - pad) {
        top = Math.max(pad, y - rect.height);
      }
      top = Math.max(pad, Math.min(window.innerHeight - rect.height - pad, top));
      setPlace((current) =>
        current.left === left && current.top === top ? current : { left, top },
      );
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [x, y, target]);

  useEffect(() => {
    const first = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)');
    first?.focus({ preventScroll: true });
  }, [target]);

  // Give focus back to what had it (a card opened with ⇧F10, the stage) when
  // the menu goes, unless the pick moved it somewhere on purpose. Read on the
  // first render, before the effect above moves focus into the menu.
  const [focusBefore] = useState(() =>
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null),
  );
  useEffect(() => {
    const before = focusBefore;
    const menu = menuRef.current;
    return () => {
      const now = document.activeElement;
      const stray = !now || now === document.body || !!menu?.contains(now);
      if (stray && before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [focusBefore]);

  const pick = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const canEdit = board.canEdit;
  // Board-wide changes (arranging, clearing, sections) take full edit access;
  // a commenting guest may still add and change their own notes.
  const editAccess = hasBoardEditAccess(board);

  let heading = '';
  let body: ReactNode = null;

  if (target.kind === 'stage') {
    const { point } = target;
    const emptySections = board.sections.filter(
      (section) => !board.notes.some((note) => note.sectionId === section.id),
    );
    heading = 'Add here';
    body = (
      <>
        <div className="idea-menu__quick-row" role="group" aria-label="Quick insert">
          {QUICK_INSERTS.map(({ id, label }) => {
            const item = catalogItem(id);
            if (!item) return null;
            const Icon = item.icon;
            return (
              <button
                tabIndex={0}
                key={id}
                type="button"
                className="idea-menu__quick-btn"
                disabled={id === 'idea' ? !canEdit : !editAccess}
                title={item.description}
                onClick={pick(() => onAddCatalog(item, point))}
              >
                <Icon size={14} aria-hidden />
                <span>{label}</span>
              </button>
            );
          })}
          {onAddAnimation ? (
            <button
              tabIndex={!editAccess ? -1 : 0}
              type="button"
              className="idea-menu__quick-btn"
              disabled={!editAccess}
              title="A problem's animation replay"
              onClick={pick(() => onAddAnimation(point))}
            >
              <FilmIcon size={14} aria-hidden />
              <span>Replay</span>
            </button>
          ) : null}
        </div>

        <Swatches
          label="Sticky note"
          active={null}
          disabled={!canEdit}
          onPick={(color) =>
            pick(() => onAddNote({ kind: 'idea', color, title: 'Sticky note' }, point))()
          }
        />

        <div className="idea-menu__group" role="group">
          <MenuItem
            icon={<DoorOpenIcon size={14} />}
            label="Memory room"
            shortcut="M"
            disabled={!editAccess}
            onSelect={pick(() => onOpenLibrary('room'))}
          />
          <MenuItem
            icon={<Settings2Icon size={14} />}
            label="Board settings"
            shortcut="⌘,"
            onSelect={pick(() => onOpenSettings())}
          />
        </div>

        {arrange ? (
          <div className="idea-menu__group" role="group">
            {arrange.paste ? (
              <MenuItem
                icon={<ClipboardPasteIcon size={14} />}
                label="Paste here"
                shortcut="⌘V"
                disabled={!editAccess}
                onSelect={pick(() => arrange.paste?.(point))}
              />
            ) : null}
            <MenuItem
              icon={<BoxSelectIcon size={14} />}
              label="Select all cards"
              shortcut="⌘A"
              onSelect={pick(arrange.selectAll)}
            />
            <MenuItem
              icon={<ArrowRightFromLineIcon size={14} />}
              label="Auto-layout left to right"
              disabled={!editAccess}
              onSelect={pick(() => arrange.autoLayout('LR'))}
            />
            <MenuItem
              icon={<ArrowDownFromLineIcon size={14} />}
              label="Auto-layout top to bottom"
              disabled={!editAccess}
              onSelect={pick(() => arrange.autoLayout('TB'))}
            />
            <MenuItem
              icon={<ShrinkIcon size={14} />}
              label="Spread overlapping cards"
              disabled={!editAccess}
              onSelect={pick(arrange.spread)}
            />
            {editAccess && emptySections.length ? (
              <MenuItem
                icon={<EraserIcon size={14} />}
                label="Remove empty sections"
                onSelect={pick(arrange.removeEmptySections)}
              />
            ) : null}
            {editAccess &&
              arrange.clear &&
              (board.notes.length > 0 || board.sections.length > 0) && (
                <MenuItem
                  icon={<Trash2Icon size={14} />}
                  label="Clear board"
                  danger
                  onSelect={pick(arrange.clear)}
                />
              )}
          </div>
        ) : null}
      </>
    );
  } else if (target.kind === 'note') {
    // The menu stays open across status and colour picks: read the card as it
    // is now, not as it was when right-clicked.
    const note = board.notes.find((item) => item.id === target.note.id) ?? target.note;
    const url = hideLinks ? null : ideaNoteUrl(note, roomsStudioEnabled);
    const locked = isLocked(note);
    const actions = nodeActions(note).filter((action) => !MENU_SKIPS_ACTIONS.has(action.id));
    const masked = note.kind === 'room' && hideHints;
    // A commenting guest may change only their own cards; a masked room stays view-only.
    const canEditNote = canEdit && (board.mayEditNote?.(note.id) ?? true) && !masked;
    heading = masked ? 'Memory room' : note.title || 'Untitled note';
    body = (
      <>
        <Swatches
          label="Card color"
          active={note.color}
          disabled={!canEditNote}
          onPick={(color) => {
            board.checkpoint();
            board.updateNote(note.id, { color });
          }}
        />
        <div className="idea-menu__segment" role="group" aria-label="Status">
          {(Object.keys(STATUS_LABEL) as IdeaStatus[]).map((status) => (
            <button
              tabIndex={!canEditNote ? -1 : 0}
              key={status}
              type="button"
              aria-pressed={note.status === status}
              disabled={!canEditNote}
              onClick={() => {
                board.checkpoint();
                board.updateNote(note.id, { status });
              }}
            >
              {STATUS_LABEL[status]}
            </button>
          ))}
        </div>
        <IdeaNodeActionItems actions={actions} onDone={onClose} />
        <div className="idea-menu__group" role="group">
          <MenuItem
            icon={<Link2Icon size={14} />}
            label={
              pendingSource === note.id
                ? 'Cancel connection'
                : pendingSource
                  ? 'Connect here'
                  : 'Connect to card'
            }
            disabled={!canEdit}
            onSelect={pick(() => onConnect(note.id))}
          />
          <MenuItem
            icon={<CrosshairIcon size={14} />}
            label="Center on card"
            onSelect={pick(() => onReveal(target))}
          />
          {url && !actions.some((action) => action.group === 'app') ? (
            <MenuItem
              icon={<ArrowUpRightIcon size={14} />}
              label={note.kind === 'room' ? 'Open memory room' : 'Open in studio'}
              onSelect={pick(() => window.open(url, '_blank', 'noopener,noreferrer'))}
            />
          ) : null}
          <MenuItem
            icon={<Trash2Icon size={14} />}
            label={locked ? 'Delete (unlock first)' : 'Delete'}
            shortcut="⌫"
            danger
            disabled={!canEditNote || locked}
            onSelect={pick(() => {
              board.checkpoint();
              board.removeNoteBridged(note.id);
            })}
          />
        </div>
      </>
    );
  } else if (target.kind === 'section') {
    const section = board.sections.find((item) => item.id === target.section.id) ?? target.section;
    const members = board.notes.filter((note) => note.sectionId === section.id);
    heading = section.title || 'Untitled section';
    body = (
      <>
        <Swatches
          label="Section color"
          active={section.color}
          disabled={!editAccess}
          onPick={(color) => {
            board.checkpoint();
            board.updateSection(section.id, { color });
          }}
        />
        <div className="idea-menu__group" role="group">
          <MenuItem
            icon={<PlusIcon size={14} />}
            label="Add note here"
            disabled={!canEdit}
            onSelect={pick(() => onAddNoteToSection(section))}
          />
          <MenuItem
            icon={<CrosshairIcon size={14} />}
            label="Fit section in view"
            onSelect={pick(() => onReveal(target))}
          />
          <MenuItem
            icon={<Settings2Icon size={14} />}
            label="Section settings"
            onSelect={pick(() => onOpenSettings(section))}
          />
          <MenuItem
            icon={<CheckIcon size={14} />}
            label="Mark all done"
            disabled={!editAccess || !members.length}
            onSelect={pick(() => {
              board.checkpoint();
              batchBoardWrites(board, () => {
                for (const note of members) board.updateNote(note.id, { status: 'done' });
              });
            })}
          />
        </div>
        {sectionActions ? (
          <IdeaNodeActionItems actions={sectionActions(section)} onDone={onClose} />
        ) : null}
        <div className="idea-menu__group" role="group">
          <MenuItem
            icon={<Trash2Icon size={14} />}
            label="Delete section"
            danger
            disabled={!editAccess}
            onSelect={pick(() => {
              board.checkpoint();
              board.removeSection(section.id);
            })}
          />
        </div>
      </>
    );
  } else {
    const { link } = target;
    heading = link.label || 'Connection';
    body = (
      <div className="idea-menu__group" role="group">
        <MenuItem
          icon={<PencilIcon size={14} />}
          label="Edit connection"
          disabled={!editAccess}
          onSelect={pick(() => onEditLink(link.id))}
        />
        <MenuItem
          icon={<MoveRightIcon size={14} />}
          label="Reverse direction"
          disabled={!editAccess}
          onSelect={pick(() => {
            board.checkpoint();
            board.reverseLink(link.id);
          })}
        />
        <MenuItem
          icon={<WavesIcon size={14} />}
          label={link.animated ? 'Stop flow animation' : 'Animate flow'}
          disabled={!editAccess}
          onSelect={pick(() => {
            board.checkpoint();
            board.styleLink(link.id, { animated: !link.animated });
          })}
        />
        <MenuItem
          icon={<UnlinkIcon size={14} />}
          label="Remove connection"
          danger
          disabled={!editAccess}
          onSelect={pick(() => {
            board.checkpoint();
            board.removeLink(link.id);
          })}
        />
      </div>
    );
  }

  return (
    <div
      ref={menuRef}
      className="idea-menu nodrag"
      style={{ left: place.left, top: place.top }}
      role="menu"
      aria-label={`${heading} menu`}
      onKeyDown={menuKeyDown}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <div className="idea-menu__heading" title={heading}>
        {heading}
      </div>
      {body}
    </div>
  );
}
