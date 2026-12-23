import type * as Y from 'yjs';
import type { IdeaLinkPath } from './ideaBoardGeometry';
import { LINK_PATHS } from './ideaBoardGeometry';

export type IdeaColor = 'sun' | 'sky' | 'mint' | 'rose' | 'lavender' | 'amber';
export type IdeaKind =
  | 'idea'
  | 'problem'
  | 'room'
  | 'question'
  | 'decision'
  | 'code'
  | 'whiteboard'
  | 'image'
  | 'metric'
  | 'interview'
  | 'tool'
  | 'app'
  /** A page in the block editor (headings, lists, code, checklists). */
  | 'doc'
  /** A problem's live replay (the Studio animation) playing on the board. */
  | 'animation'
  | 'ds-visualizer'
  | 'trace-table'
  | 'complexity-calc'
  | 'recursion-tree'
  | 'pattern-archetype'
  | 'test-matrix'
  | 'scene-link'
  | 'dojo-mini'
  /** The code a problem's replay walks, its current line lit (study canvas). */
  | 'anim-code'
  /** A problem's similar problems, as a compact list. */
  | 'similar'
  /** A problem's doodle explainer, step by step. */
  | 'doodle'
  /** An interactive topic simulator unit from the Simulator Stack. */
  | 'simulator'
  /** A problem in a study canvas's similarity tree: room, code or problem view. */
  | 'problem-tree';
export type IdeaStatus = 'open' | 'working' | 'done';
/** Flowchart silhouettes for text cards (idea / question / decision). */
export type IdeaShape =
  'card' | 'pill' | 'circle' | 'diamond' | 'hexagon' | 'cylinder' | 'parallelogram';
export type IdeaLinkColor = 'accent' | 'ink' | IdeaColor;
export type IdeaLinkDash = 'solid' | 'dashed' | 'dotted';
/** Which ends carry an arrowhead. */
export type IdeaLinkMarker = 'end' | 'both' | 'none';
/** What a connection means; drives its default colour, marker and badge wording. */
export type IdeaLinkRelation =
  | 'none'
  | 'leads'
  | 'supports'
  | 'blocks'
  | 'answers'
  | 'depends'
  | 'recurse'
  | 'branch'
  | 'memoize';
export const IDEA_LINK_RELATIONS: readonly IdeaLinkRelation[] = [
  'none',
  'leads',
  'supports',
  'blocks',
  'answers',
  'depends',
  'recurse',
  'branch',
  'memoize',
];
export interface IdeaLinkStyle {
  path: IdeaLinkPath;
  color: IdeaLinkColor;
  dash: IdeaLinkDash;
  marker: IdeaLinkMarker;
  animated: boolean;
  /** Signed strength −1…1 (correlation / confidence), shown as a badge; null = none. */
  weight: number | null;
  relation: IdeaLinkRelation;
}
export const DEFAULT_LINK_STYLE: IdeaLinkStyle = {
  path: 'bezier',
  color: 'accent',
  dash: 'solid',
  marker: 'end',
  animated: false,
  weight: null,
  relation: 'none',
};
export const IDEA_SHAPES: readonly IdeaShape[] = [
  'card',
  'pill',
  'circle',
  'diamond',
  'hexagon',
  'cylinder',
  'parallelogram',
];

/** Small per-kind settings (sketch pen, image fit, chosen option…), synced with the card. */
export type IdeaNoteMeta = Record<string, string | number | boolean>;
export type IdeaNoteMetaPatch = Record<string, string | number | boolean | null>;

export interface IdeaNotePreset {
  kind?: IdeaKind | undefined;
  title?: string | undefined;
  body?: string | undefined;
  /** Structured block-editor page JSON for `doc` presets. */
  blocksJson?: string | undefined;
  color?: IdeaColor | undefined;
  referenceId?: string | undefined;
  palaceId?: string | undefined;
  language?: string | undefined;
  tags?: string[] | undefined;
  shape?: IdeaShape | undefined;
  width?: number | undefined;
  height?: number | undefined;
  meta?: IdeaNoteMeta | undefined;
  media?: string | undefined;
  strokes?: string[] | undefined;
  /** Draft.js raw content for text cards; `body` is derived from it when given. */
  rich?: string | undefined;
}

export interface IdeaNote {
  id: string;
  title: string;
  /** Plain text: typed directly, or the mirror of `rich` / the doc blocks. */
  body: string;
  /** Block-editor content (doc cards; older text cards edited in the block editor). */
  blocksJson: string;
  /** Draft.js raw content (`{blocks, entityMap}` JSON) for idea / question / decision cards. */
  rich: string;
  color: IdeaColor;
  kind: IdeaKind;
  status: IdeaStatus;
  assignee: string;
  tags: string[];
  priority: boolean;
  votes: string[];
  referenceId: string;
  palaceId: string;
  /** Code cards only — older boards kept it in `referenceId`. */
  language: string;
  shape: IdeaShape;
  /** Per-kind settings; see `IdeaNoteMeta`. */
  meta: IdeaNoteMeta;
  /** Image cards: a data URL or https URL, kept out of `body` (which is capped for text). */
  media: string;
  /** Sketch cards: one encoded stroke per entry (`color|size|x,y x,y…`, normalised 0–1000). */
  strokes: string[];
  x: number;
  y: number;
  width?: number | undefined;
  height?: number | undefined;
  sectionId: string | null;
  /** The board page it is on (`ideaBoardPages.ts`); absent on the first page. */
  page?: string | undefined;
  author: string;
  createdAt: number;
  /** Set only on this viewer's local layer (never in the shared doc); see ideaBoardPrivateLayer. */
  visibility?: IdeaVisibility | undefined;
}

/** A local-layer item: only this person ('private') or the host ('host'), never synced. */
export type IdeaVisibility = 'private' | 'host';

export interface IdeaSection {
  id: string;
  title: string;
  color: IdeaColor;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Folded to its header; member cards hide and their links attach to the frame. */
  collapsed: boolean;
  /** Cards fanned into a deck, each header showing; display-only (positions are kept). */
  stacked?: boolean | undefined;
  /** Short phase tag on the frame ("Input data", "Coding"…). */
  label: string;
  /** A sentence or two under the title. */
  description: string;
  /** The board page it is on; absent on the first page. */
  page?: string | undefined;
  createdAt: number;
  visibility?: IdeaVisibility | undefined;
}

export interface IdeaLink extends IdeaLinkStyle {
  id: string;
  source: string;
  target: string;
  label: string;
  visibility?: IdeaVisibility | undefined;
}

export interface IdeaBoardSnapshot {
  notes: IdeaNote[];
  sections: IdeaSection[];
  links: IdeaLink[];
  timerEndsAt: number | null;
}

export const EMPTY_IDEA_BOARD: IdeaBoardSnapshot = {
  notes: [],
  sections: [],
  links: [],
  timerEndsAt: null,
};
export const COLORS: readonly IdeaColor[] = ['sun', 'sky', 'mint', 'rose', 'lavender', 'amber'];
export const KINDS: readonly IdeaKind[] = [
  'idea',
  'problem',
  'room',
  'question',
  'decision',
  'code',
  'whiteboard',
  'image',
  'metric',
  'interview',
  'tool',
  'app',
  'doc',
  'animation',
  'ds-visualizer',
  'trace-table',
  'complexity-calc',
  'recursion-tree',
  'pattern-archetype',
  'test-matrix',
  'scene-link',
  'dojo-mini',
  'anim-code',
  'similar',
  'doodle',
  'simulator',
  'problem-tree',
];
export const STATUSES: readonly IdeaStatus[] = ['open', 'working', 'done'];
export const LINK_COLORS: readonly IdeaLinkColor[] = ['accent', 'ink', ...COLORS];

/** Cards per room document, across all its pages. */
export const IDEA_NOTE_LIMIT = 600;
export const IDEA_SECTION_LIMIT = 120;
/** Longest card or section title, in UTF-16 units (inputs use it as maxLength). */
export const IDEA_TITLE_LIMIT = 100;
/** Longest section phase tag. */
export const IDEA_SECTION_LABEL_LIMIT = 32;
export const META_KEYS = 24;
export const IDEA_META_VALUE_LIMIT = 16_000;
export const META_KEY = /^[a-zA-Z][\w-]{0,31}$/;
export const ROW_FLAG_KEY = /^row-[\w-]{1,27}$/;
export const ROW_FLAGS = 64;
export const ROW_VALUE_LIMIT = 2000;
/** Row keys per card (the share and clipboard copies keep the same cap). */
export const IDEA_ROW_KEYS = ROW_FLAGS;
/** Images are downscaled before upload; this caps a pasted data URL at ~1.2 MB. */
export const IDEA_MEDIA_LIMIT = 1_600_000;
export const IDEA_STROKE_LIMIT = 400;
/** A Draft.js raw document for a sticky; long notes belong in a doc card. */
export const IDEA_RICH_LIMIT = 40_000;
export const IDEA_PAGE_LIMIT = 6_000_000;
export const IDEA_PAGE_READ_LIMIT = 4 * IDEA_PAGE_LIMIT;
/** Card reference ids (problem, room, palace…) are written cut to this. */
export const REF_ID_LIMIT = 160;
export const STROKE_TEXT_LIMIT = 12_000;
/** The smallest width or height a card is stored at (any kind). */
export const IDEA_CARD_MIN_SIZE = 80;

export interface IdeaBoardReadCache {
  notes: WeakMap<Y.Map<unknown>, IdeaNote>;
  sections: WeakMap<Y.Map<unknown>, IdeaSection>;
  links: WeakMap<Y.Map<unknown>, IdeaLink>;
}

export { LINK_PATHS };
