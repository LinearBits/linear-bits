/**
 * Constants, geometry helpers and gesture types shared by the board surface.
 * Pure: nothing here reads React state.
 */
import type { PeerSelection } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { OWNER_META_KEY } from './boardSharePolicy';
import type {
  IdeaKind,
  IdeaNote,
  IdeaNoteMetaPatch,
  IdeaNotePreset,
  IdeaSection,
} from './ideaBoardDocument';
import { rectsOverlap, type Point } from './ideaBoardGeometry';
import { LOCK_META_KEY, PIN_META_KEY } from './ideaBoardNavigation';
import { nodeDefaultSize, nodeKind, storedNoteSize } from './ideaNodeKinds';
import { SECTION_COLLAPSED_H } from './IdeaSectionFrame';

export const NOTE_W = 240;
export const NOTE_H = 148;
export const SECTION_W = 660;
export const SECTION_H = 460;
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 3;
/** Below this zoom cards drop their bodies and show big titles (contextual zoom). */
export const FAR_ZOOM = 0.55;
/** Boards with at least this many cards on the page mount only the cards near the view. */
export const CULL_MIN_CARDS = 150;
/** How far past each edge of the view (in view sizes) cards mount… */
export const CULL_MARGIN = 0.75;
/** …and how far a mounted card may drift before it unmounts (no churn on a back-and-forth pan). */
export const CULL_KEEP = 1.5;
export const COLLAPSED_H = SECTION_COLLAPSED_H;
export const NO_MEMBERS: IdeaNote[] = [];
/** Screen px within which a dragged connection snaps to a card. */
export const CONNECT_RADIUS = 36;
/** World-unit grid the board draws and (optionally) snaps to. */
export const GRID = 24;
/** Screen px from the stage edge where a drag starts scrolling the board, and its top speed per frame. */
export const AUTO_PAN_EDGE = 44;
export const AUTO_PAN_SPEED = 16;
/** Pointer travel before a press becomes a drag, so clicks and taps still select. */
export const DRAG_THRESHOLD = 3;
export const EDITABLE = 'input, textarea, select, [contenteditable="true"]';
/** Card bodies that are whole tools (interview panels, Session Toolkit tools): their keys are theirs. */
export const TOOL_BODIES = '.idea-interview, .idea-tool, .idea-tool-panel';
/** Focus inside these keeps plain keys away from the board's single-key shortcuts. */
export const WIDGET_TARGETS = `.idea-palette, .idea-radial, .idea-link-toolbar, .idea-chrome-outline, .idea-menu, ${TOOL_BODIES}, [role="dialog"]`;
/** Focusable chrome whose own keys must not turn into board shortcuts. */
export const CONTROL_TARGETS =
  'button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="checkbox"], [role="separator"], [role="slider"], .idea-chrome-outline, .idea-minimap';
export type BoardRect = { x: number; y: number; width: number; height: number };
/** Single keys the board already answers to; any other printable key types into the selected text card. */
export const BOARD_SHORTCUT_KEYS = new Set([...'vhclekransp mfxdjt0123456789+=-_/?\\[].,<>']);
/**
 * Cards whose inline editor opens on a text field that takes the typed key, so
 * type-to-edit keeps it: idea and question text, a decision's options, code,
 * and the notes of problem, room and app cards.
 */
export const TYPE_TO_EDIT_KINDS: ReadonlySet<IdeaKind> = new Set([
  'idea',
  'question',
  'decision',
  'doc',
  'code',
  'problem',
  'room',
  'app',
]);
export const NO_PEERS: readonly PeerSelection[] = [];

/** Free cards keep this much air between them when the board places one. */
const PLACEMENT_GAP = 20;

export function overlaps(a: BoardRect, b: BoardRect): boolean {
  return rectsOverlap(a, b, PLACEMENT_GAP);
}

function overlapsCoords(ax: number, ay: number, aw: number, ah: number, b: BoardRect): boolean {
  const gap = PLACEMENT_GAP;
  return (
    ax < b.x + b.width + gap &&
    ax + aw + gap > b.x &&
    ay < b.y + b.height + gap &&
    ay + ah + gap > b.y
  );
}

export function findOpenSpot(
  preferred: { x: number; y: number },
  size: { width: number; height: number },
  occupied: readonly BoardRect[],
  bounds: BoardRect = { x: 0, y: 0, width: 10000, height: 10000 },
): { x: number; y: number } | null {
  const occLen = occupied.length;
  for (let ring = 0; ring <= 32; ring++) {
    for (let row = -ring; row <= ring; row++) {
      for (let column = -ring; column <= ring; column++) {
        if (Math.max(Math.abs(row), Math.abs(column)) !== ring) continue;
        const x = Math.round(preferred.x + column * (size.width + 30));
        const y = Math.round(preferred.y + row * (size.height + 34));
        if (
          x < bounds.x ||
          y < bounds.y ||
          x + size.width > bounds.x + bounds.width ||
          y + size.height > bounds.y + bounds.height
        )
          continue;
        let collides = false;
        for (let i = 0; i < occLen; i++) {
          if (overlapsCoords(x, y, size.width, size.height, occupied[i]!)) {
            collides = true;
            break;
          }
        }
        if (!collides) return { x, y };
      }
    }
  }
  return null;
}

export const defaultNoteSize = (kind: IdeaKind | undefined) => nodeDefaultSize(kind);

/** A new card's size: the preset's own (interview tools vary), else the kind's default. */
export function presetSize(preset: IdeaNotePreset): { width: number; height: number } {
  return storedNoteSize({
    kind: preset.kind ?? 'idea',
    width: preset.width,
    height: preset.height,
  });
}

export function noteSize(note: Pick<IdeaNote, 'kind' | 'width' | 'height'>) {
  return storedNoteSize(note);
}

export type Viewport = { x: number; y: number; zoom: number };
export type Gesture = {
  kind:
    | 'pan'
    | 'note'
    | 'section'
    | 'resize'
    | 'resize-note'
    | 'resize-selection'
    | 'group'
    | 'marquee'
    | 'lasso'
    | 'eraser'
    | 'link'
    | 'reconnect';
  id: string | undefined;
  /** Reconnect: which end of the link moves. */
  end?: 'source' | 'target';
  /** Multi-select resize handle */
  handle?: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e';
  /** Each card's rect at the press, and the smallest size its kind takes. */
  initialNotes?: Map<
    string,
    { x: number; y: number; width: number; height: number; minWidth: number; minHeight: number }
  >;
  /** World point where marquee / lasso / eraser / link gestures began. */
  origin?: Point;
  /** Link / reconnect: the note at the end that stays put. */
  fixedId?: string;
  pointerId: number;
  clientX: number;
  clientY: number;
  x: number;
  y: number;
  width: number | undefined;
  height: number | undefined;
  started: boolean;
};
export type Draft = { id: string; x: number; y: number; width?: number; height?: number };
/** A connection being dragged: from a card (new link) or one end of an existing link. */
export type ConnectionDraft = {
  sourceId: string;
  point: Point;
  targetId: string | null;
  valid: boolean;
  linkId?: string | undefined;
  end?: 'source' | 'target' | undefined;
};
export type Marquee = { kind: 'rect' | 'lasso'; points: Point[] };
export const NOTHING_ERASED = { notes: [] as string[], links: [] as string[] };
export const MOVES_ITEMS = new Set<string>([
  'note',
  'section',
  'resize',
  'resize-note',
  'resize-selection',
  'group',
]);

/** Meta that says whose a card is and how it is held or gated, not what it shows. */
const KEPT_ON_RESET: ReadonlySet<string> = new Set([
  OWNER_META_KEY,
  LOCK_META_KEY,
  PIN_META_KEY,
  'reference',
  'problem',
  // A code card the interviewer made read-only, and a problem card's hidden hints.
  'locked',
  'blind',
]);

/**
 * "Reset card" on a card that cannot render: clear its per-kind settings, never
 * its owner (a guest would lose its own card, and a guest's reset carrying the
 * key was refused whole), its lock, its pin, what makes it a reference solution,
 * or what keeps its code read-only and its hints hidden from the candidate.
 */
export function cardResetPatch(meta: IdeaNote['meta']): IdeaNoteMetaPatch {
  const patch: IdeaNoteMetaPatch = {};
  for (const key of Object.keys(meta)) if (!KEPT_ON_RESET.has(key)) patch[key] = null;
  return patch;
}

/** Folded sections only own the strip they still draw, so drops below them land outside. */
export function hitSectionsOf(sections: readonly IdeaSection[]): IdeaSection[] {
  return sections.map((section) =>
    section.collapsed ? { ...section, height: COLLAPSED_H } : section,
  );
}
export type Selection = { id: string; kind: 'note' | 'section' };

/** The reader's name for a card kind, for slide eyebrows and previews. */
export const kindLabel = (kind: IdeaNote['kind']) => nodeKind(kind).label;
