/**
 * Contract every Ideas-board node kind implements. A kind module supplies its
 * body, header badge and actions; `IdeaNodeCard` owns the shared chrome
 * (header, drag-from-anywhere, connection handles, meta row, resize) and
 * surfaces the actions in the selection toolbar, its overflow menu and the
 * right-click menu, so every feature is reachable the same three ways.
 */
import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { BoardToolkitRequest, BoardToolkitTool } from './boardToolkitBridge';
import type { IdeaKind, IdeaLinkStyle, IdeaNote, IdeaNotePreset } from './ideaBoardDocument';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { BoardViewerRole, CandidatePolicy } from './ideaBoardViewer';

export type IdeaNodeSide = 'top' | 'right' | 'bottom' | 'left';

interface IdeaNodePeer {
  id: string;
  name: string;
}

/**
 * Board-level services, one stable object per board. Everything a card needs
 * to reach the rest of the board, the Session Toolkit and the app.
 */
export interface IdeaNodeEnv {
  /** Per-application runtime container for board-scoped stores and caches. */
  readonly runtime?: AppRuntime | undefined;
  /** Latest board API (read at call time, so handlers never go stale). */
  board: () => IdeaBoardApi;
  selfName: () => string;
  /** This viewer's stable id in the room (empty when solo and unknown). */
  selfId?: (() => string) | undefined;
  peers: () => IdeaNodePeer[];
  select: (id: string) => void;
  /** Open a text card in the block editor. */
  openEditor: (id: string) => void;
  /** Open the details drawer (owner, tags, type). */
  inspect: (id: string) => void;
  /** Select the card and open the board settings dialog on its tab. */
  openSettings?: ((id: string) => void) | undefined;
  /** The board's pages and the one on screen (cards can move between them). */
  pages?: (() => { id: string; title: string }[]) | undefined;
  activePage?: (() => string) | undefined;
  moveToPage?: ((id: string, page: string) => void) | undefined;
  /**
   * Create a card beside `fromId`, linked from it, and select it. `side`
   * defaults to right; `label` names the link. Returns the new id.
   */
  addLinked: (
    fromId: string,
    preset: IdeaNotePreset,
    options?: {
      side?: IdeaNodeSide | undefined;
      label?: string | undefined;
      /** 'into': the new card points at `fromId` (an input or evidence). Default 'out'. */
      direction?: 'out' | 'into' | undefined;
      style?: Partial<IdeaLinkStyle> | undefined;
    },
  ) => string | undefined;
  /** Several linked cards fanned out on one side (e.g. pros and cons). */
  addLinkedMany: (
    fromId: string,
    presets: { preset: IdeaNotePreset; label?: string | undefined }[],
    side?: IdeaNodeSide,
  ) => string[];
  /** Route intents into the Session Toolkit (timer, polls, notes, retro). */
  sendToToolkit: (request: BoardToolkitRequest, confirmation?: string) => void;
  /**
   * Open a Session Toolkit tool: its board card when there is one, else the
   * Tools view. `fullView` always opens the Tools view.
   */
  openTool: (tool: BoardToolkitTool, options?: { fullView?: boolean }) => void;
  /** Who is looking: a solo board's owner, the room's host, or a guest. */
  role?: (() => BoardViewerRole) | undefined;
  /** What the host lets a candidate do (read through `candidatePolicy(env)`). */
  candidatePolicy?: (() => CandidatePolicy) | undefined;
  /** The `scratch` flag: off hides actions that open Quick Scratch. Absent reads as on. */
  scratchEnabled?: (() => boolean) | undefined;
  /** The `rooms_studio` flag: off drops room links into the Rooms Studio. Absent reads as on. */
  roomsStudioEnabled?: (() => boolean) | undefined;
  /** The `similar_problems` flag: off drops the board's similar-problems offers. Absent reads as on. */
  similarProblemsEnabled?: (() => boolean) | undefined;
  /** The `scribble_explainers` flag: off drops doodle views. Absent reads as on. */
  doodlesEnabled?: (() => boolean) | undefined;
  /** A candidate worked on the board (code or cards): tell the host's timeline. */
  reportActivity?: ((kind: 'code' | 'board', id?: string) => void) | undefined;
  /** Short status line at the bottom of the board ("Added to Session Notes"). */
  notify: (message: string) => void;
  /** Smoothly bring a card into view. */
  reveal: (id: string) => void;
  /** Bring a board area into view, zooming out when it does not fit. */
  revealArea?:
    ((area: { x: number; y: number; width: number; height: number }) => void) | undefined;
  /** The board's flow runner (play the cards as a timed agenda). */
  run?:
    | {
        start: (fromId?: string) => void;
        toggleMute: (id: string) => void;
        isMuted: (id: string) => boolean;
        minutesFor: (id: string) => number;
        setMinutes: (id: string, minutes: number) => void;
      }
    | undefined;
}

export interface IdeaNodeBodyProps {
  note: IdeaNote;
  board: IdeaBoardApi;
  env: IdeaNodeEnv;
  /** Inline edit mode (double-click or Enter). Off: the whole card drags. */
  editing: boolean;
  setEditing: (editing: boolean) => void;
  selected: boolean;
  /**
   * Below the contextual-zoom threshold (or a tall kind in a compact card)
   * bodies render their lighter summary view.
   */
  far: boolean;
  /**
   * On the visible board (or about to be). Off-canvas replay cards skip
   * recording a walk nobody can see. Defaults to on so isolated card tests
   * still mount the stage.
   */
  onStage?: boolean | undefined;
  /**
   * Changes when something outside the card that bodies read changes (edit
   * rights, the candidate policy, and for board-reading kinds any document
   * edit), so memoised bodies refresh. Bodies never read it.
   */
  revision?: unknown;
}

export type IdeaNodeActionGroup =
  'edit' | 'convert' | 'create' | 'session' | 'team' | 'app' | 'share' | 'page';

export interface IdeaNodeAction {
  id: string;
  label: string;
  icon: LucideIcon;
  run: () => void;
  group: IdeaNodeActionGroup;
  /** Shown as an icon button in the selection toolbar (keep to ≤3 per kind). */
  primary?: boolean | undefined;
  disabled?: boolean | undefined;
  /** Toggle state (aria-pressed). */
  active?: boolean | undefined;
  danger?: boolean | undefined;
  /** Hint shown beside the label, e.g. "⌘⏎". */
  shortcut?: string | undefined;
}

export interface IdeaNodeKindModule {
  kind: IdeaKind;
  label: string;
  icon: LucideIcon;
  /** Default card size for new cards of this kind. */
  size: { width: number; height: number };
  /** Minimum size while resizing. */
  minSize: { width: number; height: number };
  Body: ComponentType<IdeaNodeBodyProps>;
  /** Compact chip(s) after the title: difficulty, language, stroke count… */
  Badge?: ComponentType<IdeaNodeBodyProps> | undefined;
  /**
   * The kind's own options for one card (language, pen, fit, rows…), shown on
   * the "This card" tab of the board settings dialog. Writes go through
   * `board.setNoteMeta` / `board.updateNote` like any edit.
   */
  Settings?: ComponentType<IdeaNodeBodyProps> | undefined;
  /**
   * Replaces the four connection handles on the card's edges (a similarity
   * tree node has one branch point at its foot instead).
   */
  Edge?: ComponentType<IdeaNodeBodyProps> | undefined;
  /** Kind-specific features. Built per render; keep them cheap. */
  actions?: ((props: IdeaNodeBodyProps) => IdeaNodeAction[]) | undefined;
  /**
   * What double-click / Enter does: 'inline' flips `editing`, 'none' does
   * nothing (the body handles its own clicks).
   */
  edit: 'inline' | 'none';
  /**
   * Text kinds: a viewer who cannot edit opens the read-only reader
   * (`env.openEditor`) on double-click or Enter instead, like the menu's Read text.
   */
  reader?: boolean | undefined;
  /** Where the card's ↗ goes (problem studio, memory room…), if anywhere. */
  href?: ((note: IdeaNote, env?: IdeaNodeEnv) => string | null) | undefined;
  /** One-line plain summary for search, export and screen readers. */
  summary?: ((note: IdeaNote, runtime?: AppRuntime) => string) | undefined;
  /**
   * The card's paper: `notebook` for study cards, `typealong` for code cards.
   */
  skin?: ((note: IdeaNote) => 'notebook' | 'typealong' | undefined) | undefined;
}
